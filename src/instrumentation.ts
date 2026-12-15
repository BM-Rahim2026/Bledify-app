import type { Instrumentation } from "next";

// Uncaught server errors (pages, route handlers, server actions, proxy) → admin › Erreurs.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const e = err as { message?: string; stack?: string; digest?: string };
  // redirects and "not found" are normal control flow, not errors
  if (typeof e?.digest === "string" && /^(NEXT_REDIRECT|NEXT_HTTP_ERROR_FALLBACK|NEXT_NOT_FOUND)/.test(e.digest)) return;
  const { reportError } = await import("@/lib/server/errors");
  const ua = request.headers["user-agent"];
  await reportError({
    source: "server",
    message: e?.message ?? String(err),
    stack: e?.stack,
    digest: e?.digest,
    path: `${context.routeType} ${context.routePath || request.path}`,
    userAgent: Array.isArray(ua) ? ua[0] : ua,
  });
};
