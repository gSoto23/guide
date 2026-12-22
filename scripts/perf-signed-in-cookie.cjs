// Lighthouse CI's puppeteer script for the signed-in check (spec 042), run before each page.
// It puts the host's session cookie in the measured browser's cookie jar, so the browser sends it as
// a signed-in browser does: on the page, whose data the portal's server reads with it, and on the
// page's own /api calls. A Cookie header set through Lighthouse reaches only the page itself, and
// Lighthouse clears no cookies between runs. scripts/perf-signed-in.mjs passes the cookie in the
// environment, so it is in no file and no report.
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
};
