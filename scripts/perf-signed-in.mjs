// Lighthouse on the host's signed-in pages (spec 042), run by scripts/perf-signed-in.sh once the
// API answers. It signs in synthetic accounts with the email code from Mailpit, makes the staff
// one the master administrator, and runs the seed for the host. Lighthouse cannot sign in, so
// before each page scripts/perf-signed-in-cookie.cjs puts the host's session cookie in the
// measured browser's cookie jar. The browser then sends it as a signed-in browser does: on the page
// itself (the portal's server reads the page's data with it) and on the page's own /api/* calls.
// Nothing in between adds or changes it. The cookie travels in the environment, not in Lighthouse's
// settings, so no report keeps it; the reports are still scrubbed before they are uploaded.
// Before each page's runs, that script also fetches the page signed in and notes whether the
// server's HTML holds the page's heading, for Inicio, «Agregar propiedad» and the guide editor
// (spec 042 FR-015), and whether it holds a style attribute, which the production CSP refuses.
// Then it prints each run's LCP, the server's answer, the runner's CPU and the costliest scripts,
// and Propiedades runs five more times with DevTools throttling; both are only reported.
// Exits with Lighthouse CI's code, or 1 when a page arrived without its heading or with a style
// attribute.
import { spawn, spawnSync } from "node:child_process";
import {
  appendFileSync,
  closeSync,
  ftruncateSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { API_URL, MAILPIT_URL, PORTAL_URL } = process.env;
for (const [name, value] of Object.entries({ API_URL, MAILPIT_URL, PORTAL_URL })) {
  if (!value) throw new Error(`${name} is required`);
}
const REPORTS = [".lighthouseci", ".lighthouseci-signed-in"];
// Synthetic addresses only; the seed refuses an account that already has other data.
const STAFF = "perf-staff@example.com";
const HOST = "perf-host@example.com";
const BUSINESS = "perf-business@example.com";
// The seed's fullest house: every block, photos and a video (spec 039).
const HOUSE = "Casa Prueba Completa";

/** Calls the API with a session's cookies, keeping any it sets. */
async function call(jar, path, { method = "GET", body } = {}) {
  const response = await fetch(new URL(path, API_URL), {
    method,
    headers: {
      origin: PORTAL_URL,
      "content-type": "application/json",
      cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; "),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const at = pair.indexOf("=");
    jar.set(pair.slice(0, at), pair.slice(at + 1));
  }
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status}`);
  return text ? JSON.parse(text) : null;
}

/** The 6-digit code in the newest email to an address. */
async function codeFor(email) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const query = encodeURIComponent(`to:${email}`);
    const found = await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}&limit=1`)).json();
    if (found.messages[0]) {
      const message = await (
        await fetch(`${MAILPIT_URL}/api/v1/message/${found.messages[0].ID}`)
      ).json();
      const code = message.Text.match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("No sign-in code arrived");
}

/** Signs in with an emailed code, creating the account when it is new; returns its cookies. */
async function signIn(email) {
  const jar = new Map();
  await fetch(`${MAILPIT_URL}/api/v1/messages`, { method: "DELETE" });
  await call(jar, "/api/auth/email-otp/send-verification-otp", {
    method: "POST",
    body: { email, type: "sign-in" },
  });
  await call(jar, "/api/auth/sign-in/email-otp", {
    method: "POST",
    body: { email, otp: await codeFor(email) },
  });
  return jar;
}

/** Runs a package's built command with this Node, from the package's folder. */
function run(folder, script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: folder, stdio: "inherit" });
  if (result.status !== 0) throw new Error(`${script} exited ${result.status ?? result.error}`);
}

await signIn(STAFF);
run("packages/db", "dist/cli/staff.js", ["master", "--email", STAFF]);
run("apps/api", "dist/cli/seed.js", ["--host", HOST, "--business", BUSINESS]);

const host = await signIn(HOST);
const me = await call(host, "/api/v1/me");
const workspace = me.lastWorkspaceId ?? me.memberships[0].workspaceId;
// The worker prepares the seeded photos after the seed; the pages are measured once they are
// ready, as a host would see them, so the house covers stop changing for six seconds (90 s at most).
let items = [];
for (let poll = 0, same = 0, last = ""; poll < 45 && same < 3; poll++) {
  ({ items } = await call(host, `/api/v1/workspaces/${workspace}/properties?limit=100`));
  const covers = items.map((item) => `${item.id}:${item.cover?.smallUrl ? 1 : 0}`).join();
  same = covers === last ? same + 1 : 0;
  last = covers;
  if (same < 3) await new Promise((resolve) => setTimeout(resolve, 2000));
}
const house = items.find((item) => item.name === HOUSE) ?? items[0];
// Only the session cookie, as a browser signed in on this machine sends it.
const session = [...host].find(([name]) => name.endsWith("guidesk.session_token"));
if (!session) throw new Error("The host's sign-in set no session cookie");
const [, token] = session;
/** The value as the jar keeps it, as a browser may decode it, and the session token alone. */
function forms(value) {
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Not percent-encoded: the value as is.
  }
  // Longest first, so a shorter form never splits a longer one before it is replaced.
  return [...new Set([value, decoded, decoded.split(".")[0]])]
    .filter((form) => form.length >= 16)
    .sort((a, b) => b.length - a.length);
}
const secrets = forms(token);
// The account is synthetic and the database is gone after the run; still, the token never shows.
if (process.env.GITHUB_ACTIONS) {
  for (const secret of secrets) process.stdout.write(`::add-mask::${secret}\n`);
}

/**
 * Replaces the token, in each of its forms, in every file under the report folders. Each file is
 * read and rewritten through one descriptor, so it can't change between the two.
 */
function scrub(folder) {
  let entries;
  try {
    entries = readdirSync(folder, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      scrub(path);
      continue;
    }
    const file = openSync(path, "r+");
    try {
      const text = readFileSync(file, "utf8");
      const clean = secrets.reduce(
        (result, secret) => result.replaceAll(secret, "[removed]"),
        text,
      );
      if (clean !== text) {
        ftruncateSync(file, 0);
        writeSync(file, clean, 0, "utf8");
      }
    } finally {
      closeSync(file);
    }
  }
}

/** As React writes text into HTML. */
const asHtml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");

/**
 * The four pages the portal draws on the server with the host's data (spec 042 FR-006), each with
 * what the report prints for it: fixed words, never a path read from the API, since the report goes
 * to the step summary file.
 */
const PAGE_LIST = [
  { path: "/es/home", label: "/es/home" },
  { path: "/es/properties", label: "/es/properties" },
  { path: "/es/properties/new", label: "/es/properties/new" },
  { path: `/es/properties/${house.id}/guide`, label: "/es/properties/{id}/guide" },
];
const PAGES = PAGE_LIST.map((entry) => entry.path);

/**
 * Spec 042 FR-015, blocking: each page's heading as the server draws it with the host's data. A
 * page whose server read gave up arrives as the loading skeleton, which has no heading.
 */
const HEADINGS = {
  "/es/home": '<h1 id="home-title">Inicio</h1>',
  "/es/properties/new": "<h1>Nueva propiedad</h1>",
  [`/es/properties/${house.id}/guide`]: `<h1 id="guide-title">${asHtml(house.name)} · Guía</h1>`,
};
// scripts/perf-signed-in-cookie.cjs notes each page's check here; the folder is the system's own.
const CHECKS = join(mkdtempSync(join(tmpdir(), "perf-html-")), "checks.jsonl");

// For scripts/perf-signed-in-cookie.cjs, which Lighthouse CI runs before each page.
const SIGNED_IN = {
  ...process.env,
  PERF_COOKIE_NAME: session[0],
  PERF_COOKIE_VALUE: token,
  PERF_HTML_CHECKS: JSON.stringify({ file: CHECKS, pages: PAGES, headings: HEADINGS }),
};

/**
 * Whether each page in HEADINGS arrived with its heading in the HTML the server sent, signed in
 * (spec 042 FR-015), and whether any of the four held a style attribute: the production CSP
 * refuses those, and the browser draws the element without them. Prints one line per page and
 * check, and returns false when a page failed either or was not checked.
 */
function htmlReport() {
  let notes = [];
  try {
    notes = readFileSync(CHECKS, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch {
    // Nothing noted: every page counts as not checked.
  }
  /** Why a page failed, by the cookie script's result. */
  const reasons = {
    "no heading": "HTTP 200",
    redirect: "a redirect",
    "error status": "an error status",
    "no answer": "no answer within 30 s",
  };
  let passed = true;
  // Each line names its page by its label and its reason from `reasons`, both fixed words.
  const reasonOf = (note) => reasons[note.result] ?? "an unknown result";
  const noteOf = (page) => notes.find((candidate) => candidate.page === page);
  const headings = PAGE_LIST.filter(({ path }) => path in HEADINGS).map(({ path, label }) => {
    const note = noteOf(path);
    if (note?.result !== "heading") passed = false;
    if (!note) return `${label}: not checked`;
    if (note.result === "heading") return `${label}: heading in the HTML`;
    return `${label}: no heading in the HTML (${reasonOf(note)})`;
  });
  // The cookie script checks only the pages of PAGES, so a heading for any other is never checked.
  if (Object.keys(HEADINGS).some((page) => !PAGES.includes(page))) {
    passed = false;
    headings.push("A heading is set for a page that isn't checked");
  }
  const styles = PAGE_LIST.map(({ path, label }) => {
    const note = noteOf(path);
    if (note?.styles !== "no style") passed = false;
    if (!note) return `${label}: not checked`;
    if (note.styles === "no style") return `${label}: no style attribute`;
    if (note.styles === "style") return `${label}: a style attribute, which the CSP refuses`;
    return `${label}: not read (${reasonOf(note)})`;
  });
  const text =
    `The server's HTML, signed in (spec 042 FR-015):\n${headings.join("\n")}\n` +
    `Style attributes in the server's HTML, which the CSP refuses:\n${styles.join("\n")}\n`;
  process.stdout.write(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  if (!passed && process.env.GITHUB_ACTIONS) {
    process.stdout.write(
      "::error::A page arrived without its heading, or with a style attribute, in the server's HTML.\n",
    );
  }
  return passed;
}

/**
 * Propiedades with DevTools throttling, five runs, only reported (spec 042 FR-003). Under the
 * founder's waiver its simulated LCP is a warning; these numbers show the page on a throttled
 * connection on this machine, for the founder's later choice of method. Nothing here can fail the
 * job: an error is printed, and the job keeps Lighthouse CI's own result.
 */
function devtoolsReport() {
  const started = Date.now();
  const folder = join(process.cwd(), ".lighthouseci-signed-in", "devtools");
  try {
    mkdirSync(folder, { recursive: true });
    // lhci keeps its runs in `.lighthouseci` under its working folder; this one is uploaded.
    spawnSync(
      join(process.cwd(), "node_modules/.bin/lhci"),
      [
        "collect",
        `--config=${join(process.cwd(), "lighthouserc.signed-in.json")}`,
        "--numberOfRuns=5",
        "--settings.throttlingMethod=devtools",
        // lhci reads the script relative to its working folder.
        "--puppeteerScript=../../scripts/perf-signed-in-cookie.cjs",
        `--url=${new URL("/es/properties", PORTAL_URL)}`,
      ],
      // Signed in, without the HTML checks: those run with the four pages above.
      {
        cwd: folder,
        env: { ...SIGNED_IN, PERF_HTML_CHECKS: "" },
        stdio: "inherit",
        timeout: 6 * 60_000,
      },
    );
    const runs = join(folder, ".lighthouseci");
    const values = readdirSync(runs)
      .filter((name) => /^lhr-.*\.json$/.test(name))
      .map((name) => JSON.parse(readFileSync(join(runs, name), "utf8")))
      .filter((lhr) => lhr.configSettings?.throttlingMethod === "devtools")
      .map((lhr) => lhr.audits["largest-contentful-paint"].numericValue / 1000)
      .sort((a, b) => a - b);
    if (values.length === 0) throw new Error("no run finished");
    const median = values[Math.floor(values.length / 2)];
    const seconds = (value) => `${value.toFixed(2)} s`;
    const minutes = ((Date.now() - started) / 60_000).toFixed(1);
    const line =
      `Propiedades, DevTools throttling, report only: LCP ${values.map(seconds).join(", ")}; ` +
      `median ${seconds(median)}, spread ${seconds(values.at(-1) - values[0])}; ${minutes} min`;
    process.stdout.write(`${line}\n`);
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
  } catch (error) {
    process.stdout.write(`Propiedades with DevTools throttling: not measured (${error.message})\n`);
  }
}

/** The paths the portal's server reads for these pages (apps/portal/lib/server-read.ts). */
const SERVER_READS =
  /^\/api\/v1\/(me|workspaces\/[^/]+\/(home|properties|properties\/(limits|start-options)|properties\/[^/]+\/guide))$/;
const LCP_PARTS = {
  timeToFirstByte: "first byte",
  resourceLoadDelay: "load delay",
  resourceLoadDuration: "load",
  elementRenderDelay: "render delay",
};

/**
 * Each run, in order, only reported (spec 042 FR-003): the LCP with its element's tag, how many
 * microseconds after the first contentful paint it was painted, and its observed parts (Lighthouse
 * estimates a text LCP painted with the FCP from the FCP's requests, and any other LCP from every
 * request that is not a low-priority image); how long the server took to answer the page; whether the page arrived drawn on
 * the server, which shows as the browser not fetching the server read's data itself; the runner's
 * CPU benchmark; and the run's costliest scripts. Lighthouse slows the CPU 4× on any machine, so a
 * slower runner blocks longer; the benchmark is for a later choice of CPU slowdown. Only derived
 * values are printed: no ids, addresses or page text. Nothing here can fail the job.
 */
function runnerReport() {
  const name = (url, page) => {
    if (url === page) return "the page";
    if (!URL.canParse(url)) return url;
    return new URL(url).pathname.split("/").at(-1) || url;
  };
  try {
    const runs = join(process.cwd(), ".lighthouseci");
    const lines = readdirSync(runs)
      .filter((file) => /^lhr-.*\.json$/.test(file))
      .map((file) => JSON.parse(readFileSync(join(runs, file), "utf8")))
      .map((lhr) => {
        const page = lhr.finalDisplayedUrl ?? lhr.requestedUrl;
        const path = new URL(page).pathname.replace(/[0-9a-f-]{36}/, "{id}");
        const audit = (id) => lhr.audits[id] ?? {};
        const ms = (value) => `${Math.round(value)} ms`;
        const breakdown = audit("lcp-breakdown-insight").details?.items ?? [];
        const node = breakdown.find((item) => item.type === "node");
        const tag = node?.path?.split(",").at(-1)?.toLowerCase() ?? "?";
        const observed = audit("metrics").details?.items?.[0] ?? {};
        const gap =
          observed.observedLargestContentfulPaintTs - observed.observedFirstContentfulPaintTs;
        const afterFcp = Number.isFinite(gap) ? `${gap} µs after FCP` : "FCP not read";
        const parts = (breakdown.find((item) => item.type === "table")?.items ?? [])
          .filter((part) => LCP_PARTS[part.subpart])
          .map((part) => `${LCP_PARTS[part.subpart]} ${ms(part.duration)}`)
          .join(", ");
        const browserReads = (audit("network-requests").details?.items ?? []).filter(
          (request) =>
            URL.canParse(request.url) && SERVER_READS.test(new URL(request.url).pathname),
        ).length;
        const drawn =
          browserReads === 0
            ? "drawn on the server"
            : `loaded in the browser (${browserReads} of the server's reads)`;
        const tasks = audit("long-tasks").details?.items ?? [];
        const longest = Math.max(0, ...tasks.map((task) => task.duration));
        const scripts = (audit("bootup-time").details?.items ?? [])
          .slice(0, 3)
          .map((item) => `${name(item.url, page)} ${ms(item.total)}`)
          .join(", ");
        const text =
          `${path}: LCP ${ms(audit("largest-contentful-paint").numericValue)} ` +
          `(${tag}, ${afterFcp}; ${parts}), ` +
          `server answered in ${ms(audit("server-response-time").numericValue)}, ${drawn}; ` +
          `benchmark ${Math.round(lhr.environment.benchmarkIndex)}, ` +
          `TBT ${ms(audit("total-blocking-time").numericValue)}, ${tasks.length} long tasks ` +
          `(longest ${ms(longest)}); costliest: ${scripts}`;
        return { path, time: lhr.fetchTime, text };
      })
      .sort((a, b) => a.path.localeCompare(b.path) || a.time.localeCompare(b.time))
      .map((run) => run.text);
    if (lines.length === 0) throw new Error("no run finished");
    const text = `Each run, report only:\n${lines.join("\n")}\n`;
    process.stdout.write(text);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  } catch (error) {
    process.stdout.write(`Each run: not read (${error.message})\n`);
  }
}

const lhci = spawn(
  "node_modules/.bin/lhci",
  [
    "autorun",
    "--config=./lighthouserc.signed-in.json",
    "--collect.puppeteerScript=scripts/perf-signed-in-cookie.cjs",
    ...PAGES.map((page) => `--collect.url=${new URL(page, PORTAL_URL)}`),
  ],
  { env: SIGNED_IN, stdio: "inherit" },
);
lhci.on("exit", (code) => {
  const drawn = htmlReport();
  runnerReport();
  devtoolsReport();
  for (const folder of REPORTS) scrub(folder);
  process.exit(code !== 0 ? (code ?? 1) : drawn ? 0 : 1);
});
