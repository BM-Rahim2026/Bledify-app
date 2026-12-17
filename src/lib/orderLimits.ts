export const MAX_ORDER_LINES = 30;

export function orderLimitMessage(lang: string) {
  return lang === "ar"
    ? `الحد الأقصى للطلب هو ${MAX_ORDER_LINES} منتجًا مختلفًا. احذف بعض المنتجات للمتابعة.`
    : `Maximum ${MAX_ORDER_LINES} produits différents par commande. Retirez des produits pour continuer.`;
}
