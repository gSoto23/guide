import { MAP_MARKS, type MapBrand } from "./map-marks.js";

/**
 * A map app's official mark at 28 px (spec 036b FR-040), drawn from its slot in `MAP_MARKS`. It
 * sits in a link whose name says what it does («Abrir en Waze»), so it is hidden from assistive
 * technology. An empty slot draws nothing.
 */
export function MapMark({ brand }: { brand: MapBrand }) {
  const mark = MAP_MARKS[brand];
  if (!mark) return null;
  return (
    <svg
      viewBox={mark.viewBox}
      width={28}
      height={28}
      aria-hidden="true"
      focusable="false"
      className="map-mark"
    >
      {mark.paths.map((path) => (
        <path key={path.d} fill={path.fill} d={path.d} />
      ))}
    </svg>
  );
}
