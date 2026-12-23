// Lighthouse CI's puppeteer script for the signed-in check (spec 042), run before each page.
// It puts the host's session cookie in the measured browser's cookie jar, so the browser sends it as
// a signed-in browser does: on the page, whose data the portal's server reads with it, and on the
// page's own /api calls. A Cookie header set through Lighthouse reaches only the page itself, and
// Lighthouse clears no cookies between runs. scripts/perf-signed-in.mjs passes the cookie in the
// environment, so it is in no file and no report.
//
// For the pages scripts/perf-signed-in.mjs lists in PERF_HTML_CHECKS, it then fetches the page
// itself, signed in, and notes whether the HTML the server sends holds the page's heading (spec 042
// FR-015), for the pages with one listed, and whether it holds a style attribute, which the
// production CSP refuses (the browser then draws the element without it). Without the host's data
// the page arrives as the loading skeleton, which has no heading. The note holds the path and the
// results, picked from fixed words, never the page, the cookie or anything else read from the
// response.
const { appendFileSync } = require("node:fs");

/** An element's style attribute, as the server would send one. */
const STYLE_ATTRIBUTE = /<[a-z][^>]*\sstyle=/i;

module.exports = async (browser, { url }) => {
  const { PERF_COOKIE_NAME: name, PERF_COOKIE_VALUE: value } = process.env;
  if (!name || !value) throw new Error("PERF_COOKIE_NAME and PERF_COOKIE_VALUE are required");
  await browser.setCookie({
    name,
    value,
    domain: new URL(url).hostname,
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
  });

  const checks = process.env.PERF_HTML_CHECKS ? JSON.parse(process.env.PERF_HTML_CHECKS) : null;
  const page = new URL(url).pathname;
  if (!checks?.pages.includes(page)) return;
  const heading = checks.headings[page];
  let status = 0;
  let html = "";
  try {
    const response = await fetch(url, {
      headers: { cookie: `${name}=${value}` },
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
    status = response.status;
    html = await response.text();
  } catch {
    // No answer: noted as a page without its heading.
  }
  const result =
    status === 0
      ? "no answer"
      : status >= 300 && status < 400
        ? "redirect"
        : status !== 200
          ? "error status"
          : !heading
            ? "read"
            : html.includes(heading)
              ? "heading"
              : "no heading";
  const styles = status !== 200 ? "not read" : STYLE_ATTRIBUTE.test(html) ? "style" : "no style";
  appendFileSync(checks.file, `${JSON.stringify({ page, result, styles })}\n`);
};
