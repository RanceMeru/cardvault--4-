import { Link } from "wouter";
import { ArrowUpRight, Box, Layers3 } from "lucide-react";
import { cardAccent, CatalogItem, conditionLabel, money, statusLabel, typeLabel } from "@/lib/catalog";

export default function InventoryCard({ item, compact = false }: { item: CatalogItem; compact?: boolean }) {
  const soldOut = item.status === "sold_out";
  return (
    <Link href={`/catalog/${item.slug}`} className="group block">
      <article className="holo-card relative overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#17122b]/80 p-3 transition duration-300 hover:-translate-y-1 hover:border-[#39e6c5]/45">
        <div className={`relative flex ${compact ? "h-28" : "h-44"} overflow-hidden rounded-2xl bg-gradient-to-br ${cardAccent(item.game)} p-3`}>
          {item.imageUrl && <img src={item.imageUrl} alt={item.name} className="absolute inset-0 h-full w-full object-cover opacity-90 transition duration-300 group-hover:scale-105" />}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_0%,rgba(255,255,255,.72),transparent_24%),linear-gradient(120deg,transparent_25%,rgba(255,255,255,.18)_40%,transparent_55%)] opacity-80" />
          <div className="relative flex w-full flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <span className="rounded-full border border-white/25 bg-black/20 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/95 backdrop-blur">{typeLabel(item.itemType)}</span>
              <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${soldOut ? "bg-black/40 text-white/70" : "bg-white/90 text-[#17122b]"}`}>{statusLabel(item.status)}</span>
            </div>
            <div className="rounded-xl border border-white/20 bg-[#0d0a19]/25 p-2 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">{item.game}</p>
              <p className="mt-0.5 line-clamp-1 font-display text-sm font-bold text-white">{item.cardSet || "Vault Edition"}</p>
            </div>
          </div>
          <div className="absolute -right-6 -bottom-9 h-28 w-28 rounded-full border border-white/20 bg-white/15 blur-[1px]" />
        </div>
        <div className="px-1 pb-1 pt-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="line-clamp-1 font-display text-base font-bold text-white">{item.name}</h3>
              <p className="mt-1 flex items-center gap-1 text-xs text-white/55"><Layers3 className="h-3 w-3" /> {conditionLabel(item.condition)} · {item.rarity || "Collection"}</p>
            </div>
            <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-[#39e6c5] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-3">
            <p className="font-display text-xl font-bold tracking-tight text-white">{money(item.priceCents)}</p>
            <p className="flex items-center gap-1 text-xs font-medium text-white/55"><Box className="h-3.5 w-3.5" /> {item.quantity} on hand</p>
          </div>
        </div>
      </article>
    </Link>
  );
}
