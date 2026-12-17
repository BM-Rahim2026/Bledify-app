import { PublicHeader } from "@/components/PublicHeader";
import { PublicNav } from "@/components/PublicNav";
import { Spinner } from "@/components/ui";

export default function Loading() {
  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main aria-busy="true" className="mx-auto max-w-6xl px-4 py-5">
        <div role="status" className="flex justify-center py-8"><Spinner /></div>
        <div aria-hidden className="grid grid-cols-2 gap-4 motion-safe:animate-pulse sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="space-y-3">
              <div className="aspect-square rounded-2xl bg-sand" />
              <div className="h-4 w-4/5 rounded bg-sand" />
              <div className="h-4 w-1/2 rounded bg-sand" />
            </div>
          ))}
        </div>
      </main>
      <PublicNav />
    </div>
  );
}
