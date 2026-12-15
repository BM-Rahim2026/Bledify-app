"use client";
import { useEffect } from "react";
import { sendClientError } from "@/components/ErrorReporter";

/** Last resort when even the root layout fails: plain page, both languages, reported to admin › Erreurs. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { sendClientError(error); }, [error]);
  return (
    <html lang="fr">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f7f3ec", color: "#1f2421", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0, textAlign: "center", padding: 24 }}>
        <div>
          <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Un problème est survenu · حدث خلل</h1>
          <p style={{ color: "#6b6f6c", margin: "0 0 16px" }}>Merci de réessayer. · يرجى إعادة المحاولة.</p>
          <button type="button" onClick={reset} style={{ background: "#1c4430", color: "#fff", border: 0, borderRadius: 12, padding: "12px 20px", fontWeight: 600 }}>Réessayer · إعادة المحاولة</button>
        </div>
      </body>
    </html>
  );
}
