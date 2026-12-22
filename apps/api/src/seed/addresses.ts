/** Amazon SES's mailbox simulator. */
export const SIMULATOR_DOMAIN = "simulator.amazonses.com";

const LABEL = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * An address for someone the seed makes up: Amazon SES's mailbox simulator, which takes the message
 * as delivered, outside the sending quota and the reputation metrics. Whatever the seeded data
 * makes the stage send (a click, or a scheduled job), nothing bounces. The label says who it stands
 * for in a word or two, such as `guayabo` for El Guayabo's Dueño or `sol` for Cabinas Sol's owner:
 * lowercase letters, digits and hyphens, one per person in the seed. The only other addresses the
 * seed writes are the two accounts it is given.
 */
export function simulatorAddress(label: string): string {
  if (!LABEL.test(label)) throw new Error(`Invalid simulator label: ${label}`);
  return `success+${label}@${SIMULATOR_DOMAIN}`;
}
