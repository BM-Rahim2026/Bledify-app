import "server-only";
import { createHash } from "node:crypto";
import { adminSupabase } from "@/lib/supabase/server";

export type ErrorReport = {
  source: "server" | "client" | "api";
  message: string;
  stack?: string;
  path?: string;
  digest?: string;
  userAgent?: string;
  userId?: string | null;
};

// Same cause = same group: numbers, ids and quoted values are blanked before hashing.
const normalize = (s: string) => s
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
  .replace(/\d+/g, "<n>")
  .replace(/(["'«»]).{0,80}?\1/g, "<v>");
const firstFrame = (stack = "") => (stack.split("\n").find((l) => /\bat\b|@/.test(l)) ?? "").replace(/:\d+:\d+/g, "").trim();
// Keep diagnostics useful without persisting common credentials or customer contacts.
function redact(input: string) {
  return input
    .replace(/([?&]|#)[^\s)]+/g, "[params]")
    .replace(/\bBearer\s+[^\s,;]+/gi, "Bearer [hidden]")
    .replace(/(["']?(?:password|access_token|refresh_token|api[_-]?key|authorization|cookie)["']?\s*[:=]\s*).*/gi, "$1[hidden]")
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[email]")
    .replace(/(?:\+213|00213|\b0)[ -]?[567](?:[ -]?\d){8}\b/g, "[phone]");
}

/** Path without the query string (it can carry personal details). */
export const cleanPath = (p = "") => redact(p.split(/[?#]/)[0]).slice(0, 300);

/** Records an error in the database (admin › Erreurs). Never throws. */
export async function reportError(r: ErrorReport): Promise<void> {
  try {
    const db = adminSupabase();
    if (!db) return;
    const message = redact((r.message || "Unknown error").slice(0, 2000)).slice(0, 500);
    const stack = redact((r.stack ?? "").slice(0, 8000)).slice(0, 4000);
    const fingerprint = createHash("sha256")
      .update(`${r.source}|${normalize(message)}|${normalize(firstFrame(stack))}|${r.source === "client" ? "" : cleanPath(r.path)}`)
      .digest("hex").slice(0, 16);
    await db.rpc("log_app_error", { p: {
      fingerprint, source: r.source, message, path: cleanPath(r.path), stack,
      digest: redact((r.digest ?? "").slice(0, 128)), user_agent: redact((r.userAgent ?? "").slice(0, 300)), user_id: r.userId ?? "",
    } });
  } catch { /* monitoring must never break the app */ }
}
