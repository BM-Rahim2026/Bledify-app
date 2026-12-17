"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { useCartCount } from "@/lib/cart";
import { Icon } from "@/components/Icon";
import type { DictKey } from "@/lib/i18n/dict";

const ITEMS: { href: string; key: DictKey; icon: string }[] = [
  { href: "/", key: "nav_home", icon: "home" },
  { href: "/categories", key: "nav_categories", icon: "grid" },
  { href: "/explore", key: "explore", icon: "compass" },
  { href: "/cart", key: "nav_cart", icon: "bag" },
  { href: "/account", key: "account", icon: "user" },
];

/** Bottom tab bar (phones): Accueil · Catégories · Explorer · Panier · Compte. */
export function PublicNav() {
  const { t } = useI18n();
  const path = usePathname();
  const count = useCartCount();
  return (
    <>
      <div className="h-[calc(5rem+env(safe-area-inset-bottom))] md:hidden" />
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ivory/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_#12301f0a] backdrop-blur md:hidden">
        <ul className="grid grid-cols-5">
          {ITEMS.map((n) => {
            const active = n.href === "/" ? path === "/" : path === n.href || path.startsWith(`${n.href}/`);
            return (
              <li key={n.key}>
                <Link aria-current={active ? "page" : undefined} href={n.href} className={`relative flex flex-col items-center gap-1 text-center px-0.5 py-2 text-[11px] font-semibold ${active ? "text-brand" : "text-muted"}`}>
                  <span className={`relative grid h-8 w-12 place-items-center rounded-full ${active ? "bg-brand text-white" : ""}`}>
                    <Icon name={n.icon} className="h-6 w-6" fill={active && n.icon === "home" ? "currentColor" : "none"} />
                    {n.icon === "bag" && count ? (
                      <span className="absolute -end-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-dark px-1 text-[10px] font-bold text-white">{count}</span>
                    ) : null}
                  </span>
                  {t(n.key)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
