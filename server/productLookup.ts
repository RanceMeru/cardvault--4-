const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, { expiresAt: number; value: ProductLookupResult[] }>();
const lastRequest = new Map<string, number>();

export type ProductProvider = "video_game" | "pokemon" | "one_piece" | "tcgplayer";
export type MarketPrices = Partial<Record<"mint" | "near_mint" | "light_played" | "moderately_played" | "heavily_played", number>>;
export type ProductLookupResult = {
  id: string; provider: ProductProvider; name: string; game: string;
  category: "video_game" | "single" | "sealed"; setName: string | null;
  setCode: string | null; variant: string | null; imageUrl: string | null;
  sourceUrl: string | null; details: string[]; marketPrices?: MarketPrices; marketSource?: string;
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
  return save(key, (payload.items || []).slice(0, 12).map((item: any) => ({ id: `steam:${item.id}`, provider: "video_game" as const, name: clean(item.name), game: "Video Game", category: "video_game" as const, setName: null, setCode: null, variant: null, imageUrl: clean(item.tiny_image) || null, sourceUrl: `https://store.steampowered.com/app/${item.id}/`, details: [item.price?.final_formatted].filter(Boolean) })));
}

async function searchPokemon(query: string) {
  const key = `pokemon:${query.toLowerCase()}`; const hit = cached(key); if (hit) return hit;
  const payload = await getJson(`https://api.tcgdex.net/v2/en/cards?name=${encodeURIComponent(query)}`, "pokemon");
  return save(key, (Array.isArray(payload) ? payload : []).slice(0, 12).map((card: any) => ({ id: `pokemon:${card.id}`, provider: "pokemon" as const, name: clean(card.name), game: "Pokémon", category: "single" as const, setName: null, setCode: clean(card.id?.split("-")[0]) || null, variant: clean(card.localId) || null, imageUrl: clean(card.image ? `${card.image}/high.webp` : "") || null, sourceUrl: `https://tcgdex.net/database/${card.id}`, details: [] })));
}

async function searchOnePiece(query: string) {
  const key = `one_piece:${query.toLowerCase()}`; const hit = cached(key); if (hit) return hit;
  const payload = await getJson("https://optcgapi.com/api/allSetCards/", "one_piece"); const term = query.toLowerCase();
  const cards = Array.isArray(payload) ? payload : payload.cards || payload.data || [];
  return save(key, cards.filter((card: any) => JSON.stringify(card).toLowerCase().includes(term)).slice(0, 12).map((card: any) => { const id = clean(card.card_id || card.id || card.card_number || card.code); const image = clean(card.image || card.image_url || card.card_image || card.img); return { id: `one_piece:${id || clean(card.name)}`, provider: "one_piece" as const, name: clean(card.name || card.card_name || card.title), game: "One Piece Card Game", category: "single" as const, setName: clean(card.set_name || card.set || card.expansion) || null, setCode: clean(card.set_id || card.set_code) || null, variant: clean(card.card_number || card.number || card.code) || null, imageUrl: image || null, sourceUrl: id ? `https://optcgapi.com/api/sets/card/${id}/` : "https://optcgapi.com/", details: [card.rarity, card.color, card.type].map(clean).filter(Boolean) }; }).filter((card: ProductLookupResult) => card.name));
}

let tcgToken: { value: string; expiresAt: number } | null = null;
async function tcgplayerRequest(path: string) {
  const publicKey = process.env.TCGPLAYER_PUBLIC_KEY; const privateKey = process.env.TCGPLAYER_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new Error("TCGplayer lookup is not configured. Add TCGPLAYER_PUBLIC_KEY and TCGPLAYER_PRIVATE_KEY to the server environment.");
  if (!tcgToken || tcgToken.expiresAt < Date.now() + 60_000) {
    const tokenResponse = await fetch("https://api.tcgplayer.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams({ grant_type: "client_credentials", client_id: publicKey, client_secret: privateKey }) });
    if (!tokenResponse.ok) throw new Error(`TCGplayer authentication failed (${tokenResponse.status})`);
    const token = await tokenResponse.json() as { access_token?: string; expires_in?: number };
    if (!token.access_token) throw new Error("TCGplayer authentication returned no access token");
    tcgToken = { value: token.access_token, expiresAt: Date.now() + (token.expires_in || 1_200) * 1000 };
  }
  const response = await fetch(`https://api.tcgplayer.com${path}`, { headers: { Accept: "application/json", Authorization: `bearer ${tcgToken.value}` } });
  if (!response.ok) throw new Error(`TCGplayer lookup failed (${response.status})`);
  return response.json() as Promise<any>;
}

async function searchTcgplayer(query: string) {
  const key = `tcgplayer:${query.toLowerCase()}`; const hit = cached(key); if (hit) return hit;
  const payload = await tcgplayerRequest(`/catalog/products?productName=${encodeURIComponent(query)}&limit=20&offset=0`);
  const products = (payload.results || payload.Results || []).slice(0, 20);
  const ids = products.map((product: any) => Number(product.productId || product.ProductId)).filter(Number.isFinite);
  const pricesPayload = ids.length ? await tcgplayerRequest(`/pricing/product/${ids.join(",")}`) : { results: [] };
  const prices = new Map((pricesPayload.results || pricesPayload.Results || []).map((price: any) => [Number(price.productId || price.ProductId), Number(price.marketPrice ?? price.MarketPrice)]));
  return save(key, products.map((product: any) => {
    const id = Number(product.productId || product.ProductId); const name = clean(product.name || product.Name); const market = prices.get(id) as number | undefined;
    const category = /booster|box|deck|bundle|elite trainer|collection|tin|pack|display|sealed/i.test(name) ? "sealed" as const : "single" as const;
    const game = clean(product.categoryName || product.CategoryName || product.groupName || product.GroupName) || "Trading Cards";
    return { id: `tcgplayer:${id}`, provider: "tcgplayer" as const, name, game, category, setName: clean(product.groupName || product.GroupName) || null, setCode: null, variant: clean(product.cleanName || product.CleanName) || null, imageUrl: clean(product.imageUrl || product.ImageUrl) || null, sourceUrl: id ? `https://www.tcgplayer.com/product/${id}` : "https://www.tcgplayer.com/", details: [market ? `TCGplayer market $${market.toFixed(2)} (baseline)` : "No current market price"], marketPrices: market ? { near_mint: market, mint: market } : {}, marketSource: "TCGplayer product market price" };
  }).filter((product: ProductLookupResult) => product.name));
}

export async function searchProducts(provider: ProductProvider, query: string) {
  const term = query.trim(); if (term.length < 2) return [];
  if (provider === "video_game") return searchVideoGames(term);
  if (provider === "pokemon") return searchPokemon(term);
  if (provider === "tcgplayer") return searchTcgplayer(term);
  return searchOnePiece(term);
}
