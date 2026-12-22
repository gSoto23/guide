/**
 * The platforms' marks in the host's calendar (spec 040 item 16; founder's call, 2026-12-21;
 * ADR-0011 amendment of that day). One slot per platform. A filled slot holds its file in
 * `assets/platforms/`, byte for byte, as a data address: the page draws it as an image beside the
 * platform's name, so it can run nothing. The founder supplied the files (from SVG Repo, not from
 * the platforms); the implementer only removed the parts an image doesn't need (ADR-0011). Neither
 * platform has approved this use. An empty slot (no file, or the owner objected) gets the neutral
 * mark, as Vrbo, direct stays and every other channel do, and the name always stays as text.
 */
export type PlatformBrand = "airbnb" | "booking";

export interface PlatformMarkData {
  /** The file's name in `assets/platforms/`. */
  file: string;
  /** The file's bytes as a `data:image/svg+xml;base64,` address. */
  src: string;
}

const SVG = "data:image/svg+xml;base64,";

export const PLATFORM_MARKS: Record<PlatformBrand, PlatformMarkData | null> = {
  airbnb: {
    file: "airbnb.svg",
    src: `${SVG}PCEtLSBVcGxvYWRlZCB0bzogU1ZHIFJlcG8sIHd3dy5zdmdyZXBvLmNvbSwgR2VuZXJhdG9yOiBTVkcgUmVwbyBNaXhlciBUb29scyAtLT4KPHN2ZyB2aWV3Qm94PSIwIDAgMTkyIDE5MiIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiBmaWxsPSJub25lIj48cGF0aCBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgc3Ryb2tlLXdpZHRoPSIxMiIgZD0iTTk2IDIyYTIyLjUyNyAyMi41MjcgMCAwIDAtMjAuMzM1IDEyLjg3Yy0xMS4wNjggMjMuNjE2LTMzLjM5NiA3MC40Ni00NC40NjQgOTMuOTQ5YTI4LjU3OCAyOC41NzggMCAwIDAtMi43NjcgMTIuMjI1YzAgMTUuOTk0IDEyLjk2MyAyOC45NTcgMjguOTU3IDI4Ljk1NyAyMy43NDQgMCA2MS4xMjktMzkuODMgNjEuMTI5LTY3LjU2NCAwLTEyLjQzOC0xMC4wODItMjIuNTIxLTIyLjUyLTIyLjUyMS0xMi40MzkgMC0yMi41MiAxMC4wODMtMjIuNTIgMjIuNTIxIDAgMjcuNzM0IDM3LjM4NCA2Ny41NjQgNjEuMTI4IDY3LjU2NCAxNS45OTIgMCAyOC45NTctMTIuOTYzIDI4Ljk1Ny0yOC45NTdhMjguNTYgMjguNTYgMCAwIDAtMi43NjgtMTIuMjI1Yy0xMS4wNjYtMjMuNDg4LTMzLjMzMi03MC4zMzMtNDQuMzk4LTkzLjgyQTIyLjUyNSAyMi41MjUgMCAwIDAgOTUuOTk5IDIyWiIvPjwvc3ZnPgo=`,
  },
  booking: {
    file: "booking.svg",
    src: `${SVG}PCEtLSBVcGxvYWRlZCB0bzogU1ZHIFJlcG8sIHd3dy5zdmdyZXBvLmNvbSwgR2VuZXJhdG9yOiBTVkcgUmVwbyBNaXhlciBUb29scyAtLT4KPHN2ZyB2aWV3Qm94PSIwIDAgMTkyIDE5MiIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiBmaWxsPSJub25lIj48cGF0aCBzdHJva2U9IiMwMDAwMDAiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMTIiIGQ9Ik03NS45ODQgMTQ1LjAxNkg1MC44NDFWMTE1LjMxYzAtNi4zMyAyLjQ2NS05Ljc0IDcuOTg2LTEwLjQyMmgxNy4yNTZhMTguODczIDE4Ljg3MyAwIDAgMSAxNC44MSA1LjM3MyAxOC4zNzggMTguMzc4IDAgMCAxIDUuNDAzIDE0LjY0M2MwIDEyLjY2Mi03Ljc0IDIwLjIxLTIwLjIxMyAyMC4yMXpNNTAuNzkxIDY0Ljcxdi03Ljc5MmMwLTYuODE4IDIuOTU4LTEwLjEzIDkuMzY4LTEwLjUyaDEyLjkxNmMxMS4wNDQgMCAxNy43NDkgNi41MjcgMTcuNzQ5IDE3LjUzMyAwIDguMjc5LTQuNTM2IDE4LjAxOS0xNy4yNTYgMTguMDE5SDUwLjg5Wm01Ny4zODcgMjkuNzA3LTQuNTM2LTIuNTMyIDMuOTQ0LTMuNDFjNC42MzQtMy44OTUgMTIuMzI1LTEyLjc1OSAxMi4zMjUtMjguMDAyQzExOS45MSAzNy4wOTcgMTAxLjU3IDIyIDczLjIyMyAyMmgtMzUuOTlDMjguNzkgMjIuMjg2IDIyLjA3NSAyOS4wOTMgMjIgMzcuNDM4djEzMi40NjRoNTEuODY0YzMxLjU1MiAwIDUxLjg2NS0xNi45NDcgNTEuODY1LTQzLjI0NiAwLTE0LjEyMi02LjU1Ny0yNi4yOTctMTcuNjUtMzIuMzg1Ii8+PGVsbGlwc2UgY3g9IjE1MS45NCIgY3k9IjE1Mi4xNyIgZmlsbD0iIzAwMDAwMCIgc3Ryb2tlPSIjMDAwMDAwIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2Utd2lkdGg9IjgiIHJ4PSIxMS44MDUiIHJ5PSIxMS43MDciLz48L3N2Zz4K`,
  },
};

/** The platform a stay's channel name stands for, from the names feeds give stays. */
export function platformOf(channel: string): PlatformBrand | null {
  if (channel === "Airbnb") return "airbnb";
  if (channel === "Booking.com") return "booking";
  return null;
}
