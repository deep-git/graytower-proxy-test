import { createNextProxy } from "@graytower/node/next";
import { type NextRequest, NextResponse } from "next/server";

// Serves the Graytower tracker from this site at /_e. The secret comes from
// GRAYTOWER_PROXY_SECRET; on Vercel, the visitor's IP and location come from the platform.
const graytower = createNextProxy({ prefix: "/_e" });

export async function proxy(request: NextRequest) {
  return (await graytower(request)) ?? NextResponse.next();
}

export const config = { matcher: ["/_e/:path*"] };
