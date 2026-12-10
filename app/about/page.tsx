import Link from "next/link";

export default function About() {
  return (
    <main>
      <h1>Another page</h1>
      <p>A second pageview through the proxy.</p>
      <p>
        <Link href="/">Back</Link>
      </p>
    </main>
  );
}
