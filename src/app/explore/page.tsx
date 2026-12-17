import { exploreUrl, type ExploreFilters } from "@/lib/exploreUrl";
import Link from "next/link";
import type { Metadata } from "next";
import { serverSupabase } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { getT } from "@/lib/i18n/server";
import { CATEGORIES, SUBCATEGORIES, catKey, subKey, type Category, type ProductCardData } from "@/lib/categories";
import { getOffers } from "@/lib/server/offers";
import { offerTitle } from "@/lib/offers";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicNav } from "@/components/PublicNav";
import { ProductGrid } from "@/components/ProductCard";
import { SearchBox } from "@/components/SearchBox";
import { SubcategorySelect } from "@/components/explore/SubcategorySelect";
import { SellerResults, type SellerResult } from "@/components/explore/SellerResults";
import { getLocation } from "@/lib/server/location";
import { WILAYAS, wilayaLabel, wilayaValue } from "@/lib/wilayas";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Explorer" };
const PAGE = 24;

export default async function Explore({ searchParams }: PageProps<"/explore">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const category = CATEGORIES.includes(one(sp.category) as never) ? one(sp.category) : "";
  const q = one(sp.q).trim().slice(0, 60);
  const subs = category ? SUBCATEGORIES[category as Category] : [];
  const sub = subs.includes(one(sp.sub)) ? one(sp.sub) : "";
  // with a subcategory, results are grouped by shop unless "all products" is chosen
  const view = sub && one(sp.view) !== "products" ? "shops" : "products";
  const [offers, { t, lang }, loc, db] = await Promise.all([
    getOffers(), getT(), getLocation(), isConfigured ? serverSupabase() : null,
  ]);
  const offer = offers.find((o) => o.slug === one(sp.collection));
  const collection = offer ? offer.slug : "";
  const requested = Number(one(sp.n));
  const page = view === "products" && Number.isSafeInteger(requested) && requested > 0 && requested * PAGE <= 2147483647 ? requested : 1;
  const offset = (page - 1) * PAGE;
  const filters: ExploreFilters = { category, sub, collection, view };
  const near = loc?.code ?? null;
  const nearW = near ? WILAYAS.find((x) => x.code === near) : undefined;

  const shared = { p_q: q || null, p_near: near, p_tag: collection || null };
  const results = !db ? null : view === "shops"
    ? db.rpc("public_sellers", { ...shared, p_category: category, p_sub: sub })
    : db.rpc("public_products", { ...shared, p_category: category || null, p_sub: sub || null, p_limit: PAGE + 1, p_offset: offset });
  const [result, totals] = await Promise.all([
    results,
    db && category ? db.rpc("subcategory_counts", { p_category: category }) : null,
  ]);
  const failed = !result || !!result.error;
  const sellers: SellerResult[] = view === "shops" ? result?.data ?? [] : [];
  const items: ProductCardData[] = view === "products" ? result?.data ?? [] : [];
  const counts: Record<string, number> = totals?.data ?? {};
  // subcategories with products first, then the others (still clickable)
  const subOrder = [...subs].sort((a, b) => Number(!counts[a]) - Number(!counts[b]));
  const more = items.length > PAGE;
  const href = (c: string, col = collection, s = "", v: ExploreFilters["view"] = undefined) =>
    exploreUrl({ category: c, collection: col, sub: s, view: v }, q);
  const ar = lang === "ar";
  const pageLink = "inline-flex min-h-11 items-center rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-brand";

  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-5">
        <h1 className="mb-4 font-display text-3xl">{offer ? offerTitle(offer, lang) : sub ? t(subKey(sub)) : category ? t(catKey(category)) : q ? t("results_for", { q }) : t("explore")}</h1>
        {sub ? <Link href={href(category)} className="-mt-3 mb-3 inline-block text-sm font-semibold text-brand">{t(catKey(category))}</Link> : null}
        <SearchBox key={exploreUrl(filters, q)} initial={q} {...filters} />
        {q || category || collection ? (
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm font-semibold text-brand">
            {q ? <Link href={exploreUrl(filters)} className="rounded-full bg-brand-soft px-3 py-2">{ar ? "مسح البحث" : "Effacer la recherche"} ×</Link> : null}
            <Link href="/explore" className="py-2 underline">{ar ? "إعادة ضبط الكل" : "Tout réinitialiser"}</Link>
          </div>
        ) : null}
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {["", ...(category ? [category] : []), ...CATEGORIES.filter((c) => c !== category)].map((c) => (
            <Link key={c || "all"} href={href(c)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ${c === category ? "bg-ink text-white" : "border border-line bg-surface"}`}>
              {c ? t(catKey(c)) : t("all")}
            </Link>
          ))}
        </div>
        {nearW ? (
          <p className="mt-3 inline-flex items-center gap-1 text-xs text-muted">
            <Icon name="map" className="h-3.5 w-3.5 text-accent" />
            {t("nearest_first", { place: wilayaLabel(wilayaValue(nearW), lang).replace(/^\d+ - /, "") })}
          </p>
        ) : null}
        {subs.length ? (
          <SubcategorySelect value={sub}
            options={subOrder.map((k) => ({ key: k, label: t(subKey(k)), count: counts[k] ?? 0 }))}
            hrefFor={Object.fromEntries([["", href(category)], ...subs.map((k) => [k, href(category, collection, k, sub ? view : undefined)])])} />
        ) : null}
        {sub ? (
          <div className="mt-3 inline-flex rounded-full border border-line bg-surface p-0.5 text-sm font-semibold">
            <Link href={href(category, collection, sub)} className={`rounded-full px-3 py-1 ${view === "shops" ? "bg-brand text-white" : "text-muted"}`}>{t("view_by_shop")}</Link>
            <Link href={href(category, collection, sub, "products")} className={`rounded-full px-3 py-1 ${view === "products" ? "bg-brand text-white" : "text-muted"}`}>{t("view_all_products")}</Link>
          </div>
        ) : null}
        <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
          {offers.map((o) => o.slug).map((c) => (
            <Link key={c} href={href(category, c === collection ? "" : c, sub, view)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${c === collection ? "border-gold bg-gold text-white" : "border-gold/50 bg-gold-soft/50 text-ink"}`}>
              {offerTitle(offers.find((o) => o.slug === c)!, lang)}
            </Link>
          ))}
        </div>
        <div id="results" className="mt-6 scroll-mt-24" tabIndex={-1}>
          {failed ? (
            <div role="alert" className="space-y-3 py-12 text-center">
              <p>{ar ? "تعذّر تحميل النتائج." : "Impossible de charger les résultats."}</p>
              <a href={exploreUrl(filters, q, page)} className={pageLink}>{ar ? "إعادة المحاولة" : "Réessayer"}</a>
            </div>
          ) : view === "shops" && sellers.length ? <SellerResults sellers={sellers} /> : items.length ? (
            <>
              <p className="mb-3 text-sm text-muted" role="status">
                {ar ? "المنتجات" : "Produits"} <bdi dir="ltr">{offset + 1}–{offset + Math.min(items.length, PAGE)}</bdi>
              </p>
              <ProductGrid items={items.slice(0, PAGE)} priorityCount={4} />
            </>
          ) : (
            <div className="space-y-3 py-12 text-center">
              <p className="text-muted">{t("no_results")}</p>
              {page > 1 ? <Link className={pageLink} href={exploreUrl(filters, q)}>{ar ? "الصفحة الأولى" : "Première page"}</Link>
                : <Link className={pageLink} href={q || category || collection ? "/explore" : "/categories"}>{ar ? "تصفح كل الفئات" : "Explorer toutes les catégories"}</Link>}
            </div>
          )}
        </div>
        {!failed && (page > 1 || more) ? (
          <nav aria-label={ar ? "صفحات المنتجات" : "Pages de produits"} className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {page > 1 ? <Link className={pageLink} rel="prev" href={exploreUrl(filters, q, page - 1) + "#results"}>{ar ? "السابق" : "Précédent"}</Link> : null}
            <span aria-current="page" className="text-sm">{ar ? "صفحة" : "Page"} {page}</span>
            {more ? <Link className={pageLink} rel="next" href={exploreUrl(filters, q, page + 1) + "#results"}>{ar ? "التالي" : "Suivant"}</Link> : null}
          </nav>
        ) : null}
      </main>
      <PublicNav />
    </div>
  );
}
