#!/usr/bin/env bash
# Runs a one-off command as the API, or the worker for `reset`, on an AWS stage: the same image,
# task role, secrets, and private network as that service (spec 014 research R10). Waits for it,
# prints its logs, and exits with its exit code.
#
#   AWS_PROFILE=guidesk-staging scripts/aws-task.sh staging migrate
#   AWS_PROFILE=guidesk-staging scripts/aws-task.sh staging staff grant --email you@example.com
#   AWS_PROFILE=guidesk-staging scripts/aws-task.sh staging staff master --email you@example.com
#   AWS_PROFILE=guidesk-staging scripts/aws-task.sh staging reset --stage staging --keep-sha256 <hex> --dry-run
#   AWS_PROFILE=guidesk-staging scripts/aws-task.sh staging seed \
#     --host host@example.com --business shop@example.com
#
# `reset` empties a test stage but one staff account (spec 040 Part C). Scale the worker service to
# 0 and wait for no running task first; scale it back after. Production is refused.
#
# `staff` grants or removes the Guidesk staff role by email (spec 027): grant, revoke; `master`
# makes a verified account the administrator who adds and removes the others (spec 039). Plans and
# top-ups are managed in the admin portal (spec 027 US6). `seed` fills a test stage with synthetic
# data for a host and a business email, creating either account when missing, as the master
# administrator (spec 039 US2, R4); it refuses production, a stage with no master and a seeded stage.
set -euo pipefail

usage() {
  echo "usage: scripts/aws-task.sh <stage> migrate | staff <grant|revoke|master> --email <address> | reset <options>" >&2
  echo "       scripts/aws-task.sh <stage> seed --host <address> --business <address>" >&2
  exit 2
}

stage="${1:-}"
action="${2:-}"
[ -n "$stage" ] && [ -n "$action" ] || usage
case "$stage" in *[!a-z0-9-]*) usage ;; esac

service_kind=api
case "$action" in
  migrate)
    command='["node","node_modules/@guidesk/db/dist/cli/migrate.js"]'
    ;;
  staff)
    sub="${3:-}"
    case "$sub" in
      grant | revoke | master) ;;
      *) usage ;;
    esac
    command=$(python3 -c 'import json, sys; print(json.dumps(["node", "node_modules/@guidesk/db/dist/cli/staff.js"] + sys.argv[1:]))' "${@:3}")
    ;;
  reset)
    [ "$stage" != "production" ] || usage
    service_kind=worker
    command=$(python3 -c 'import json, sys; print(json.dumps(["node", "dist/cli/reset.js"] + sys.argv[1:]))' "${@:3}")
    ;;
  seed)
    [ "$#" -eq 6 ] && [ "$stage" != "production" ] || usage
    command=$(python3 -c 'import json, sys; print(json.dumps(["node", "dist/cli/seed.js"] + sys.argv[1:]))' "${@:3}")
    ;;
  *) usage ;;
esac

# The service of this stage, found by SST's tags.
service_arn=$(aws resourcegroupstaggingapi get-resources \
  --resource-type-filters ecs:service \
  --tag-filters "Key=sst:app,Values=guidesk" "Key=sst:stage,Values=$stage" \
  --query "ResourceTagMappingList[].ResourceARN" --output text | tr '\t' '\n' | grep -i "/$service_kind" | head -1 || true)
if [ -z "$service_arn" ]; then
  echo "No $service_kind service found for stage '$stage'. Is it deployed, and is AWS_PROFILE the right account?" >&2
  exit 1
fi
cluster=$(echo "$service_arn" | cut -d/ -f2)
service=$(echo "$service_arn" | cut -d/ -f3)

read -r task_definition subnets security_groups public_ip < <(aws ecs describe-services \
  --cluster "$cluster" --services "$service" \
  --query "services[0].[taskDefinition, join(',', networkConfiguration.awsvpcConfiguration.subnets), join(',', networkConfiguration.awsvpcConfiguration.securityGroups), networkConfiguration.awsvpcConfiguration.assignPublicIp]" \
  --output text)
read -r container log_group log_prefix < <(aws ecs describe-task-definition \
  --task-definition "$task_definition" \
  --query "taskDefinition.containerDefinitions[0].[name, logConfiguration.options.\"awslogs-group\", logConfiguration.options.\"awslogs-stream-prefix\"]" \
  --output text)

echo "Running '$action' on $stage ($cluster/$service)..."
task_arn=$(aws ecs run-task --cluster "$cluster" --launch-type FARGATE \
  --task-definition "$task_definition" \
  --network-configuration "awsvpcConfiguration={subnets=[$subnets],securityGroups=[$security_groups],assignPublicIp=${public_ip:-DISABLED}}" \
  --overrides "{\"containerOverrides\":[{\"name\":\"$container\",\"command\":$command}]}" \
  --query "tasks[0].taskArn" --output text)
aws ecs wait tasks-stopped --cluster "$cluster" --tasks "$task_arn"

exit_code=$(aws ecs describe-tasks --cluster "$cluster" --tasks "$task_arn" \
  --query "tasks[0].containers[0].exitCode" --output text)
task_id="${task_arn##*/}"
if [ -n "$log_group" ] && [ "$log_group" != "None" ]; then
  aws logs get-log-events --log-group-name "$log_group" \
    --log-stream-name "$log_prefix/$container/$task_id" \
    --query "events[].message" --output text 2>/dev/null | tr '\t' '\n' || true
fi
echo "Exit code: $exit_code"
[ "$exit_code" = "0" ]
