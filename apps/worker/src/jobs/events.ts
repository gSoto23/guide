import { securityEvent, type Database } from "@guidesk/db";
import { assertSafeMetadata, type SecurityEventType } from "@guidesk/domain";

/** A security event from the worker, with the same metadata rules as the API (T015). */
export async function recordEvent(
  db: Database,
  event: {
    type: SecurityEventType;
    workspaceId: string;
    actorUserId?: string | null;
    targetType: string;
    targetId: string;
    metadata: Record<string, string | number | boolean>;
  },
): Promise<void> {
  assertSafeMetadata(event.metadata, event.type);
  await db.insert(securityEvent).values({
    type: event.type,
    outcome: "success",
    actorUserId: event.actorUserId ?? null,
    workspaceId: event.workspaceId,
    targetType: event.targetType,
    targetId: event.targetId,
    metadata: event.metadata,
  });
}
