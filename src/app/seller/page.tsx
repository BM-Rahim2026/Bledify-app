"use client";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n";
import { shopUrl, useSeller } from "@/lib/seller";
import { Button, Card } from "@/components/ui";
import { PageHeader } from "@/components/PageHeader";
import { NotificationBell } from "@/components/NotificationBell";
import type { DictKey } from "@/lib/i18n/dict";

type Warning = { id: number; level: "warning" | "final"; reason: string; details: string; created_at: string };

type Stats = { by_status: Record<string, number>; revenue_month_dzd: number; week: number };

export default function Dashboard() {
  const { t, lang, formatDZD } = useI18n();
  const { shop } = useSeller();
  const [s, setS] = useState<Stats | null>(null);
  const [products, setProducts] = useState<number | null>(null);
  const [low, setLow] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [copied, setCopied] = useState(false);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const link = shopUrl(shop.slug);

  useEffect(() => {
    let stale = false;
    const db = supabase();
    void Promise.all([
      db.rpc("seller_stats"),
      db.from("products").select("id", { count: "exact", head: true }),
      db.from("products").select("id", { count: "exact", head: true }).lte("stock", 3),
      db.rpc("my_shop_warnings"),
    ]).then(([stats, total, stock, notices]) => {
      if (stale) return;
      setFailed(Boolean(stats.error || total.error || stock.error || notices.error));
      setS(stats.data as Stats | null);
      setProducts(total.count);
      setLow(stock.count);
      if (!notices.error) setWarnings((notices.data as Warning[]) ?? []);
    }).catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [attempt]);

  const n = (k: string) => s?.by_status?.[k] ?? 0;
  const tiles = [
    { label: t("to_confirm"), value: n("new") + n("pending"), href: "/seller/orders?status=new" },
    { label: t("to_ship"), value: n("confirmed") + n("ready"), href: "/seller/orders?status=confirmed" },
    { label: t("in_transit"), value: n("shipped"), href: "/seller/orders?status=shipped" },
    { label: t("revenue_month"), value: formatDZD(s?.revenue_month_dzd ?? 0), href: "/seller/stats" },
  ];

  return (
    <>
      <PageHeader title={shop.name} action={<NotificationBell className="-me-2" />} />
      {shop.status === "pending" ? (
        <p className="mx-4 mt-3 rounded-xl border border-gold/50 bg-gold-soft/60 p-3 text-sm" role="status">{t("application_pending")}</p>
      ) : shop.status === "rejected" ? (
        <p className="mx-4 mt-3 rounded-xl border border-danger/30 bg-rose-50 p-3 text-sm text-danger" role="alert">
          {t("application_rejected")}{shop.review_note ? ` « ${shop.review_note} »` : ""} {t("application_rejected_how")}
        </p>
      ) : null}
      {shop.suspended ? (
        <p className="mx-4 mt-3 rounded-xl border border-danger/30 bg-rose-50 p-3 text-sm text-danger" role="alert">
          {t("seller_suspended")}{shop.suspended_reason ? ` (${shop.suspended_reason})` : ""}
        </p>
      ) : null}
      {warnings.length && !shop.suspended ? (
        <div className={`mx-4 mt-3 rounded-xl border p-3 text-sm ${warnings[0].level === "final" ? "border-danger/30 bg-rose-50 text-danger" : "border-gold/50 bg-gold-soft/60"}`} role="alert">
          <p className="font-semibold">{t(warnings[0].level === "final" ? "warn_final_title" : "warn_title")}</p>
          <ul className="mt-1 space-y-1">
            {warnings.slice(0, 3).map((w) => (
              <li key={w.id}>
                {new Date(w.created_at).toLocaleDateString(undefined, { timeZone: "Africa/Algiers" })} · {t(`warn_r_${w.reason}` as DictKey)}{w.details ? ` — ${w.details}` : ""}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs opacity-90">{t("warn_seller_hint")} <Link href="/legal/sellers" className="underline">{t("warn_rules_link")}</Link></p>
        </div>
      ) : null}
      <div className="space-y-4 p-4">
        <div className="rounded-2xl bg-brand p-4 text-white">
          <p className="text-sm opacity-90">{t("your_link")}</p>
          <p className="mt-1 break-all font-semibold" dir="ltr">{link}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="secondary" onClick={async () => {
              await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500);
            }}>{copied ? t("copied") : t("copy")}</Button>
            <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-xl px-3 text-sm font-semibold text-white underline">{t("open_shop")}</a>
          </div>
          <p className="mt-2 text-xs opacity-90">{t("share_hint")}</p>
        </div>
        {failed && <p role="alert">{lang === "ar" ? "تعذّر تحميل بعض البيانات." : "Certaines données sont indisponibles."} <button className="underline" onClick={() => retry((x) => x + 1)}>{lang === "ar" ? "إعادة المحاولة" : "Réessayer"}</button></p>}
        {low != null && low > 0 && (
          <Link href="/seller/products?stock=low" className="block rounded-xl bg-gold-soft p-3 font-semibold text-ink">
            {lang === "ar" ? `منتجات بمخزون 3 أو أقل (${low}) · مراجعة المخزون` : `Stock de 0 à 3 unités (${low}) · Vérifier les produits`}
          </Link>
        )}
        <div className="grid grid-cols-2 gap-3">
          {tiles.map((x) => (
            <Link key={x.label} href={x.href}>
              <Card className="h-full">
                <p className="text-sm text-muted">{x.label}</p>
                <p className="mt-1 text-2xl font-bold">{s ? x.value : failed ? "—" : "…"}</p>
              </Card>
            </Link>
          ))}
        </div>
        <Link href="/seller/earnings" className="flex items-center gap-3 rounded-2xl border border-gold/50 bg-gold-soft/50 p-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gold text-white"><Icon name="cash" className="h-6 w-6" /></span>
          <span className="min-w-0">
            <span className="block font-semibold">{t("earnings")}</span>
            <span className="block text-sm text-muted">{t("earnings_sub")}</span>
          </span>
        </Link>
        <Link href="/seller/assistant" className="flex items-center gap-3 rounded-2xl border border-brand/30 bg-gradient-to-br from-brand-soft to-surface p-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-2xl text-white">✨</span>
          <span className="min-w-0">
            <span className="block font-semibold">{t("ai_assistant")}</span>
            <span className="block text-sm text-muted">{t("ai_assistant_sub")}</span>
          </span>
        </Link>
        {products === 0 ? (
          <Link href="/seller/products?new=1" className="block rounded-2xl border-2 border-dashed border-brand p-4 text-center font-semibold text-brand">
            + {t("add_first_product")}
          </Link>
        ) : null}
        <Link href="/seller/orders" className="block rounded-xl bg-ink px-4 py-3 text-center font-semibold text-white">{t("see_orders")}</Link>
      </div>
    </>
  );
}
