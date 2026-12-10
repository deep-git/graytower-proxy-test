import Script from "next/script";
import type { ReactNode } from "react";

// The test website's root domain in Graytower: this deploy's own hostname by default.
const domain =
  process.env.NEXT_PUBLIC_GRAYTOWER_DOMAIN ?? process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
const writeKey = process.env.NEXT_PUBLIC_GRAYTOWER_WRITE_KEY;

export const metadata = { title: "Graytower proxy test" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "48px auto", padding: "0 16px" }}>
        {children}
        {/* The tracker, served from this site through proxy.ts (/_e is the proxy's prefix). */}
        {writeKey && domain ? (
          <Script
            src="/_e/js/script.js"
            strategy="afterInteractive"
            data-domain={domain}
            data-write-key={writeKey}
            data-gt-batch="true"
          />
        ) : null}
      </body>
    </html>
  );
}
