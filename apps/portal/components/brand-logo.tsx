/**
 * The official Guidesk logo (docs/brand/logo): the full-color lockup, selva green and white (V1-08).
 * The apps are light only (feature 024), so there is no dark version. Served as a static SVG file
 * from /brand, so it adds no JavaScript to any route (feature 014 brand polish).
 */
export function BrandLogo({ alt, height = 28 }: { alt: string; height?: number }) {
  const width = Math.round((height * 199.46) / 48.35);
  return (
    <img
      className="brand-logo"
      src="/brand/guidesk-logo.svg"
      alt={alt}
      width={width}
      height={height}
    />
  );
}

/** The logo mark: the house in selva green with its white door. */
const MARK = (
  <g transform="translate(-4 -4) scale(2)">
    <path
      fill="#0B7A62"
      fillRule="evenodd"
      d="M2 21V8a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v7a6 6 0 0 1-6 6ZM8.5 21v-8.5a3.5 3.5 0 0 1 7 0V21Z"
    />
    <path fill="#FFFFFF" d="M8.5 21v-8.5a3.5 3.5 0 0 1 7 0V21Z" />
  </g>
);

/**
 * The logo mark alone, for the shell under 400 px (spec 035, review M-18): the workspace name
 * then keeps its room. Only one of the two drawings is displayed at any width.
 */
function InlineBrandMark({ alt, height }: { alt: string; height: number }) {
  return (
    <svg
      className="brand-mark"
      viewBox="0 0 40 38"
      width={Math.round((height * 40) / 38)}
      height={height}
      role="img"
      aria-label={alt}
    >
      {MARK}
    </svg>
  );
}

/**
 * The same logo drawn inline, for the signed-in shell: it is in the first paint with no request,
 * and, not being an image, it is never the page's Largest Contentful Paint, which stays on the
 * page's own text. The paths are those of /brand/guidesk-logo.svg; the wordmark takes the text
 * color. A server component: no JavaScript.
 */
export function InlineBrandLogo({ alt, height = 28 }: { alt: string; height?: number }) {
  const width = Math.round((height * 199.46) / 48.35);
  return (
    <>
      <InlineBrandMark alt={alt} height={height} />
      <svg
        className="brand-logo"
        viewBox="0 0 199.46 48.35"
        width={width}
        height={height}
        role="img"
        aria-label={alt}
      >
        {MARK}
        <g transform="translate(48.75 38)">
          <path
            className="brand-logo-wordmark"
            d="M17.78 -18.01V-21H23.12V.15Q23.12 3.07 21.95 5.36Q20.77 7.66 18.42 9Q16.07 10.35 12.74 10.35Q8.26 10.35 5.4 8.26Q2.54 6.18 2.16 2.58H7.43Q7.85 4.02 9.23 4.87Q10.61 5.72 12.58 5.72Q14.9 5.72 16.34 4.34Q17.78 2.96 17.78 .15V-3.11Q16.75 -1.63 14.95 -.64Q13.15 .34 10.84 .34Q8.19 .34 5.99 -1.02Q3.79 -2.39 2.52 -4.87Q1.25 -7.35 1.25 -10.58Q1.25 -13.76 2.52 -16.22Q3.79 -18.69 5.97 -20.01Q8.15 -21.34 10.84 -21.34Q13.19 -21.34 14.97 -20.41Q16.75 -19.48 17.78 -18.01ZM12.21 -16.68Q10.73 -16.68 9.48 -15.96Q8.23 -15.24 7.45 -13.85Q6.67 -12.47 6.67 -10.58Q6.67 -8.68 7.45 -7.26Q8.23 -5.84 9.5 -5.08Q10.77 -4.32 12.21 -4.32Q13.68 -4.32 14.97 -5.06Q16.26 -5.8 17.02 -7.18Q17.78 -8.57 17.78 -10.5Q17.78 -12.43 17.02 -13.82Q16.26 -15.2 14.97 -15.94Q13.68 -16.68 12.21 -16.68ZM47.76 -21V0H42.42V-2.65Q41.39 -1.29 39.74 -.51Q38.1 .27 36.16 .27Q33.7 .27 31.8 -.78Q29.91 -1.82 28.83 -3.85Q27.75 -5.88 27.75 -8.68V-21H33.05V-9.44Q33.05 -6.94 34.31 -5.59Q35.56 -4.25 37.72 -4.25Q39.92 -4.25 41.17 -5.59Q42.42 -6.94 42.42 -9.44V-21ZM57.92 -21V0H52.61V-21ZM71.04 -21.34Q73.08 -21.34 74.94 -20.45Q76.8 -19.56 77.9 -18.08V-28.05H83.28V0H77.9V-3.11Q76.91 -1.55 75.13 -.61Q73.35 .34 71 .34Q68.34 .34 66.15 -1.02Q63.95 -2.39 62.68 -4.87Q61.41 -7.35 61.41 -10.58Q61.41 -13.76 62.68 -16.22Q63.95 -18.69 66.15 -20.01Q68.34 -21.34 71.04 -21.34ZM72.36 -16.68Q70.88 -16.68 69.63 -15.96Q68.38 -15.24 67.61 -13.85Q66.83 -12.47 66.83 -10.58Q66.83 -8.68 67.61 -7.26Q68.38 -5.84 69.65 -5.08Q70.92 -4.32 72.36 -4.32Q73.84 -4.32 75.13 -5.06Q76.42 -5.8 77.18 -7.18Q77.94 -8.57 77.94 -10.5Q77.94 -12.43 77.18 -13.82Q76.42 -15.2 75.13 -15.94Q73.84 -16.68 72.36 -16.68ZM107.46 -8.91H92.11Q92.3 -6.63 93.7 -5.34Q95.11 -4.06 97.15 -4.06Q100.11 -4.06 101.36 -6.6H107.08Q106.18 -3.56 103.6 -1.61Q101.02 .34 97.27 .34Q94.23 .34 91.83 -1Q89.42 -2.35 88.07 -4.81Q86.73 -7.28 86.73 -10.5Q86.73 -13.76 88.06 -16.22Q89.38 -18.69 91.77 -20.01Q94.16 -21.34 97.27 -21.34Q100.26 -21.34 102.63 -20.05Q105 -18.76 106.31 -16.39Q107.62 -14.03 107.62 -10.95Q107.62 -9.82 107.46 -8.91ZM102.12 -12.47Q102.08 -14.52 100.64 -15.75Q99.2 -16.98 97.12 -16.98Q95.14 -16.98 93.8 -15.79Q92.45 -14.59 92.15 -12.47ZM109.97 -6.63H115.31Q115.46 -5.42 116.5 -4.62Q117.55 -3.83 119.1 -3.83Q120.62 -3.83 121.47 -4.44Q122.32 -5.04 122.32 -5.99Q122.32 -7.01 121.28 -7.52Q120.24 -8.04 117.96 -8.64Q115.61 -9.21 114.12 -9.82Q112.62 -10.42 111.54 -11.68Q110.46 -12.93 110.46 -15.05Q110.46 -16.79 111.46 -18.23Q112.47 -19.67 114.34 -20.51Q116.22 -21.34 118.76 -21.34Q122.51 -21.34 124.75 -19.46Q126.99 -17.59 127.21 -14.4H122.13Q122.02 -15.66 121.09 -16.39Q120.16 -17.13 118.61 -17.13Q117.17 -17.13 116.39 -16.6Q115.61 -16.07 115.61 -15.12Q115.61 -14.06 116.68 -13.51Q117.74 -12.96 119.97 -12.4Q122.25 -11.83 123.73 -11.22Q125.2 -10.61 126.28 -9.34Q127.36 -8.07 127.4 -5.99Q127.4 -4.17 126.4 -2.73Q125.39 -1.29 123.52 -.47Q121.64 .34 119.14 .34Q116.56 .34 114.51 -.59Q112.47 -1.52 111.27 -3.11Q110.08 -4.7 109.97 -6.63ZM143.82 0 136.69 -8.95V0H131.38V-28.05H136.69V-12.09L143.74 -21H150.64L141.39 -10.46L150.71 0Z"
          />
          <path
            fill="#0B7A62"
            d="M52.05 -26.61Q52.05 -27.94 52.97 -28.83Q53.9 -29.72 55.31 -29.72Q56.71 -29.72 57.64 -28.83Q58.56 -27.94 58.56 -26.61Q58.56 -25.28 57.64 -24.39Q56.71 -23.5 55.31 -23.5Q53.9 -23.5 52.97 -24.39Q52.05 -25.28 52.05 -26.61Z"
          />
        </g>
      </svg>
    </>
  );
}
