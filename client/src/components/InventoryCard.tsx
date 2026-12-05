import { Link } from "wouter";
import { ArrowUpRight, Box, Layers3 } from "lucide-react";
import { CatalogItem, conditionLabel, money } from "@/lib/catalog";
import PreviewPlaceholder from "@/components/PreviewPlaceholder";

export default function InventoryCard({ item, compact = false }: { item: CatalogItem; compact?: boolean }) {
  const soldOut = item.status === "sold_out";
  return (
    <Link href={`/catalog/${item.slug}`} className="group block">
      <article className="holo-card relative overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#17122b]/80 p-3 transition duration-300 hover:-translate-y-1 hover:border-[#39e6c5]/45">
        <div className={`relative ${compact ? "h-28" : "h-44"} overflow-hidden rounded-2xl bg-black/20`}>
          {item.imageUrl ? <img src={item.imageUrl} alt={item.name} className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105" /> : <PreviewPlaceholder item={item} />}
        </div>
        <div className="px-1 pb-1 pt-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="line-clamp-1 font-display text-base font-bold text-white">{item.name}</h3>
              <p className="mt-1 text-xs text-white/55">{item.game} · {item.cardSet || "Collection"}</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-white/55"><Layers3 className="h-3 w-3" /> {conditionLabel(item.condition)} · {item.rarity || "Collection"}</p>
            </div>
            <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-[#39e6c5] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-3">
            <p className="font-display text-xl font-bold tracking-tight text-white">{money(item.priceCents)}</p>
            <p className="flex items-center gap-1 text-xs font-medium text-white/55"><Box className="h-3.5 w-3.5" /> {soldOut ? "Sold out" : `${item.quantity} available`}</p>
          </div>
        </div>
      </article>
    </Link>
  );
}
