import { NextResponse, type NextRequest } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";
import { reportError } from "@/lib/server/errors";

// Errors seen in visitors' browsers. Small bodies only, and at most 20 reports a minute per address.
const hits = new Map<string, { n: number; at: number }>();
function allowed(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) { hits.set(ip, { n: 1, at: now }); return true; }
  h.n++;
  if (hits.size > 5000) hits.clear();
  return h.n <= 20;
}
// browser noise that is not Bledify's fault
const NOISE = /ResizeObserver loop|Non-Error promise rejection|chrome-extension:|moz-extension:|safari-extension:|Script error\.?$|Load failed|NetworkError|Failed to fetch/i;

export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "?";
  if (!allowed(ip)) return new NextResponse(null, { status: 429 });
  const raw = await req.text();
  if (raw.length > 8000) return new NextResponse(null, { status: 413 });
  let b: { message?: unknown; stack?: unknown; path?: unknown; digest?: unknown };
  try { b = JSON.parse(raw); } catch { return new NextResponse(null, { status: 400 }); }
  const message = String(b.message ?? "").slice(0, 500);
  const stack = String(b.stack ?? "").slice(0, 4000);
  if (!message || NOISE.test(message) || NOISE.test(stack)) return new NextResponse(null, { status: 204 });
  const { data } = await (await serverSupabase()).auth.getUser().catch(() => ({ data: { user: null } }));
  await reportError({
    source: "client", message, stack, path: String(b.path ?? ""), digest: String(b.digest ?? ""),
    userAgent: req.headers.get("user-agent") ?? "", userId: data.user?.id ?? null,
  });
  return new NextResponse(null, { status: 204 });
}
