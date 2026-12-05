import { ImageOff } from "lucide-react";
import { CatalogItem, cardAccent } from "@/lib/catalog";

export default function PreviewPlaceholder({ item, detail = false }: { item: CatalogItem; detail?: boolean }) {
  const initials = item.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word[0])
    .join("")
    .toUpperCase();

  return (
    <div className={`absolute inset-0 overflow-hidden bg-gradient-to-br ${cardAccent(item.game)}`} aria-label="Preview image not available">
      <div className="absolute -right-16 -top-16 h-52 w-52 rounded-full border border-white/20 bg-white/10" />
      <div className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full border border-white/15 bg-black/10" />
      <div className="absolute inset-0 bg-[linear-gradient(135deg,transparent_25%,rgba(255,255,255,.18)_45%,transparent_58%)]" />
      <div className={`relative flex h-full flex-col items-center justify-center px-6 text-center ${detail ? "gap-5" : "gap-3"}`}>
        <div className={`grid place-items-center rounded-[1.2rem] border border-white/35 bg-black/20 font-display font-black text-white shadow-2xl backdrop-blur-sm ${detail ? "h-32 w-24 text-4xl" : "h-20 w-16 text-2xl"}`}>
          {initials || "ITR"}
        </div>
        <div className="max-w-[16rem] rounded-xl border border-white/20 bg-[#0d0a19]/35 px-3 py-2 backdrop-blur-sm">
          <p className="flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-[.15em] text-white/75"><ImageOff className="h-3 w-3" /> Image not supplied</p>
          <p className="mt-1 text-xs leading-4 text-white/60">{detail ? "Ask the counter for the exact item photo." : "Exact preview available after a lookup or upload."}</p>
        </div>
      </div>
    </div>
  );
}
