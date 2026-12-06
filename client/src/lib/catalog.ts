export type CatalogItem = {
  id: number;
  slug: string;
  name: string;
  variantName?: string | null;
  sku?: string | null;
  game: string;
  cardSet: string;
  rarity: string;
  condition: "mint" | "near_mint" | "light_played" | "moderately_played" | "heavily_played";
  itemType: "single" | "sealed" | "accessory" | "supplies" | "collectible" | "video_game" | "toy" | "anime_figure";
  quantity: number;
  reorderPoint: number;
  priceCents: number;
  status: "in_stock" | "low_stock" | "sold_out" | "incoming";
  featured: boolean;
  description: string;
  imageUrl?: string | null;
};

export const demoInventory: CatalogItem[] = [
  { id: -1, slug: "charizard-ex-199", name: "Charizard ex", sku: "PKM-151-199", game: "Pokémon", cardSet: "151", rarity: "Special Illustration Rare", condition: "near_mint", itemType: "single", quantity: 1, reorderPoint: 1, priceCents: 12300, status: "low_stock", featured: true, imageUrl: "https://assets.tcgdex.net/en/sv/sv03.5/006/high.webp", description: "A centerpiece pull with deep ember foil and crisp surface detail. Stored sleeved and top-loaded." },
  { id: -2, slug: "one-piece-op05-booster-box", name: "Awakening of the New Era", sku: "OP-05-BB", game: "One Piece", cardSet: "OP-05", rarity: "Sealed Booster Box", condition: "mint", itemType: "sealed", quantity: 6, reorderPoint: 2, priceCents: 18999, status: "in_stock", featured: true, description: "Factory sealed English booster box. Local pickup available while quantities last." },
  { id: -3, slug: "black-lotus-archive", name: "Black Lotus · Archive", sku: "MTG-ALPHA-BL", game: "Magic: The Gathering", cardSet: "Alpha", rarity: "Rare", condition: "moderately_played", itemType: "collectible", quantity: 1, reorderPoint: 1, priceCents: 975000, status: "low_stock", featured: true, description: "A legendary piece with visible play consistent with its condition. Ask the counter for supervised viewing." },
  { id: -4, slug: "lorcana-azurite-sea-trove", name: "Azurite Sea Illumineer’s Trove", sku: "LOR-AZ-TROVE", game: "Disney Lorcana", cardSet: "Azurite Sea", rarity: "Sealed Product", condition: "mint", itemType: "sealed", quantity: 4, reorderPoint: 2, priceCents: 5499, status: "in_stock", featured: false, description: "A sealed trove for collectors and deck builders, including boosters and storage essentials." },
  { id: -5, slug: "dragon-shield-emerald-matte", name: "Matte Emerald 100ct Sleeves", sku: "DS-EM-100", game: "Supplies", cardSet: "Dragon Shield", rarity: "Standard", condition: "mint", itemType: "supplies", quantity: 3, reorderPoint: 4, priceCents: 1399, status: "low_stock", featured: false, description: "Tournament-ready matte sleeves with a durable feel and clean shuffle." },
  { id: -6, slug: "starlight-rare-archive", name: "Starlight Rare Archive", sku: "YGO-STR-ARCH", game: "Yu-Gi-Oh!", cardSet: "Quarter Century", rarity: "Starlight Rare", condition: "near_mint", itemType: "single", quantity: 2, reorderPoint: 1, priceCents: 7850, status: "in_stock", featured: true, description: "Bright, clean foil with sharp corners. Exact card shown at the counter before purchase." },
];

export const money = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
export const conditionLabel = (condition: CatalogItem["condition"]) => condition.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
export const typeLabel = (type: CatalogItem["itemType"]) => ({ single: "Singles", sealed: "Sealed", accessory: "Accessories", supplies: "Supplies", collectible: "Collectibles", video_game: "Video games", toy: "Toys", anime_figure: "Anime figures" }[type]);
export const statusLabel = (status: CatalogItem["status"]) => status === "low_stock" ? "Low stock" : status === "in_stock" ? "In stock" : status === "sold_out" ? "Sold out" : "Incoming";

export const cardAccent = (game: string) => {
  if (game.includes("Pokémon")) return "from-orange-400 via-red-500 to-fuchsia-700";
  if (game.includes("Magic")) return "from-violet-500 via-indigo-600 to-cyan-500";
  if (game.includes("One Piece")) return "from-sky-400 via-blue-600 to-red-500";
  if (game.includes("Lorcana")) return "from-teal-300 via-cyan-500 to-indigo-600";
  if (game.includes("Yu-Gi")) return "from-amber-300 via-rose-500 to-violet-700";
  if (game.toLowerCase().includes("anime")) return "from-pink-400 via-fuchsia-600 to-violet-700";
  if (game.toLowerCase().includes("video")) return "from-blue-400 via-indigo-600 to-violet-700";
  if (game.toLowerCase().includes("toy")) return "from-yellow-300 via-orange-500 to-pink-600";
  return "from-emerald-400 via-teal-500 to-cyan-700";
};
