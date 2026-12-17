"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useSeller } from "@/lib/seller";
import { Button, Card, Empty, Field, Input, Modal, Select, Spinner, Textarea } from "@/components/ui";
import { CATEGORIES, SUBCATEGORIES, catKey, subKey, type Category } from "@/lib/categories";
import { OfferRequests } from "@/components/seller/OfferRequests";
import { ProductAI } from "@/components/ai/ProductAI";
import { PostGenerator } from "@/components/ai/PostGenerator";
import { PageHeader } from "@/components/PageHeader";

type Product = { id: string; name: string; description: string; story: string; price_dzd: number; images: string[]; active: boolean; position: number; category: string; subcategory: string | null; tags: string[]; pay_cod: boolean; pay_card: boolean; deposit_pct: number; stock: number | null; blocked?: boolean; block_reason?: string; seller_active?: boolean };
const fetchProducts = async () => {
  const { data, error } = await supabase().from("products").select("*").order("position").order("created_at");
  return error ? null : (data ?? []) as Product[];
};
const blank = { name: "", description: "", story: "", price_dzd: 0, images: [] as string[], active: true, category: "food", subcategory: null as string | null, tags: [] as string[], pay_cod: true, pay_card: true, deposit_pct: 0, stock: null as number | null };

function ProductsInner() {
  const { t, lang, formatDZD } = useI18n();
  const { shop, user } = useSeller();
  const params = useSearchParams();
  const [list, setList] = useState<Product[] | null>(null);
  const [edit, setEdit] = useState<(Partial<Product> & typeof blank) | null>(params.get("new") ? { ...blank } : null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const uploading = !!progress;
  const ar = lang === "ar";
  const [filter, setFilter] = useState(params.get("stock") === "low" ? "low" : "all");
  const [search, setSearch] = useState("");
  const [failed, setFailed] = useState(false);
  const visible = (list ?? []).filter((p) =>
    p.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) &&
    (filter === "all" || (filter === "low" && p.stock != null && p.stock <= 3) ||
      (filter === "photo" && !p.images.length)));
  const [err, setErr] = useState<string | null>(null);
  const [postFor, setPostFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    const rows = await fetchProducts();
    setFailed(rows === null);
    if (rows) setList(rows);
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  async function upload(files: FileList | null) {
    if (!files?.length || !edit || uploading || busy) return;
    const batch = Array.from(files).slice(0, 6);
    const urls: string[] = [];
    const skipped = Array.from(files).slice(6).map((f) => f.name);
    setErr(null);
    for (const [i, file] of batch.entries()) {
      setProgress(`${t("uploading")} ${i + 1}/${batch.length}`);
      try {
        const ext = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]]).get(file.type);
        if (!ext || !file.size) { skipped.push(file.name); continue; }
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const storage = supabase().storage.from("product-images");
        const { error } = await storage.upload(path, file, { contentType: file.type, upsert: false });
        if (error) skipped.push(file.name);
        else urls.push(storage.getPublicUrl(path).data.publicUrl);
      } catch { skipped.push(file.name); }
    }
    setEdit((e) => e && { ...e, images: [...e.images, ...urls] });
    setProgress("");
    if (skipped.length) setErr((ar ? "صور لم تُرفع (حتى 6 في كل مرة، JPG أو PNG أو WebP) — " : "Photos non ajoutées (6 par envoi, JPG, PNG ou WebP) — ") + skipped.join(", "));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || uploading || busy) return;
    setBusy(true); setErr(null);
    const row = { name: edit.name, description: edit.description, story: edit.story, price_dzd: edit.price_dzd, images: edit.images, active: edit.active, category: edit.category, subcategory: edit.subcategory && SUBCATEGORIES[edit.category as Category]?.includes(edit.subcategory) ? edit.subcategory : null, pay_cod: edit.pay_cod || !edit.pay_card, pay_card: edit.pay_card || edit.deposit_pct > 0, deposit_pct: edit.deposit_pct, stock: edit.stock };
    const sb = supabase();
    const { error } = edit.id
      ? await sb.from("products").update(row).eq("id", edit.id)
      : await sb.from("products").insert({ ...row, shop_id: shop.id, position: list?.length ?? 0 });
    setBusy(false);
    if (error) { setErr(error.message === "PHONE_IN_TEXT" ? t("err_phone_in_text") : t("error")); return; }
    setEdit(null);
    void load();
  }

  async function remove(id: string) {
    if (!confirm(t("confirm_delete"))) return;
    setBusy(true);
    const { error } = await supabase().from("products").delete().eq("id", id);
    setBusy(false);
    if (error) { setErr(t("error")); return; }
    setEdit(null);
    void load();
  }

  return (
    <>
      <PageHeader title={t("products")} action={<Button size="sm" onClick={() => setEdit({ ...blank })}>+ {t("add_product")}</Button>} />
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <Input type="search" aria-label={t("search")} placeholder={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select aria-label={t("products")} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">{t("all")}</option>
            <option value="low">{ar ? "المخزون 3 أو أقل" : "Stock de 0 à 3"}</option>
            <option value="photo">{ar ? "بدون صورة" : "Sans photo"}</option>
          </Select>
        </div>
        {failed ? <p role="alert">{t("error")} <button className="underline" onClick={() => void load()}>{ar ? "إعادة المحاولة" : "Réessayer"}</button></p> : list === null ? <div className="py-10 text-center"><Spinner /></div>
          : list.length === 0 ? <Empty>{t("no_products")}</Empty>
          : !visible.length ? <Empty>{t("no_results")}</Empty> : visible.map((p) => (
            <Card key={p.id} className="flex cursor-pointer items-center gap-3" onClick={() => setEdit({ ...p, active: p.seller_active ?? p.active })}>
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-sand">
                {p.images[0] ? <img src={p.images[0]} alt="" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="font-bold text-brand">{formatDZD(p.price_dzd)}</p>
                {p.stock === 0 ? <p className="text-xs font-semibold text-danger">{t("sold_out")}</p> : p.stock != null ? <p className="text-xs text-muted">{t("stock_left", { n: p.stock })}</p> : null}
                {p.blocked ? <p className="text-xs text-danger" dir="auto">{t("adm_blocked_badge")}{p.block_reason ? ` · ${p.block_reason}` : ""}</p> : null}
              </div>
              {p.blocked ? null : !(p.seller_active ?? p.active) ? <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-muted">{t("hidden")}</span> : null}
              <button type="button" aria-label={t("ai_post")} title={t("ai_post")} onClick={(e) => { e.stopPropagation(); setPostFor(p.id); }}
                className="shrink-0 rounded-xl border border-line px-2.5 py-2 text-sm hover:border-brand">📣</button>
            </Card>
          ))}
      </div>

      <Modal open={!!edit} onClose={() => { if (!uploading && !busy) { setEdit(null); setErr(null); } }} title={edit?.id ? t("edit_product") : t("add_product")}>
        {edit ? (
          <form onSubmit={save} className="max-h-[75dvh] space-y-3 overflow-y-auto">
            <ProductAI
              name={edit.name}
              images={edit.images}
              uploading={uploading}
              onUpload={upload}
              onResult={(l) => setEdit((e) => e && { ...e, name: l.name, description: l.description, story: l.story || e.story, category: l.category, subcategory: l.subcategory ?? null, price_dzd: e.price_dzd || Math.round(((l.price_min_dzd + l.price_max_dzd) / 2) / 50) * 50 })}
              onPrice={(price) => setEdit((e) => e && { ...e, price_dzd: price })}
            />
            <Field label={t("product_name")}><Input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("price")}><Input required type="number" min={0} inputMode="numeric" value={edit.price_dzd} onChange={(e) => setEdit({ ...edit, price_dzd: Number(e.target.value) })} /></Field>
              <Field label={t("stock_label")} hint={t("stock_hint")}>
                <Input type="number" min={0} max={9999} inputMode="numeric" placeholder="∞" value={edit.stock ?? ""}
                  onChange={(e) => setEdit({ ...edit, stock: e.target.value === "" ? null : Math.max(0, Math.floor(Number(e.target.value))) })} />
              </Field>
            </div>
            <Field label={t("category")}>
              <Select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value, subcategory: null })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{t(catKey(c))}</option>)}
              </Select>
            </Field>
            <Field label={t("subcategory")}>
              <Select value={edit.subcategory ?? ""} onChange={(e) => setEdit({ ...edit, subcategory: e.target.value || null })}>
                <option value="">{t("subcategory_choose")}</option>
                {(SUBCATEGORIES[edit.category as Category] ?? []).map((s) => <option key={s} value={s}>{t(subKey(s))}</option>)}
              </Select>
            </Field>
            <Field label={t("shop_description")}><Textarea rows={2} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <Field label={t("story_label")} hint={t("story_hint")}>
              <Textarea rows={3} value={edit.story} onChange={(e) => setEdit({ ...edit, story: e.target.value })} />
            </Field>
            <OfferRequests productId={edit.id} shopId={shop?.id} />
            <fieldset className="space-y-2 rounded-xl border border-line p-3">
              <legend className="px-1 text-sm font-semibold">{t("seller_pay_options")}</legend>
              {(["pay_cod", "pay_card"] as const).map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="h-5 w-5 accent-brand" checked={edit[k]}
                    disabled={edit[k] && !edit[k === "pay_cod" ? "pay_card" : "pay_cod"]}
                    onChange={(e) => setEdit({ ...edit, [k]: e.target.checked, ...(k === "pay_card" && !e.target.checked ? { deposit_pct: 0 } : {}) })} />
                  {t(k === "pay_cod" ? "seller_pay_cod" : "seller_pay_card")}
                </label>
              ))}
              <div>
                <p className="text-sm font-semibold">{t("seller_deposit")}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {[0, 30, 50, 100].map((pct) => (
                    <button key={pct} type="button" aria-pressed={edit.deposit_pct === pct}
                      onClick={() => setEdit({ ...edit, deposit_pct: pct, ...(pct > 0 ? { pay_card: true } : {}) })}
                      className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${edit.deposit_pct === pct ? "border-brand bg-brand text-white" : "border-line bg-surface"}`}>
                      {pct ? `${pct} %` : t("seller_deposit_none")}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted">{t("seller_deposit_hint")}</p>
              </div>
            </fieldset>
            <div>
              <p className="mb-1 text-sm font-semibold">{t("photos")}</p>
              <div className="flex flex-wrap gap-2">
                {edit.images.map((src) => (
                  <div key={src} className="relative h-20 w-20 overflow-hidden rounded-xl bg-sand">
                    <img src={src} alt="" className="h-full w-full object-cover" />
                    <button type="button" aria-label={t("delete")} className="absolute end-1 top-1 rounded-full bg-black/60 px-1.5 text-xs text-white"
                      onClick={() => setEdit({ ...edit, images: edit.images.filter((x) => x !== src) })}>✕</button>
                  </div>
                ))}
                <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-line text-center text-xs text-muted">
                  {uploading ? <span role="status">{progress}</span> : `+ ${t("add_photo")}`}
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={uploading || busy} onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
                </label>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-brand" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              {t("active")}
            </label>
            {err ? <p role="alert" className="break-words text-sm text-danger">{err}</p> : null}
            <div className="flex gap-2 pt-2">
              {edit.id ? <Button type="button" variant="danger" disabled={uploading || busy} onClick={() => remove(edit.id!)}>{t("delete")}</Button> : null}
              {edit.id ? <Button type="button" variant="secondary" onClick={() => setPostFor(edit.id!)}>📣<span className="sr-only">{t("ai_post")}</span></Button> : null}
              <Button type="submit" className="flex-1" disabled={busy || uploading}>{t("save")}</Button>
            </div>
          </form>
        ) : null}
      </Modal>
      {postFor ? <PostGenerator productId={postFor} open onClose={() => setPostFor(null)} /> : null}
    </>
  );
}

export default function ProductsPage() {
  return <Suspense><ProductsInner /></Suspense>;
}
