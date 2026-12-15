"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { Button, Spinner } from "@/components/ui";
import { Chips, Empty, Pill, adminCall, useAdminRpc } from "@/components/admin/AdminUI";
import { toast } from "@/components/Toast";

type AppError = {
  fingerprint: string; source: "server" | "client" | "api"; message: string; path: string; stack: string; digest: string;
  user_agent: string; user_email: string | null; count: number; users: number; first_seen: string; last_seen: string;
  resolved_at: string | null; resolved_by: string;
};

/** Errors seen on the server and in visitors' browsers, grouped by cause. */
export default function AdminErrors() {
  const { t, lang } = useI18n();
  const [status, setStatus] = useState("open");
  const { data, reload } = useAdminRpc<AppError[]>("admin_errors", { p_status: status });
  const [open, setOpen] = useState<string | null>(null);

  async function resolve(e: AppError, resolved: boolean) {
    if (await adminCall("admin_resolve_error", { p_fingerprint: e.fingerprint, p_resolved: resolved })) {
      toast(t(resolved ? "adm_err_resolved_done" : "adm_err_reopened"));
      await reload();
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-3xl">{t("adm_nav_errors")}</h1>
        <p className="text-sm text-muted">{t("adm_errors_hint")}</p>
      </div>
      <Chips value={status} onChange={setStatus} options={[
        { key: "open", label: t("adm_err_open") }, { key: "resolved", label: t("adm_err_resolved") }, { key: "", label: t("all") }]} />
      {!data ? <div className="py-16 text-center"><Spinner /></div> : data.length === 0 ? <Empty text={t(status === "open" ? "adm_err_none" : "adm_none")} /> : (
        <ul className="space-y-3">
          {data.map((e) => (
            <li key={e.fingerprint} className="rounded-2xl border border-line bg-surface p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={e.source === "client" ? "warn" : e.source === "api" ? "brand" : "danger"}>{t(`adm_err_src_${e.source}`)}</Pill>
                <span className="font-semibold tabular-nums">× {e.count}</span>
                {e.users > 1 ? <span className="text-xs text-muted">{t("adm_err_users", { n: e.users })}</span> : null}
                <span className="ms-auto text-xs text-muted">{t("adm_err_last", { date: formatDateTime(e.last_seen, lang) })}</span>
              </div>
              <p className="mt-2 break-words font-mono text-[13px]" dir="ltr">{e.message}</p>
              {e.path ? <p className="mt-1 break-all text-xs text-muted" dir="ltr">{e.path}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setOpen(open === e.fingerprint ? null : e.fingerprint)}>{t(open === e.fingerprint ? "adm_err_hide" : "adm_err_details")}</Button>
                {e.resolved_at
                  ? <Button size="sm" variant="secondary" onClick={() => void resolve(e, false)}>{t("adm_err_reopen")}</Button>
                  : <Button size="sm" onClick={() => void resolve(e, true)}>{t("adm_err_mark_resolved")}</Button>}
              </div>
              {open === e.fingerprint ? (
                <div className="mt-3 space-y-2 rounded-xl bg-ivory p-3 text-xs" dir="ltr">
                  <p className="text-muted">{t("adm_err_first", { date: formatDateTime(e.first_seen, lang) })}{e.digest ? ` · digest ${e.digest}` : ""}</p>
                  {e.user_email ? <p className="text-muted">{e.user_email}</p> : null}
                  {e.user_agent ? <p className="break-all text-muted">{e.user_agent}</p> : null}
                  {e.stack ? <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all">{e.stack}</pre> : null}
                  {e.resolved_at ? <p className="text-muted">{t("adm_err_resolved_by", { who: e.resolved_by, date: formatDateTime(e.resolved_at, lang) })}</p> : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
