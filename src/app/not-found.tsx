import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Logo } from "@/components/Logo";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-ivory px-6 text-center">
      <Logo height={32} />
      <p className="font-display text-6xl text-brand">404</p>
      <h1 className="font-display text-2xl">{t("nf_title")}</h1>
      <p className="max-w-sm text-muted">{t("nf_sub")}</p>
      <Link href="/" className="rounded-xl bg-brand px-5 py-3 font-semibold text-white">{t("back_home")}</Link>
    </main>
  );
}
