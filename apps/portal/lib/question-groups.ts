import type { HostQuestionGroupPage } from "@guidesk/contracts";

/** Ten pages are 500 different questions; past that the list opens without the one asked for. */
const MAX_PAGES = 10;

/**
 * The first page of pending questions, or as many as it takes to reach `asked`: Inicio links to its
 * most repeated questions (spec 038 FR-013), and one that nobody asked lately can be further down.
 */
export async function groupsUpTo(
  asked: string | null,
  load: (cursor?: string) => Promise<HostQuestionGroupPage>,
): Promise<HostQuestionGroupPage> {
  let page = await load();
  const has = () => page.groups.some((group) => group.traceIds.includes(asked!));
  for (let pages = 1; asked && page.next && pages < MAX_PAGES && !has(); pages += 1) {
    const next = await load(page.next);
    page = { ...next, groups: [...page.groups, ...next.groups] };
  }
  return page;
}
