export type ExploreFilters = {
  category?: string;
  sub?: string;
  collection?: string;
  view?: "shops" | "products";
};

export function exploreUrl({ category, sub, collection, view }: ExploreFilters, query = "", page = 1) {
  const p = new URLSearchParams();
  if (category) p.set("category", category);
  if (category && sub) {
    p.set("sub", sub);
    if (view === "products") p.set("view", view);
  }
  if (collection) p.set("collection", collection);
  const q = query.trim().slice(0, 60);
  if (q) p.set("q", q);
  if (page > 1) p.set("n", String(page));
  return `/explore${p.size ? `?${p}` : ""}`;
}
