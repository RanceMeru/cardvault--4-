const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, { expiresAt: number; value: ProductLookupResult[] }>();
const lastRequest = new Map<string, number>();

export type ProductProvider = "video_game" | "pokemon" | "one_piece";
export type ProductLookupResult = {
  id: string; provider: ProductProvider; name: string; game: string;
  category: "video_game" | "single" | "sealed"; setName: string | null;
  setCode: string | null; variant: string | null; imageUrl: string | null;
  sourceUrl: string | null; details: string[];
};

async function getJson(url: string, provider: ProductProvider, headers: Record<string, string> = {}) {
  const previous = lastRequest.get(provider) || 0;
  const delay = Math.max(0, 350 - (Date.now() - previous));
  if (delay) await new Promise(resolve => setTimeout(resolve, delay));
  lastRequest.set(provider, Date.now());
  const response = await fetch(url, { headers: { Accept: "application/json", ...headers } });
  if (!response.ok) throw new Error(`${provider} lookup failed (${response.status})`);
  return response.json() as Promise<any>;
}
function cached(key: string) { const entry = cache.get(key); return entry && entry.expiresAt > Date.now() ? entry.value : null; }
function save(key: string, value: ProductLookupResult[]) { cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value }); return value; }
function clean(value: unknown) { return typeof value === "string" ? value.trim() : ""; }

async function searchVideoGames(query: string) {
  const key = `video_game:${query.toLowerCase()}`; const hit = cached(key); if (hit) return hit;
  const payload = await getJson(`https://store.steampowered.com/api/storesearch/?cc=us&l=en&term=${encodeURIComponent(query)}`, "video_game");
  return save(key, (payload.items || []).slice(0, 12).map((item: any) => ({
    id: `steam:${item.id}`, provider: "video_game" as const, name: clean(item.name), game: "Video Game", category: "video_game" as const,
    setName: null, setCode: null, variant: null, imageUrl: clean(item.tiny_image) || null,
    sourceUrl: `https://store.steampowered.com/app/${item.id}/`, details: [item.price?.final_formatted].filter(Boolean),
  })));
}

async function searchPokemon(query: string) {
  const key = `pokemon:${query.toLowerCase()}`; const hit = cached(key); if (hit) return hit;
  const payload = await getJson(`https://api.tcgdex.net/v2/en/cards?name=${encodeURIComponent(query)}`, "pokemon");
  const results: ProductLookupResult[] = (Array.isArray(payload) ? payload : []).slice(0, 12).map((card: any) => ({
    id: `pokemon:${card.id}`, provider: "pokemon", name: clean(card.name), game: "Pokémon", category: "single",
    setName: null, setCode: clean(card.id?.split("-")[0]) || null,
    variant: clean(card.localId) || null, imageUrl: clean(card.image ? `${card.image}/high.webp` : "") || null,
    sourceUrl: `https://tcgdex.net/database/${card.id}`,
    details: [],
  }));
  return save(key, results);
}

async function searchOnePiece(query: string) {
  const key = `one_piece:${query.toLowerCase()}`; const hit = cached(key); if (hit) return hit;
  const payload = await getJson("https://optcgapi.com/api/allSetCards/", "one_piece");
  const term = query.toLowerCase();
  const cards = Array.isArray(payload) ? payload : payload.cards || payload.data || [];
  const results: ProductLookupResult[] = cards.filter((card: any) => JSON.stringify(card).toLowerCase().includes(term)).slice(0, 12).map((card: any) => {
    const id = clean(card.card_id || card.id || card.card_number || card.code);
    const image = clean(card.image || card.image_url || card.card_image || card.img);
    return {
      id: `one_piece:${id || clean(card.name)}`, provider: "one_piece", name: clean(card.name || card.card_name || card.title), game: "One Piece Card Game", category: "single",
      setName: clean(card.set_name || card.set || card.expansion) || null, setCode: clean(card.set_id || card.set_code) || null,
      variant: clean(card.card_number || card.number || card.code) || null, imageUrl: image || null,
      sourceUrl: id ? `https://optcgapi.com/api/sets/card/${id}/` : "https://optcgapi.com/",
      details: [card.rarity, card.color, card.type].map(clean).filter(Boolean),
    };
  }).filter((card: ProductLookupResult) => card.name);
  return save(key, results);
}

export async function searchProducts(provider: ProductProvider, query: string) {
  const term = query.trim();
  if (term.length < 2) return [];
  if (provider === "video_game") return searchVideoGames(term);
  if (provider === "pokemon") return searchPokemon(term);
  return searchOnePiece(term);
}
