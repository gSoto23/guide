/**
 * Spec 036b FR-013 (R7): every guide image lists its variants at their real widths, so the browser
 * picks the file that matches the drawn size. The media processor (`apps/sandbox`
 * `media-image.ts`) stores the large variant's size and fits the small one inside a 640 px box
 * without enlarging, so the small width follows from the large one's.
 */
const SMALL_SIDE = 640;

export interface ImageVariants {
  /** The large variant. */
  url: string;
  smallUrl: string | null;
  /** The large variant's stored size; null on media stored before sizes were kept. */
  width: number | null;
  height: number | null;
}

/** The small variant's width for a large one of `width` × `height`. */
export function smallWidthOf(width: number, height: number): number {
  return Math.round(width * Math.min(1, SMALL_SIDE / Math.max(width, height)));
}

/**
 * `src`, `srcSet` and `sizes` for an `<img>`, with `sizes` the width the page draws it at. A photo
 * with one usable file, or without a stored size, gives the large file alone, which is never too
 * small.
 */
export function imageSources(
  photo: ImageVariants,
  sizes: string,
): { src: string; srcSet?: string; sizes?: string } {
  if (!photo.smallUrl || !photo.width || !photo.height) return { src: photo.url };
  const small = smallWidthOf(photo.width, photo.height);
  if (small >= photo.width) return { src: photo.url };
  return {
    src: photo.smallUrl,
    srcSet: `${photo.smallUrl} ${small}w, ${photo.url} ${photo.width}w`,
    sizes,
  };
}

/** The drawn widths, from the guide's stylesheet (`guide.css`), for `sizes`. */
export const SIZES = {
  /** The cover and an extra's page photo: the column's width, the phone's whole width. */
  wide: "(min-width: 72rem) 69rem, (min-width: 64rem) calc(100vw - 3rem), (min-width: 44rem) 44rem, 100vw",
  /** A block's photo: the reading column. */
  column: "(min-width: 46rem) 46rem, 100vw",
  /** A block tile: two columns on a phone, three from 64rem. */
  tile: "(min-width: 64rem) 23rem, (min-width: 46rem) 21rem, (max-width: 23.375rem) 100vw, 50vw",
  /** An extra's card: one column, two from 64rem. */
  card: "(min-width: 64rem) 34rem, (min-width: 46rem) 42rem, 100vw",
  /** A business card's thumbnail, and a step's photo (spec 040 item 2). */
  thumb: "5rem",
  /** A business gallery photo. */
  gallery: "(min-width: 24rem) 20rem, 85vw",
  /** A souvenir: two columns. */
  half: "(min-width: 46rem) 23rem, 50vw",
} as const;
