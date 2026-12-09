/**
 * Open Location Code ("plus code") encoding for the guide's map frame (spec 026, research R6). The
 * Maps Embed API documents plus codes for its `q` parameter, not raw coordinates. Ten digits
 * (about 14 m) name a house. Written in-house after the reference algorithm
 * (https://github.com/google/open-location-code, Apache-2.0 specification).
 */
const ALPHABET = "23456789CFGHJMPQRVWX";
const PAIR_PRECISION = 8000; // 20^3: the integer resolution of five digit pairs
const FINAL_LAT_PRECISION = PAIR_PRECISION * 5 ** 5; // grid rows, kept for exact rounding
const FINAL_LNG_PRECISION = PAIR_PRECISION * 4 ** 5; // grid columns

/** The 10-digit plus code of a point, such as `76HCX4V5+GX`. */
export function encodePlusCode(latitude: number, longitude: number): string {
  let lat = Math.floor(Math.round((latitude + 90) * FINAL_LAT_PRECISION * 1e6) / 1e6);
  let lng = Math.floor(Math.round((longitude + 180) * FINAL_LNG_PRECISION * 1e6) / 1e6);
  const latMax = 180 * FINAL_LAT_PRECISION;
  const lngMax = 360 * FINAL_LNG_PRECISION;
  lat = Math.min(Math.max(lat, 0), latMax - 1);
  lng = ((lng % lngMax) + lngMax) % lngMax;
  lat = Math.floor(lat / 5 ** 5);
  lng = Math.floor(lng / 4 ** 5);
  let code = "";
  for (let pair = 0; pair < 5; pair += 1) {
    code = ALPHABET[lat % 20]! + ALPHABET[lng % 20]! + code;
    lat = Math.floor(lat / 20);
    lng = Math.floor(lng / 20);
  }
  return `${code.slice(0, 8)}+${code.slice(8)}`;
}
