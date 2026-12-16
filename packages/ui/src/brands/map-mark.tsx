import { MAP_MARKS, type MapBrand } from "./map-marks.js";

/**
 * A map app's mark (spec 036b FR-040), drawn from its slot in `MAP_MARKS` at 24 px, unchanged. It
 * sits beside the app's name in a link that says what it does («Abrir en Waze»), so its text
 * alternative is empty. An empty slot draws nothing.
 */
export function MapMark({ brand }: { brand: MapBrand }) {
  const mark = MAP_MARKS[brand];
  if (!mark) return null;
  return <img src={mark.src} alt="" width={24} height={24} decoding="async" className="map-mark" />;
}
