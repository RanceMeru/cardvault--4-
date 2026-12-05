const SCRYFALL_API = "https://api.scryfall.com";
const USER_AGENT = "IntoTheRetroverse/1.0 (staff card intake)";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_REQUEST_GAP_MS = 500;

type ScryfallApiCard = {
  id: string;
  name: string;
  set: string;
  set_name: string;
  collector_number: string;
  rarity: string;
  lang?: string;
  scryfall_uri: string;
  image_uris?: { small?: string; normal?: string; large?: string };
  card_faces?: Array<{ image_uris?: { small?: string; normal?: string; large?: string } }>;
  colors?: string[];
  type_line?: string;
  mana_cost?: string;
  oracle_text?: string;
  artist?: string;
  prices?: { usd?: string | null; usd_foil?: string | null };
};

type ScryfallSearchResponse = { data?: ScryfallApiCard[]; has_more?: boolean };
export type ScryfallCardResult = {
  id: string;
  name: string;
  game: "Magic: The Gathering";
  setCode: string;
  setName: string;
  collectorNumber: string;
  rarity: string;
  language: string;
  imageUrl: string | null;
  imageUrlSmall: string | null;
  scryfallUri: string;
  priceUsd: string | null;
  priceUsdFoil: string | null;
  colors: string[];
  typeLine: string;
  manaCost: string;
  oracleText: string;
  artist: string;
};

const cache = new Map<string, { expiresAt: number; results: ScryfallCardResult[] }>();
const cardCache = new Map<string, { expiresAt: number; result: ScryfallCardResult | null }>();
let nextAllowedRequestAt = 0;
let requestQueue = Promise.resolve();

function imageFor(card: ScryfallApiCard, size: "small" | "normal") {
  return card.image_uris?.[size] || card.card_faces?.[0]?.image_uris?.[size] || null;
}

function normalizeCard(card: ScryfallApiCard): ScryfallCardResult {
  return {
    id: card.id,
    name: card.name,
    game: "Magic: The Gathering",
    setCode: card.set,
    setName: card.set_name,
    collectorNumber: card.collector_number,
    rarity: card.rarity,
    language: card.lang || "en",
    imageUrl: imageFor(card, "normal"),
    imageUrlSmall: imageFor(card, "small"),
    scryfallUri: card.scryfall_uri,
    priceUsd: card.prices?.usd ?? null,
    priceUsdFoil: card.prices?.usd_foil ?? null,
    colors: card.colors || [],
    typeLine: card.type_line || "",
    manaCost: card.mana_cost || "",
    oracleText: card.oracle_text || "",
    artist: card.artist || "",
  };
}

async function waitForRateLimit() {
  const now = Date.now();
  const delay = Math.max(0, nextAllowedRequestAt - now);
  nextAllowedRequestAt = Math.max(now, nextAllowedRequestAt) + MIN_REQUEST_GAP_MS;
  if (delay) await new Promise(resolve => setTimeout(resolve, delay));
}

async function fetchScryfall(url: string) {
  requestQueue = requestQueue.then(waitForRateLimit, waitForRateLimit);
  await requestQueue;
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (response.status === 429) throw new Error("Scryfall is rate limiting requests. Please wait a moment and try again.");
  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error(`Scryfall lookup failed (${response.status})`);
  }
  return response.json() as Promise<ScryfallSearchResponse>;
}

export async function searchScryfallCards(query: string, limit = 12): Promise<ScryfallCardResult[]> {
  const normalized = query.trim().replace(/\s+/g, " ");
  if (normalized.length < 2) return [];
  const cacheKey = `${normalized.toLowerCase()}|${limit}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.results;
  const url = `${SCRYFALL_API}/cards/search?${new URLSearchParams({ q: normalized, unique: "prints", order: "name" })}`;
  const payload = await fetchScryfall(url);
  const results = (payload?.data || []).slice(0, Math.min(limit, 20)).map(normalizeCard);
  cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, results });
  return results;
}

export async function getScryfallCardById(id: string): Promise<ScryfallCardResult | null> {
  const normalized = id.trim();
  if (!normalized) return null;
  const cached = cardCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  await waitForRateLimit();
  const response = await fetch(`${SCRYFALL_API}/cards/${encodeURIComponent(normalized)}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (response.status === 404) { cardCache.set(normalized, { expiresAt: Date.now() + CACHE_TTL_MS, result: null }); return null; }
  if (!response.ok) throw new Error(`Scryfall lookup failed (${response.status})`);
  const result = normalizeCard(await response.json() as ScryfallApiCard);
  cardCache.set(normalized, { expiresAt: Date.now() + CACHE_TTL_MS, result });
  return result;
}
