import "dotenv/config";
import { createInventoryItem, getCatalog } from "../server/db";

const actor = "staff:JohnG";
const sampleItems = [
  { name: "Pikachu — 151", game: "Pokémon", cardSet: "Scarlet & Violet 151", rarity: "Rare", condition: "near_mint" as const, itemType: "single" as const, quantity: 3, reorderPoint: 1, priceCents: 1899, featured: true, imageUrl: "https://assets.tcgdex.net/en/sv/sv03.5/006/high.webp", description: "Sample demo inventory item. Replace with the actual card and condition before publishing." },
  { name: "One Piece OP-05 Booster Box", game: "One Piece TCG", cardSet: "Awakening of the New Era", rarity: "Sealed product", condition: "mint" as const, itemType: "sealed" as const, quantity: 2, reorderPoint: 1, priceCents: 10999, featured: true, description: "Sample demo inventory item for local testing." },
  { name: "Chrono Trigger", game: "SNES", cardSet: "Authentic cartridge", rarity: "Complete-in-box", condition: "near_mint" as const, itemType: "video_game" as const, quantity: 1, reorderPoint: 1, priceCents: 24999, featured: true, description: "Sample demo inventory item for local testing." },
  { name: "Gundam RX-78 Figure", game: "Mobile Suit Gundam", cardSet: "Entry Grade", rarity: "Figure", condition: "mint" as const, itemType: "anime_figure" as const, quantity: 4, reorderPoint: 1, priceCents: 3499, featured: false, description: "Sample demo inventory item for local testing." },
];

const existing = await getCatalog();
if (existing.length > 0) {
  console.log(`Skipped demo seed: ${existing.length} inventory item(s) already exist.`);
  process.exit(0);
}
for (const item of sampleItems) {
  await createInventoryItem(item, actor, "local-demo-seed");
  console.log(`Added ${item.name}`);
}
console.log("Local demo inventory seeded successfully.");
