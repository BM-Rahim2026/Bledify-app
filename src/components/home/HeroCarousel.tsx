"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { HERO_SLIDES } from "@/lib/categories";
import { Icon } from "@/components/Icon";
import type { DictKey } from "@/lib/i18n/dict";

/** A slide already in the reader's language (from the team's banners). */
export type HeroSlide = { key: string; image: string; title: string; sub: string; href: string };

// next/image only optimises known hosts; other links are shown as they are.
const optimisable = (src: string) => /^\/|^https:\/\/([a-z0-9-]+\.supabase\.co|cdn\.openart\.ai)\//.test(src);

/** Swipeable hero (scroll-snap) with manual controls. Uses the team's banners, else the default slides. */
export function HeroCarousel({ banners = [] }: { banners?: HeroSlide[] }) {
  const { t, lang } = useI18n();
  const slides: HeroSlide[] = banners.length ? banners
    : HERO_SLIDES.map((s) => ({ key: s.image, image: s.image, title: t(s.title as DictKey), sub: t(s.sub as DictKey), href: s.href }));
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const ar = lang === "ar";

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      if (el.clientWidth) setI(Math.min(slides.length - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
    };
    el.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => { el.removeEventListener("scroll", sync); observer.disconnect(); };
  }, [slides.length]);

  const go = (step: number) => {
    const el = ref.current;
    if (!el) return;
    const target = (i + step + slides.length) % slides.length;
    el.scrollTo({
      left: (ar ? -1 : 1) * target * el.clientWidth,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  return (
    <section aria-label={ar ? "مختارات بليديفاي" : "Sélection Bledify"} className="relative isolate overflow-hidden rounded-3xl bg-brand-dark text-white">
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto">
        {slides.map((s, k) => (
          <div key={s.key} inert={i !== k} className="grid w-full shrink-0 snap-start md:grid-cols-2">
            <div className="relative min-h-48 overflow-hidden sm:min-h-60 md:order-last">
              <Image src={s.image} alt="" fill priority={k === 0} unoptimized={!optimisable(s.image)}
                sizes="(min-width: 1152px) 560px, (min-width: 768px) 50vw, 100vw" className="object-cover" />
            </div>
            <div className="relative flex min-w-0 flex-col items-start justify-center px-5 py-6 md:min-h-[400px] md:p-9 lg:p-12">
              <div aria-hidden className="absolute inset-x-0 top-0 h-2 bg-gold md:inset-y-0 md:start-auto md:end-0 md:h-full md:w-2"
                style={{ backgroundImage: "linear-gradient(45deg, transparent 38%, #f1e6d3 38% 62%, transparent 62%),linear-gradient(-45deg, transparent 38%, #f1e6d3 38% 62%, transparent 62%)", backgroundSize: "12px 12px" }} />
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase text-gold-soft ltr:tracking-[.16em]">
                <span className="size-2 rotate-45 bg-gold" />{ar ? "صُنع في الجزائر" : "Fait en Algérie"}
              </p>
              <h1 className="font-display text-3xl leading-tight rtl:leading-relaxed md:text-4xl lg:text-5xl">{s.title}</h1>
              {s.sub && <p className="mt-3 max-w-md text-sm leading-relaxed text-ivory md:text-base">{s.sub}</p>}
              <Link href={s.href} className="mt-5 inline-flex min-h-11 items-center gap-3 rounded-full bg-ivory px-5 py-2 text-sm font-bold text-brand-dark hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                {t("shop_now")} <Icon name="arrow" className="size-4 rtl:rotate-180" />
              </Link>
            </div>
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="absolute end-3 top-3 flex items-center rounded-full bg-brand-dark/90 shadow-sm md:bottom-5 md:end-5 md:top-auto">
          {[-1, 1].map((step) => (
            <button key={step} type="button" className={`grid size-11 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-2 ${step > 0 ? "order-last" : ""}` }
              aria-label={step < 0 ? (ar ? "السابق" : "Précédent") : (ar ? "التالي" : "Suivant")} onClick={() => go(step)}>
              <Icon name="arrow" className={step < 0 ? "size-4 ltr:rotate-180" : "size-4 rtl:rotate-180"} />
            </button>
          ))}
          <span className="order-none text-xs font-semibold tabular-nums" dir="ltr" aria-live="polite">{i + 1} / {slides.length}</span>
        </div>
      )}
    </section>
  );
}
