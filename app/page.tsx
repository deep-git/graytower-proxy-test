import Link from "next/link";

export default function Home() {
  const configured = Boolean(process.env.NEXT_PUBLIC_GRAYTOWER_WRITE_KEY);
  return (
    <main>
      <h1>Graytower proxy test</h1>
      <p>
        This site loads the Graytower tracker from <code>/_e/js/script.js</code> and sends its
        events to <code>/_e/api/collect</code>, through <code>proxy.ts</code>.
      </p>
      <p>{configured ? "The tracker is installed on this page." : "Set NEXT_PUBLIC_GRAYTOWER_WRITE_KEY to install the tracker."}</p>
      <p>
        <Link href="/about">Another page</Link>
      </p>
    </main>
  );
}
