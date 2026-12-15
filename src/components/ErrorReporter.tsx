"use client";
import { useEffect } from "react";

let sent = 0;
/** Sends a browser error to /api/errors (at most 5 per page load). */
export function sendClientError(e: { message?: string; stack?: string; digest?: string }) {
  if (sent >= 5 || typeof window === "undefined") return;
  sent++;
  const body = JSON.stringify({ message: e.message ?? "", stack: e.stack ?? "", digest: e.digest ?? "", path: window.location.pathname });
  try { fetch("/api/errors", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {}); } catch { /* ignore */ }
}

/** Mounted once in the root layout: reports uncaught browser errors. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (ev: ErrorEvent) => sendClientError({ message: ev.message, stack: ev.error?.stack });
    const onRejection = (ev: PromiseRejectionEvent) => {
      const r = ev.reason as { message?: string; stack?: string } | undefined;
      sendClientError({ message: r?.message ?? String(ev.reason), stack: r?.stack });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
  }, []);
  return null;
}
