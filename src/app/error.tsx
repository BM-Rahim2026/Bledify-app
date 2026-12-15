"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useI18n } from "@/lib/i18n";
import { Logo } from "@/components/Logo";
import { sendClientError } from "@/components/ErrorReporter";

/** Shown when a page fails; "Réessayer" renders it again. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => { console.error(error); sendClientError(error); }, [error]);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-ivory px-6 text-center">
      <Logo height={32} />
      <h1 className="font-display text-2xl">{t("err_page_title")}</h1>
      <p className="max-w-sm text-muted">{t("err_page_sub")}</p>
      <div className="flex gap-2">
        <button type="button" onClick={reset} className="rounded-xl bg-brand px-5 py-3 font-semibold text-white">{t("retry")}</button>
        <Link href="/" className="rounded-xl border border-line bg-surface px-5 py-3 font-semibold">{t("back_home")}</Link>
      </div>
      {error.digest ? <p className="text-xs text-muted" dir="ltr">ref. {error.digest}</p> : null}
    </main>
  );
}
