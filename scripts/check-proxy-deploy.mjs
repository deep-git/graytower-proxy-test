// Checks a real first-party proxy deploy over HTTP: a site that serves the Graytower tracker
// through @graytower/node's proxy (this app on Vercel).
//
//   node scripts/check-proxy-deploy.mjs --site https://your-test.vercel.app --write-key <key>
//
// Options: --prefix /_e (the proxy's prefix), --api https://graytower.app, --skip-forged,
// --burst [n] (send n proxied pageviews in a row, default 125, to hit the per-visitor limit).
//
// Use a dedicated test website: the tracker has no test mode, so the pageviews it sends are real
// data. Its root must be the site's domain, and its proxy secret set as GRAYTOWER_PROXY_SECRET on
// the deploy. The collector answers 204 whether it stored a pageview or not, so the checks that
// need storage end with what to look for in the dashboard.
import { randomUUID } from "node:crypto";

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .map((arg, i, all) =>
      arg.startsWith("--")
        ? [arg.slice(2), all[i + 1]?.startsWith("--") ? true : (all[i + 1] ?? true)]
        : undefined,
    )
    .filter(Boolean),
);
const site = typeof args.site === "string" ? args.site.replace(/\/+$/, "") : undefined;
const writeKey = typeof args["write-key"] === "string" ? args["write-key"] : undefined;
const prefix = `/${String(args.prefix ?? "/_e").replace(/^\/+|\/+$/g, "")}`;
const api = String(args.api ?? "https://graytower.app").replace(/\/+$/, "");
if (!site || !writeKey) {
  console.error(
    "Usage: node scripts/check-proxy-deploy.mjs --site https://your-test.vercel.app --write-key <key> [--prefix /_e] [--api https://graytower.app] [--skip-forged] [--burst [n]]",
  );
  process.exit(1);
}

const run = randomUUID().slice(0, 8);
const visitor = randomUUID();
const userAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
let failed = false;
const check = (label, ok, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok || !detail ? "" : `: ${detail}`}`);
};

/** A pageview as the tracker sends it, for a path unique to this run. */
function pageview(path) {
  return JSON.stringify({
    writeKey,
    anonymousId: visitor,
    eventId: randomUUID(),
    occurredAt: new Date().toISOString(),
    path,
    title: "Graytower proxy check",
  });
}
const browserHeaders = {
  "content-type": "text/plain",
  "user-agent": userAgent,
  origin: site,
  referer: `${site}/`,
};

if (args.burst) {
  // Per-visitor rate limit: through a trusted proxy, the collector's IP limit counts per
  // (website, visitor IP), 120 requests a minute. Run this from one network, and meanwhile load
  // the site from another (a phone on mobile data): that visitor must not be limited.
  // The limit counts per fixed one-minute window, so send everything within one: start just
  // after a minute boundary, and send in parallel so it takes seconds, not minutes.
  const count = typeof args.burst === "string" && Number.isInteger(Number(args.burst)) ? Number(args.burst) : 140;
  const wait = 61_000 - (Date.now() % 60_000);
  console.log(`starting at the next minute, in ${Math.round(wait / 1000)} s…`);
  await new Promise((resolve) => setTimeout(resolve, wait));
  const started = Date.now();
  const statuses = [];
  for (let i = 0; i < count; i += 20) {
    const batch = Array.from({ length: Math.min(20, count - i) }, () =>
      fetch(`${site}${prefix}/api/collect`, {
        method: "POST",
        headers: browserHeaders,
        body: pageview(`/graytower-proxy-check/${run}/burst`),
      }).then((response) => response.status, () => 0),
    );
    statuses.push(...(await Promise.all(batch)));
  }
  const counts = statuses.reduce((all, status) => ({ ...all, [status]: (all[status] ?? 0) + 1 }), {});
  console.log(`burst of ${count} in ${((Date.now() - started) / 1000).toFixed(1)} s: ${JSON.stringify(counts)}`);
  check(
    "the visitor is rate limited after about 120 requests in a minute",
    (counts[429] ?? 0) > 0 && (counts[204] ?? 0) <= 125,
    `${counts[204] ?? 0} accepted, ${counts[429] ?? 0} limited`,
  );
  console.log(
    "\nNow, within the same minute, load the site from another network (a phone on mobile data):\nits visit must arrive in Graytower. If it doesn't, visitors share one limit and the proxy isn't trusted.",
  );
  process.exit(failed ? 1 : 0);
}

// 1. The proxy serves the tracker, as graytower.app does.
const proxied = await fetch(`${site}${prefix}/js/script.js`);
const proxiedText = await proxied.text();
const direct = await fetch(`${api}/js/script.js`);
const directText = await direct.text();
check(
  "the proxy serves the tracker",
  proxied.status === 200 && /javascript/.test(proxied.headers.get("content-type") ?? ""),
  `${proxied.status} ${proxied.headers.get("content-type")}`,
);
check(
  "it's the same script graytower.app serves",
  proxiedText === directText,
  `${proxiedText.length} bytes through the proxy, ${directText.length} direct (a deploy in between can explain it)`,
);
check(
  "the script can be cached",
  !/no-store/.test(proxied.headers.get("cache-control") ?? "no-store"),
  proxied.headers.get("cache-control") ?? "no cache-control",
);

// 2. Nothing outside the tracker's paths goes through.
for (const path of ["/js/not-the-tracker.js", "/api/v1/events", "/dashboard"]) {
  const response = await fetch(`${site}${prefix}${path}`, { redirect: "manual" });
  check(`${prefix}${path} isn't forwarded`, response.status === 404, String(response.status));
}

// 3. A proxied pageview, with a cookie and a forged visitor IP the proxy must drop.
const proxiedPath = `/graytower-proxy-check/${run}`;
const collect = await fetch(`${site}${prefix}/api/collect`, {
  method: "POST",
  headers: {
    ...browserHeaders,
    cookie: "session=must-not-leave-the-site",
    "x-graytower-client-ip": "198.51.100.66",
  },
  body: pageview(proxiedPath),
});
check("the proxy forwards collect", collect.status === 204, String(collect.status));
check(
  "the collector's answer isn't cached",
  collect.headers.get("cache-control") === "no-store",
  collect.headers.get("cache-control") ?? "none",
);

// 4. Straight to graytower.app, without the proxy: forged proxy headers are flagged, not trusted.
if (!args["skip-forged"]) {
  for (const [label, headers] of [
    ["a forged visitor IP without a secret", { "x-graytower-client-ip": "198.51.100.66" }],
    [
      "a forged visitor IP with a wrong secret",
      {
        "x-graytower-client-ip": "198.51.100.66",
        "x-graytower-proxy-secret": `gtp_${"x".repeat(43)}`,
      },
    ],
  ]) {
    const response = await fetch(`${api}/api/collect`, {
      method: "POST",
      headers: { ...browserHeaders, ...headers },
      body: pageview(`/graytower-proxy-check/${run}/forged`),
    });
    check(
      `graytower.app flags ${label} as untrusted`,
      response.headers.get("x-graytower-proxy") === "untrusted",
      `${response.status}, X-Graytower-Proxy: ${response.headers.get("x-graytower-proxy")}`,
    );
  }
}

console.log(`
Now check in Graytower, for the test website:
- Developer settings, Proxy secrets: the secret's "Last used" moved (it's written at most every
  5 minutes). That's the collector accepting the deploy's secret.
- Pages: ${proxiedPath} has one visit, located where you are (not where the deploy runs).
  It's there at all, so the hosting-network filter didn't drop the proxied visit.
- Developer settings: ${
  args["skip-forged"]
    ? 'no "untrusted proxy" warning. Then run again without --skip-forged: the warning should appear.'
    : `this run's own forged requests (${proxiedPath}/forged) raise an "untrusted proxy" warning, on purpose.`
}
- The deploy's logs: no "[graytower]" errors or warnings from the proxy.

Per-visitor rate limits: run again with --burst, and meanwhile visit the site from another network.`);
process.exitCode = failed ? 1 : 0;
