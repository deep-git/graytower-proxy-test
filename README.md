# Graytower proxy test

A minimal Next.js site that serves the Graytower tracker through `@graytower/node`'s first-party
proxy (`proxy.ts`, prefix `/_e`), for testing a real proxied deploy on Vercel. It's the SDK's
`examples/next` with the SDK installed from npm, so Vercel can build it.

## Deploy

1. Push this folder to a repository on your GitHub account.
2. In Vercel: **Add New → Project**, import the repository. Root directory `./`, preset Next.js.
   Deploy once: note the `*.vercel.app` hostname.
3. In Graytower: add a **test website** whose domain is that hostname (its pageviews are real data,
   so keep it apart from your real site). In its **Settings → Developer**, create a proxy secret
   and copy its write key.
4. In Vercel, **Settings → Environment Variables**:
   - `GRAYTOWER_PROXY_SECRET`: the `gtp_…` secret (server-only).
   - `NEXT_PUBLIC_GRAYTOWER_WRITE_KEY`: the test website's write key (public, as in any snippet).
   - Optional `NEXT_PUBLIC_GRAYTOWER_DOMAIN`: the website's domain, if it isn't the project's
     production hostname.
5. Redeploy, so the variables take effect.

## Check

```sh
npm install
npm run check -- --site https://your-test.vercel.app --write-key <key> --skip-forged
npm run check -- --site https://your-test.vercel.app --write-key <key>
npm run check -- --site https://your-test.vercel.app --write-key <key> --burst
```

The first run proves the proxy works without raising the untrusted warning; the second adds the
forged-header checks against graytower.app; the third hits the per-visitor rate limit (in parallel, within one minute) while you
visit the site from another network. Each run ends with what to confirm in the dashboard.
