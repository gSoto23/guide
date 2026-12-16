import { MAP_MARKS, type MapBrand } from "./map-marks.js";

/**
 * A map app's mark (spec 036b FR-040), drawn from its slot in `MAP_MARKS` as a 44 px tile: the
 * file's own tile (Uber's), or a bare mark at 28 px on the page's white tile; every tile has the
 * same corners and 1 px ring. It sits in a link whose name says what it does («Abrir en Waze»),
 * so its text alternative is empty. An empty slot draws nothing.
 */
export function MapMark({ brand }: { brand: MapBrand }) {
  const mark = MAP_MARKS[brand];
  if (!mark) return null;
  return (
    <img
      src={mark.src}
      alt=""
      width={44}
      height={44}
      decoding="async"
      className={mark.ownTile ? "map-mark" : "map-mark map-mark-glyph"}
    />
  );
}
