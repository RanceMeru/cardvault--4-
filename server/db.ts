import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { and, desc, eq, gte, inArray, isNull, lte, like, ne, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { nanoid } from "nanoid";
import {
  integrationAccessEvents,
  integrationClients,
  cardPrintings,
  scanLogs,
  scanModes,
  scanStatuses,
  inventoryEvents,
  inventoryItems,
  inventoryProducts,
  InsertUser,
  itemConditions,
  itemTypes,
  stockStatuses,
  tradeLines,
  trades,
  staffAccounts,
  staffSessions,
  users,
  referenceCategories,
  referenceInventory,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import { getScryfallCardById } from "./scryfall";

let _db: ReturnType<typeof drizzle> | null = null;
type DbExecutor = any;
type EventAction = "addition" | "removal" | "price_change" | "trade_in" | "trade_out" | "sync";
type StockStatus = (typeof stockStatuses)[number];
type ItemCondition = (typeof itemConditions)[number];
type ItemType = (typeof itemTypes)[number];

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try { _db = drizzle(process.env.DATABASE_URL); }
    catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; }
  }
  return _db;
}

function requireDb(db: Awaited<ReturnType<typeof getDb>>) {
  if (!db) throw new Error("Inventory database is not available");
  return db;
}
function statusFor(quantity: number, reorderPoint: number): StockStatus {
  if (quantity <= 0) return "sold_out";
  if (quantity <= reorderPoint) return "low_stock";
  return "in_stock";
}
function safeSlug(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 150);
}
function catalogRow(item: typeof inventoryItems.$inferSelect, resolvedImageUrl?: string | null) {
  return { ...item, variantName: item.variantName ?? "", cardSet: item.cardSet ?? "", rarity: item.rarity ?? "", description: item.description ?? "", imageUrl: item.imageUrl ?? resolvedImageUrl ?? null };
}
async function catalogRowsWithPrintingImages(items: Array<typeof inventoryItems.$inferSelect>) {
  const keys = Array.from(new Set(items.filter(item => !item.imageUrl && item.printingKey).map(item => item.printingKey as string)));
  if (!keys.length) return items.map(item => catalogRow(item));
  const db = requireDb(await getDb());
  const printings = await db.select({ catalogKey: cardPrintings.catalogKey, imageUrl: cardPrintings.imageUrl }).from(cardPrintings).where(inArray(cardPrintings.catalogKey, keys));
  const images = new Map(printings.map(printing => [printing.catalogKey, printing.imageUrl]));
  for (const item of items) {
    if (item.imageUrl || !item.printingKey || images.get(item.printingKey)) continue;
    if (item.printingKey.startsWith("scryfall:")) {
      const card = await getScryfallCardById(item.printingKey.slice("scryfall:".length));
      if (card?.imageUrl) images.set(item.printingKey, card.imageUrl);
    }
  }
  return items.map(item => catalogRow(item, item.printingKey ? images.get(item.printingKey) : null));
}
function isDuplicate(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /duplicate entry|ER_DUP_ENTRY|unique/i.test(message);
}

const STAFF_SESSION_MS = 8 * 60 * 60 * 1000;
function hashSessionToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
function verifyStaffPassword(password: string, encoded: string) {
  const [, salt, expected] = encoded.split("$");
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const target = Buffer.from(expected, "hex");
  return target.length === actual.length && timingSafeEqual(actual, target);
}
function staffUser(account: typeof staffAccounts.$inferSelect) {
  const now = new Date();
  return { id: -account.id, openId: `staff:${account.username}`, name: account.displayName, email: null, loginMethod: "staff-password", role: account.role === "admin" ? "admin" as const : "user" as const, createdAt: account.createdAt, updatedAt: account.updatedAt, lastSignedIn: now };
}
export async function authenticateStaff(username: string, password: string) {
  const db = requireDb(await getDb());
  const account = (await db.select().from(staffAccounts).where(and(eq(staffAccounts.username, username.trim()), eq(staffAccounts.active, true))).limit(1))[0];
  if (!account || !verifyStaffPassword(password, account.passwordHash)) throw new Error("Invalid staff username or password");
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + STAFF_SESSION_MS);
  await db.insert(staffSessions).values({ staffAccountId: account.id, tokenHash: hashSessionToken(token), expiresAt });
  return { token, user: staffUser(account), expiresAt };
}
export async function getStaffSessionUser(token: string | undefined) {
  if (!token) return null;
  const db = await getDb(); if (!db) return null;
  const session = (await db.select().from(staffSessions).where(eq(staffSessions.tokenHash, hashSessionToken(token))).limit(1))[0];
  if (!session) return null;
  if (session.expiresAt <= new Date()) { await db.delete(staffSessions).where(eq(staffSessions.id, session.id)); return null; }
  const account = (await db.select().from(staffAccounts).where(and(eq(staffAccounts.id, session.staffAccountId), eq(staffAccounts.active, true))).limit(1))[0];
  return account ? staffUser(account) : null;
}
export async function logoutStaff(token: string | undefined) {
  if (!token) return;
  const db = await getDb(); if (db) await db.delete(staffSessions).where(eq(staffSessions.tokenHash, hashSessionToken(token)));
}

function hashStaffPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

export async function listStaffAccounts() {
  const db = requireDb(await getDb());
  return db.select({ id: staffAccounts.id, username: staffAccounts.username, displayName: staffAccounts.displayName, role: staffAccounts.role, active: staffAccounts.active, createdAt: staffAccounts.createdAt, updatedAt: staffAccounts.updatedAt }).from(staffAccounts).orderBy(staffAccounts.username);
}

export async function createStaffAccount(input: { username: string; displayName: string; password: string; role: "employee" | "admin" | "owner" }) {
  const db = requireDb(await getDb());
  try {
    const result = await db.insert(staffAccounts).values({ username: input.username.trim(), displayName: input.displayName.trim(), passwordHash: hashStaffPassword(input.password), role: input.role, active: true });
    return { id: Number(result[0].insertId), username: input.username.trim() };
  } catch (error) {
    if (isDuplicate(error)) throw new Error("That staff username is already in use");
    throw error;
  }
}

export async function getStaffAccountById(id: number) {
  const db = requireDb(await getDb());
  return (await db.select({ id: staffAccounts.id, username: staffAccounts.username, displayName: staffAccounts.displayName, role: staffAccounts.role, active: staffAccounts.active, createdAt: staffAccounts.createdAt, updatedAt: staffAccounts.updatedAt }).from(staffAccounts).where(eq(staffAccounts.id, id)).limit(1))[0] ?? null;
}

export async function getStaffActivity() {
  const db = requireDb(await getDb());
  const [events, scans, accounts, oauthUsers] = await Promise.all([
    db.select({ id: inventoryEvents.id, itemId: inventoryEvents.itemId, itemName: inventoryItems.name, eventType: inventoryEvents.eventType, quantityDelta: inventoryEvents.quantityDelta, priceCents: inventoryEvents.priceCents, reason: inventoryEvents.reason, source: inventoryEvents.source, actorOpenId: inventoryEvents.actorOpenId, createdAt: inventoryEvents.createdAt }).from(inventoryEvents).leftJoin(inventoryItems, eq(inventoryEvents.itemId, inventoryItems.id)).orderBy(desc(inventoryEvents.createdAt)).limit(100),
    db.select().from(scanLogs).orderBy(desc(scanLogs.createdAt)).limit(100),
    db.select({ username: staffAccounts.username, displayName: staffAccounts.displayName }).from(staffAccounts),
    db.select({ openId: users.openId, name: users.name, email: users.email }).from(users),
  ]);
  const names = new Map(accounts.map(account => [`staff:${account.username}`, account.displayName]));
  oauthUsers.forEach(user => names.set(user.openId, user.name || user.email || user.openId));
  const actorName = (openId: string) => names.get(openId) || openId;
  return { events: events.map(event => ({ ...event, actorName: actorName(event.actorOpenId) })), scans: scans.map(scan => ({ ...scan, actorName: actorName(scan.userOpenId) })) };
}

export async function setStaffAccountActive(id: number, active: boolean) {
  const db = requireDb(await getDb());
  await db.update(staffAccounts).set({ active }).where(eq(staffAccounts.id, id));
  if (!active) await db.delete(staffSessions).where(eq(staffSessions.staffAccountId, id));
  return { id, active };
}

export async function resetStaffPassword(id: number) {
  const db = requireDb(await getDb());
  const temporaryPassword = `Retro-${randomBytes(9).toString("base64url")}`;
  await db.update(staffAccounts).set({ passwordHash: hashStaffPassword(temporaryPassword), active: true }).where(eq(staffAccounts.id, id));
  await db.delete(staffSessions).where(eq(staffSessions.staffAccountId, id));
  return { temporaryPassword };
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = requireDb(await getDb());
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  for (const field of ["name", "email", "loginMethod"] as const) {
    if (user[field] !== undefined) { values[field] = user[field] ?? null; updateSet[field] = user[field] ?? null; }
  }
  values.lastSignedIn = user.lastSignedIn ?? new Date();
  updateSet.lastSignedIn = values.lastSignedIn;
  if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
  else if (user.openId === ENV.ownerOpenId) { values.role = "admin"; updateSet.role = "admin"; }
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}
export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  return (await db.select().from(users).where(eq(users.openId, openId)).limit(1))[0];
}

export async function getCatalog() {
  const db = requireDb(await getDb());
  return catalogRowsWithPrintingImages(await db.select().from(inventoryItems).where(and(isNull(inventoryItems.archivedAt), ne(inventoryItems.status, "sold_out"))).orderBy(desc(inventoryItems.featured), desc(inventoryItems.updatedAt)).limit(250));
}
export async function getCatalogItem(slug: string) {
  const db = requireDb(await getDb());
  const item = (await db.select().from(inventoryItems).where(and(eq(inventoryItems.slug, slug), isNull(inventoryItems.archivedAt), ne(inventoryItems.status, "sold_out"))).limit(1))[0];
  if (!item) return null;
  return (await catalogRowsWithPrintingImages([item]))[0];
}

function csvRows(text: string) {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]; const next = text[index + 1];
    if (char === '"' && quoted && next === '"') { cell += '"'; index += 1; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (char === "," && !quoted) { row.push(cell.trim()); cell = ""; continue; }
    if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && next === "\n") index += 1; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; continue; }
    cell += char;
  }
  if (cell || row.length) { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); }
  return rows;
}
function headerKey(value: string) { return value.toLowerCase().replace(/[^a-z0-9]/g, ""); }
function firstField(row: Record<string, string>, names: string[]) { for (const name of names) if (row[headerKey(name)]) return row[headerKey(name)]; return ""; }
function printingKey(value: { game: string; name: string; setCode: string; setName: string; collectorNumber: string; variant: string; externalId: string }) {
  return (value.externalId || [value.game, value.name, value.setCode, value.setName, value.collectorNumber, value.variant].join("|")).toLowerCase().trim().replace(/\s+/g, " ").slice(0, 512);
}
export async function searchCardPrintings(query: string, limit = 30) {
  const db = requireDb(await getDb()); const term = query.trim();
  if (!term) return db.select().from(cardPrintings).orderBy(desc(cardPrintings.updatedAt)).limit(limit);
  const pattern = `%${term}%`;
  return db.select().from(cardPrintings).where(or(like(cardPrintings.name, pattern), like(cardPrintings.setName, pattern), like(cardPrintings.setCode, pattern), like(cardPrintings.collectorNumber, pattern), like(cardPrintings.rarity, pattern), like(cardPrintings.game, pattern))).orderBy(desc(cardPrintings.name)).limit(limit);
}
function printingRecords(text: string) {
  if (text.trimStart().startsWith("[") || text.trimStart().startsWith("{")) {
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { throw new Error("The JSON file is not valid JSON"); }
    const raw = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>).printings || (parsed as Record<string, unknown>).cards || (parsed as Record<string, unknown>).data || (parsed as Record<string, unknown>).results : null;
    if (!Array.isArray(raw)) throw new Error("JSON must be an array of printings or an object containing printings, cards, data, or results");
    return raw.filter(value => value && typeof value === "object").map(value => Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [headerKey(key), item === null || item === undefined ? "" : String(item)])));
  }
  const rows = csvRows(text); if (rows.length < 2) throw new Error("The file needs a header row and at least one card printing");
  const headers = rows[0].map(headerKey); return rows.slice(1).map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] || ""])));
}

export async function importCardPrintingsCsv(text: string, defaultGame: string, source = "staff-import") {
  const records = printingRecords(text);
  if (!records.length) throw new Error("The file needs at least one card printing");
  if (records.length > 50000) throw new Error("Import up to 50,000 printings at a time");
  const db = requireDb(await getDb()); let imported = 0;
  await db.transaction(async tx => {
    for (const row of records) {
      const name = firstField(row, ["name", "cardName", "title"]); if (!name) continue;
      const game = firstField(row, ["game", "tcg", "category"]) || defaultGame.trim() || "Trading Cards";
      const setName = firstField(row, ["setName", "set", "setTitle"]); const setCode = firstField(row, ["setCode", "seriesCode", "expansionCode"]);
      const collectorNumber = firstField(row, ["collectorNumber", "number", "cardNumber", "localId"]); const variant = firstField(row, ["variant", "printing", "edition"]);
      const externalId = firstField(row, ["id", "externalId", "uuid"]); const value = { catalogKey: printingKey({ game, name, setCode, setName, collectorNumber, variant, externalId }), game, name, setName: setName || null, setCode: setCode || null, collectorNumber: collectorNumber || null, rarity: firstField(row, ["rarity", "rarityName"]) || null, variant: variant || null, language: firstField(row, ["language", "lang"]) || null, imageUrl: firstField(row, ["imageUrl", "image", "imageUrlSmall"]) || null, source };
      await tx.insert(cardPrintings).values(value).onDuplicateKeyUpdate({ set: { game: value.game, name: value.name, setName: value.setName, setCode: value.setCode, collectorNumber: value.collectorNumber, rarity: value.rarity, variant: value.variant, language: value.language, imageUrl: value.imageUrl, source: value.source, updatedAt: new Date() } }); imported += 1;
    }
  });
  return { imported };
}

function referenceCategory(value: string) {
  const normalized = value.trim().toLowerCase().replace(/[ -]+/g, "_");
  return (referenceCategories as readonly string[]).includes(normalized) ? normalized as typeof referenceCategories[number] : "other";
}

export async function searchReferenceInventory(filters: { q?: string; category?: typeof referenceCategories[number]; setName?: string; condition?: string; limit?: number }) {
  const db = requireDb(await getDb());
  const clauses = [] as any[];
  const term = filters.q?.trim();
  if (term) { const pattern = `%${term}%`; clauses.push(or(like(referenceInventory.name, pattern), like(referenceInventory.game, pattern), like(referenceInventory.setName, pattern), like(referenceInventory.setCode, pattern), like(referenceInventory.collectorNumber, pattern), like(referenceInventory.printing, pattern), like(referenceInventory.sku, pattern))); }
  if (filters.category) clauses.push(eq(referenceInventory.category, filters.category));
  if (filters.setName?.trim()) clauses.push(like(referenceInventory.setName, `%${filters.setName.trim()}%`));
  if (filters.condition?.trim()) clauses.push(eq(referenceInventory.condition, filters.condition.trim()));
  return db.select().from(referenceInventory).where(clauses.length ? and(...clauses) : undefined).orderBy(desc(referenceInventory.updatedAt)).limit(Math.min(250, Math.max(1, filters.limit || 100)));
}

export async function importReferenceInventoryCsv(text: string, actorOpenId: string, source = "csv-import", defaultGame = "") {
  const records = printingRecords(text);
  if (!records.length) throw new Error("The file needs at least one reference item");
  if (records.length > 50000) throw new Error("Import up to 50,000 reference rows at a time");
  const db = requireDb(await getDb()); let imported = 0;
  await db.transaction(async tx => {
    for (const row of records) {
      const name = firstField(row, ["name", "cardName", "title", "gameName"]); if (!name) continue;
      const explicitCategory = firstField(row, ["category", "type", "itemType"]);
      const hasCardFields = Boolean(firstField(row, ["setName", "set", "setCode", "collectorNumber", "number", "cardNumber", "localId", "printing", "variant", "rarity"]));
      const hasGameFields = Boolean(firstField(row, ["platform", "system", "console", "boxArtUrl", "coverUrl", "trailerUrl", "gameplayUrl"]));
      const category = referenceCategory(explicitCategory || (hasCardFields ? "card" : hasGameFields ? "video_game" : "other"));
      const game = firstField(row, ["game", "system", "platform", "tcg"]) || defaultGame.trim() || null;
      const setName = firstField(row, ["setName", "set", "setTitle"]) || null;
      const setCode = firstField(row, ["setCode", "seriesCode", "expansionCode"]) || null;
      const collectorNumber = firstField(row, ["collectorNumber", "number", "cardNumber", "localId"]) || null;
      const printing = firstField(row, ["printing", "variant", "edition"]) || null;
      const condition = firstField(row, ["condition", "grade"]) || null;
      const quantity = Math.max(0, Number.parseInt(firstField(row, ["quantity", "count", "stock"]) || "0", 10) || 0);
      const sku = firstField(row, ["sku", "barcode", "upc"]) || null;
      const imageUrl = firstField(row, ["imageUrl", "image", "coverUrl", "boxArtUrl"]) || null;
      const previewUrl = firstField(row, ["previewUrl", "trailerUrl", "videoUrl", "gameplayUrl"]) || null;
      const notes = firstField(row, ["notes", "description", "previewNotes"]) || null;
      const externalId = firstField(row, ["id", "externalId", "uuid"]);
      const referenceKey = (externalId || [category, game, name, setCode, setName, collectorNumber, printing, condition, sku].join("|")).toLowerCase().trim().replace(/\s+/g, " ").slice(0, 512);
      const value = { referenceKey, category, name, game, setName, setCode, collectorNumber, printing, condition, quantity, sku, imageUrl, previewUrl, notes, source, importedByOpenId: actorOpenId };
      await tx.insert(referenceInventory).values(value).onDuplicateKeyUpdate({ set: { category, name, game, setName, setCode, collectorNumber, printing, condition, quantity, sku, imageUrl, previewUrl, notes, source, importedByOpenId: actorOpenId, updatedAt: new Date() } });
      imported += 1;
    }
  });
  return { imported };
}
async function findItem(tx: DbExecutor, id: number, lock = false) {
  let query = tx.select().from(inventoryItems).where(and(eq(inventoryItems.id, id), isNull(inventoryItems.archivedAt), ne(inventoryItems.status, "sold_out"))).limit(1);
  if (lock) query = query.for("update");
  return (await query)[0] ?? null;
}
async function findItemBySku(tx: DbExecutor, sku: string, lock = false) {
  let query = tx.select().from(inventoryItems).where(and(eq(inventoryItems.sku, sku), isNull(inventoryItems.archivedAt), ne(inventoryItems.status, "sold_out"))).limit(1);
  if (lock) query = query.for("update");
  return (await query)[0] ?? null;
}

export async function getInventoryDashboard() {
  const db = requireDb(await getDb());
  const [items, recentEvents, recentTrades, connections] = await Promise.all([
    db.select().from(inventoryItems).where(and(isNull(inventoryItems.archivedAt), ne(inventoryItems.status, "sold_out"))).orderBy(desc(inventoryItems.updatedAt)).limit(250),
    db.select().from(inventoryEvents).orderBy(desc(inventoryEvents.createdAt)).limit(12),
    db.select().from(trades).orderBy(desc(trades.createdAt)).limit(6),
    db.select().from(integrationClients).orderBy(desc(integrationClients.createdAt)).limit(12),
  ]);
  const lowStock = items.filter(item => item.status === "low_stock" || item.status === "sold_out");
  return {
    items: items.map(item => catalogRow(item)), recentEvents, recentTrades,
    connections: connections.map(({ keyHash, ...connection }) => connection),
    summary: { skuCount: items.length, unitsOnHand: items.reduce((sum, item) => sum + item.quantity, 0), lowStockCount: lowStock.length, inventoryValueCents: items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0) },
  };
}

export type ScanMode = (typeof scanModes)[number];
export type ScanStatus = (typeof scanStatuses)[number];
export type ScanInput = { barcode: string; mode: ScanMode; quantity: number; allowNegative: boolean; station?: string; notes?: string; actorOpenId: string };
export type ScanFilters = { q?: string; from?: string; to?: string; mode?: ScanMode; status?: ScanStatus; productId?: number; userOpenId?: string; station?: string; page?: number; pageSize?: number; sort?: "createdAt" | "barcode" | "status" | "quantityChange"; direction?: "asc" | "desc" };

function scanWhere(filters: ScanFilters) {
  const clauses = [] as any[];
  if (filters.q?.trim()) { const pattern = `%${filters.q.trim()}%`; clauses.push(or(like(scanLogs.barcode, pattern), like(scanLogs.productName, pattern), like(scanLogs.notes, pattern))); }
  if (filters.from) clauses.push(gte(scanLogs.createdAt, new Date(`${filters.from}T00:00:00`)));
  if (filters.to) clauses.push(lte(scanLogs.createdAt, new Date(`${filters.to}T23:59:59.999`)));
  if (filters.mode) clauses.push(eq(scanLogs.mode, filters.mode));
  if (filters.status) clauses.push(eq(scanLogs.status, filters.status));
  if (filters.productId) clauses.push(eq(scanLogs.productId, filters.productId));
  if (filters.userOpenId) clauses.push(eq(scanLogs.userOpenId, filters.userOpenId));
  if (filters.station?.trim()) clauses.push(eq(scanLogs.station, filters.station.trim()));
  return clauses.length ? and(...clauses) : undefined;
}
function scanOrder(filters: ScanFilters) {
  const column = filters.sort === "barcode" ? scanLogs.barcode : filters.sort === "status" ? scanLogs.status : filters.sort === "quantityChange" ? scanLogs.quantityChange : scanLogs.createdAt;
  return filters.direction === "asc" ? sql`${column} asc` : sql`${column} desc`;
}
async function insertScanLog(tx: DbExecutor, value: typeof scanLogs.$inferInsert) {
  await tx.insert(scanLogs).values(value);
  return (await tx.select().from(scanLogs).where(and(eq(scanLogs.barcode, value.barcode), eq(scanLogs.userOpenId, value.userOpenId))).orderBy(desc(scanLogs.id)).limit(1))[0];
}
export async function performScan(input: ScanInput) {
  const barcode = input.barcode.trim();
  if (!barcode) throw new Error("Scan a barcode first");
  if (!Number.isInteger(input.quantity) || input.quantity < 0) throw new Error("Quantity must be a whole number");
  const db = requireDb(await getDb());
  return db.transaction(async tx => {
    const now = new Date();
    const recent = (await tx.select().from(scanLogs).where(and(eq(scanLogs.barcode, barcode), gte(scanLogs.createdAt, new Date(now.getTime() - 500)))).orderBy(desc(scanLogs.id)).limit(1))[0];
    if (recent) {
      return insertScanLog(tx, { barcode, productId: recent.productId, productName: recent.productName, mode: input.mode, quantityChange: 0, stockBefore: recent.stockAfter, stockAfter: recent.stockAfter, status: "duplicate_ignored", userOpenId: input.actorOpenId, station: input.station || null, notes: "Duplicate scan ignored within 500ms", metadata: JSON.stringify({ duplicateOf: recent.id }) });
    }
    const item = await findItemBySku(tx, barcode, true);
    if (!item) return insertScanLog(tx, { barcode, productId: null, productName: null, mode: input.mode, quantityChange: 0, stockBefore: null, stockAfter: null, status: "not_found", userOpenId: input.actorOpenId, station: input.station || null, notes: input.notes || null });
    const before = item.quantity;
    let delta = input.mode === "stock_in" ? input.quantity : input.mode === "stock_out" ? -input.quantity : input.mode === "count" ? input.quantity - before : 0;
    const after = before + delta;
    if (!input.allowNegative && after < 0) return insertScanLog(tx, { barcode, productId: item.id, productName: item.name, mode: input.mode, quantityChange: 0, stockBefore: before, stockAfter: before, status: "error", userOpenId: input.actorOpenId, station: input.station || null, notes: input.notes || "Stock cannot go below zero" });
    if (delta !== 0) {
      const eventType = delta > 0 ? "addition" : "removal";
      await appendEvent(tx, { itemId: item.id, eventType, quantityDelta: delta, previousPriceCents: item.priceCents, priceCents: item.priceCents, reason: `Barcode scan (${input.mode})`, source: "barcode-scanner", externalRef: null, integrationClientId: null, actorOpenId: input.actorOpenId, metadata: JSON.stringify({ barcode, station: input.station || null }) });
      await tx.update(inventoryItems).set({ quantity: after, status: statusFor(after, item.reorderPoint), updatedAt: now }).where(eq(inventoryItems.id, item.id));
    }
    return insertScanLog(tx, { barcode, productId: item.id, productName: item.name, mode: input.mode, quantityChange: delta, stockBefore: before, stockAfter: after, status: "success", userOpenId: input.actorOpenId, station: input.station || null, notes: input.notes || null });
  });
}
export async function getRecentScans(actorOpenId: string) {
  const db = requireDb(await getDb());
  return db.select().from(scanLogs).where(eq(scanLogs.userOpenId, actorOpenId)).orderBy(desc(scanLogs.createdAt)).limit(10);
}
export async function getScanHistory(filters: ScanFilters) {
  const db = requireDb(await getDb()); const page = Math.max(1, filters.page || 1); const pageSize = Math.min(100, Math.max(10, filters.pageSize || 50)); const where = scanWhere(filters);
  const rows = await db.select().from(scanLogs).where(where).orderBy(scanOrder(filters)).limit(pageSize).offset((page - 1) * pageSize);
  const [summary] = await db.select({ total: sql<number>`count(*)`, successes: sql<number>`sum(case when ${scanLogs.status} = 'success' then 1 else 0 end)`, notFound: sql<number>`sum(case when ${scanLogs.status} = 'not_found' then 1 else 0 end)`, netQuantity: sql<number>`coalesce(sum(${scanLogs.quantityChange}), 0)` }).from(scanLogs).where(where);
  return { rows, summary: { total: Number(summary?.total || 0), successes: Number(summary?.successes || 0), notFound: Number(summary?.notFound || 0), netQuantity: Number(summary?.netQuantity || 0) }, page, pageSize };
}
export async function exportScanHistoryCsv(filters: ScanFilters) {
  const db = requireDb(await getDb()); const rows = await db.select().from(scanLogs).where(scanWhere(filters)).orderBy(desc(scanLogs.createdAt)).limit(10000);
  const quote = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return ["id,timestamp,barcode,product_id,product_name,mode,quantity_change,stock_before,stock_after,status,user,station,notes", ...rows.map(row => [row.id, row.createdAt.toISOString(), row.barcode, row.productId, row.productName, row.mode, row.quantityChange, row.stockBefore, row.stockAfter, row.status, row.userOpenId, row.station, row.notes].map(quote).join(","))].join("\n");
}
export async function undoLastScan(actorOpenId: string) {
  const db = requireDb(await getDb());
  return db.transaction(async tx => {
    const original = (await tx.select().from(scanLogs).where(and(eq(scanLogs.userOpenId, actorOpenId), eq(scanLogs.status, "success"), or(eq(scanLogs.mode, "stock_in"), eq(scanLogs.mode, "stock_out"), eq(scanLogs.mode, "count")))).orderBy(desc(scanLogs.id)).limit(1))[0];
    if (!original?.productId || !original.quantityChange) throw new Error("There is no reversible stock scan yet");
    const item = await findItem(tx, original.productId, true); if (!item) throw new Error("The scanned item no longer exists");
    const delta = -original.quantityChange; const after = item.quantity + delta; if (after < 0) throw new Error("Undo would make stock negative");
    await appendEvent(tx, { itemId: item.id, eventType: delta > 0 ? "addition" : "removal", quantityDelta: delta, previousPriceCents: item.priceCents, priceCents: item.priceCents, reason: `Undo barcode scan #${original.id}`, source: "barcode-scanner-undo", externalRef: null, integrationClientId: null, actorOpenId, metadata: JSON.stringify({ reversedScanId: original.id }) });
    await tx.update(inventoryItems).set({ quantity: after, status: statusFor(after, item.reorderPoint), updatedAt: new Date() }).where(eq(inventoryItems.id, item.id));
    return insertScanLog(tx, { barcode: original.barcode, productId: item.id, productName: item.name, mode: original.mode, quantityChange: delta, stockBefore: item.quantity, stockAfter: after, status: "success", userOpenId: actorOpenId, station: original.station, notes: `Reversal of scan #${original.id}`, metadata: JSON.stringify({ reversedScanId: original.id }) });
  });
}

export type CreateInventoryItemInput = {
  name: string; productName?: string; variantName?: string; slug?: string; sku?: string; game: string; cardSet?: string; rarity?: string;
  condition: ItemCondition; itemType: ItemType; quantity: number; reorderPoint: number; priceCents: number; featured?: boolean; description?: string; imageUrl?: string; printingKey?: string;
};
async function ensureProduct(tx: DbExecutor, input: CreateInventoryItemInput) {
  const name = input.productName?.trim() || input.name;
  const existing = (await tx.select().from(inventoryProducts).where(and(eq(inventoryProducts.name, name), eq(inventoryProducts.game, input.game))).limit(1))[0];
  if (existing) return existing;
  const slug = `${safeSlug(name) || "product"}-${nanoid(5).toLowerCase()}`;
  await tx.insert(inventoryProducts).values({ slug, name, game: input.game, itemType: input.itemType, description: input.description || null });
  const product = (await tx.select().from(inventoryProducts).where(eq(inventoryProducts.slug, slug)).limit(1))[0];
  if (!product) throw new Error("Unable to create product record");
  return product;
}
async function createItemInTx(tx: DbExecutor, input: CreateInventoryItemInput, actorOpenId: string, source: string, skipInitialEvent = false) {
  const product = await ensureProduct(tx, input);
  const slug = `${safeSlug(input.slug || input.name) || "inventory-item"}-${nanoid(5).toLowerCase()}`;
  const status = statusFor(input.quantity, input.reorderPoint);
  await tx.insert(inventoryItems).values({ productId: product.id, slug, name: input.name, variantName: input.variantName || null, sku: input.sku || null, game: input.game, cardSet: input.cardSet || null, rarity: input.rarity || null, condition: input.condition, itemType: input.itemType, quantity: input.quantity, reorderPoint: input.reorderPoint, priceCents: input.priceCents, status, featured: input.featured ?? false, description: input.description || null, imageUrl: input.imageUrl || null, printingKey: input.printingKey || null });
  const item = (await tx.select().from(inventoryItems).where(eq(inventoryItems.slug, slug)).limit(1))[0];
  if (!item) throw new Error("Unable to create inventory item");
  if (!skipInitialEvent) await appendEvent(tx, { itemId: item.id, eventType: "addition", quantityDelta: input.quantity, previousPriceCents: null, priceCents: input.priceCents, reason: "New merchandise intake", source, externalRef: null, integrationClientId: null, actorOpenId, metadata: JSON.stringify({ productId: product.id, variantName: input.variantName || null }) });
  return item;
}
export async function createInventoryItem(input: CreateInventoryItemInput, actorOpenId: string, source = "staff") {
  const db = requireDb(await getDb());
  return db.transaction(async tx => catalogRow(await createItemInTx(tx, input, actorOpenId, source)));
}

type EventPayload = { itemId: number; eventType: EventAction; quantityDelta: number; previousPriceCents: number | null; priceCents: number | null; reason: string | null; source: string; externalRef: string | null; integrationClientId: number | null; actorOpenId: string; metadata?: string | null; };
async function appendEvent(tx: DbExecutor, payload: EventPayload) {
  const prior = (await tx.select({ integrityHash: inventoryEvents.integrityHash }).from(inventoryEvents).orderBy(desc(inventoryEvents.id)).limit(1))[0];
  const digest = createHash("sha256").update(JSON.stringify({ prior: prior?.integrityHash || "GENESIS", itemId: payload.itemId, type: payload.eventType, delta: payload.quantityDelta, before: payload.previousPriceCents, after: payload.priceCents, reason: payload.reason, source: payload.source, ref: payload.externalRef, client: payload.integrationClientId, actor: payload.actorOpenId, metadata: payload.metadata || null })).digest("hex");
  await tx.insert(inventoryEvents).values({ ...payload, integrityHash: digest, metadata: payload.metadata || null });
}

export type InventoryChangeInput = { itemId: number; action: EventAction; quantityDelta?: number; priceCents?: number; reason?: string; source?: string; externalRef?: string; integrationClientId?: number; actorOpenId: string; metadata?: string; };
async function applyChangeInTx(tx: DbExecutor, input: InventoryChangeInput) {
  const item = await findItem(tx, input.itemId, true);
  if (!item) throw new Error("Inventory item not found");
  if (input.action === "price_change" && input.priceCents === undefined) throw new Error("Price updates require a new price");
  const supplied = input.quantityDelta ?? 0;
  if ((input.action === "addition" || input.action === "trade_in" || input.action === "removal" || input.action === "trade_out") && (!Number.isInteger(supplied) || supplied <= 0)) throw new Error("This inventory movement requires a positive whole-unit quantity");
  if (input.action === "removal" && item.quantity === 0) {
    const archivedAt = new Date();
    await appendEvent(tx, { itemId: item.id, eventType: "removal", quantityDelta: 0, previousPriceCents: item.priceCents, priceCents: item.priceCents, reason: `Archived zero-stock record: ${input.reason || "Staff removal request"}`, source: input.source || "staff-archive", externalRef: input.externalRef || null, integrationClientId: input.integrationClientId || null, actorOpenId: input.actorOpenId, metadata: input.metadata || null });
    await tx.update(inventoryItems).set({ archivedAt, updatedAt: archivedAt }).where(eq(inventoryItems.id, item.id));
    return { ...catalogRow(item), archivedAt };
  }
  const delta = input.action === "removal" || input.action === "trade_out" ? -Math.abs(supplied) : input.action === "addition" || input.action === "trade_in" ? Math.abs(supplied) : supplied;
  const quantity = item.quantity + delta;
  if (quantity < 0) throw new Error(`Insufficient stock: ${item.name} has ${item.quantity} on hand`);
  const priceCents = input.priceCents ?? item.priceCents;
  const status = statusFor(quantity, item.reorderPoint);
  const archivedAt = input.action === "removal" && quantity === 0 ? new Date() : null;
  await appendEvent(tx, { itemId: item.id, eventType: input.action, quantityDelta: delta, previousPriceCents: item.priceCents, priceCents, reason: input.reason || null, source: input.source || "staff", externalRef: input.externalRef || null, integrationClientId: input.integrationClientId || null, actorOpenId: input.actorOpenId, metadata: input.metadata || null });
  await tx.update(inventoryItems).set({ quantity, priceCents, status, archivedAt: archivedAt || item.archivedAt, updatedAt: archivedAt || new Date() }).where(eq(inventoryItems.id, item.id));
  return { ...catalogRow(item), quantity, priceCents, status, archivedAt };
}
export async function applyInventoryChange(input: InventoryChangeInput) {
  const db = requireDb(await getDb());
  return db.transaction(async tx => applyChangeInTx(tx, input));
}

export async function archiveInventoryItem(input: { itemId: number; reason: string; actorOpenId: string }) {
  const db = requireDb(await getDb());
  return db.transaction(async tx => {
    const item = await findItem(tx, input.itemId, true);
    if (!item) throw new Error("Inventory item not found");
    if (item.archivedAt) throw new Error("This inventory record is already archived");
    if (item.quantity !== 0) throw new Error("Only records with 0 on hand can be archived");
    await appendEvent(tx, { itemId: item.id, eventType: "removal", quantityDelta: 0, previousPriceCents: item.priceCents, priceCents: item.priceCents, reason: `Archived record: ${input.reason.trim()}`, source: "staff-archive", externalRef: null, integrationClientId: null, actorOpenId: input.actorOpenId });
    await tx.update(inventoryItems).set({ archivedAt: new Date(), updatedAt: new Date() }).where(eq(inventoryItems.id, item.id));
    return { id: item.id, archived: true };
  });
}

export type TradeInput = { intakeValueCents: number; outgoingValueCents: number; cashDifferenceCents: number; notes?: string; lines: Array<{ itemId: number; direction: "incoming" | "outgoing"; quantity: number; condition: ItemCondition; assessedCents: number }>; };
export async function recordTrade(input: TradeInput, actorOpenId: string) {
  const db = requireDb(await getDb());
  return db.transaction(async tx => {
    const hasIncoming = input.lines.some(line => line.direction === "incoming");
    const hasOutgoing = input.lines.some(line => line.direction === "outgoing");
    const direction = hasIncoming && hasOutgoing ? "mixed" : hasIncoming ? "intake" : "outgoing";
    const reference = `TRD-${nanoid(7).toUpperCase()}`;
    await tx.insert(trades).values({ reference, direction, intakeValueCents: input.intakeValueCents, outgoingValueCents: input.outgoingValueCents, cashDifferenceCents: input.cashDifferenceCents, notes: input.notes || null, actorOpenId });
    const trade = (await tx.select().from(trades).where(eq(trades.reference, reference)).limit(1))[0];
    if (!trade) throw new Error("Unable to create trade record");
    for (const line of input.lines) {
      const changed = await applyChangeInTx(tx, { itemId: line.itemId, action: line.direction === "incoming" ? "trade_in" : "trade_out", quantityDelta: line.quantity, reason: `Trade ${reference}`, source: "trade-workspace", actorOpenId, metadata: JSON.stringify({ tradeReference: reference, condition: line.condition, assessedCents: line.assessedCents }) });
      await tx.insert(tradeLines).values({ tradeId: trade.id, inventoryItemId: line.itemId, direction: line.direction, quantity: line.quantity, condition: line.condition, assessedCents: line.assessedCents });
      if (!changed) throw new Error("Trade adjustment failed");
    }
    return { reference };
  });
}

export async function bulkUpdatePrices(itemIds: number[], percentDelta: number, actorOpenId: string, reason: string) {
  const db = requireDb(await getDb());
  return db.transaction(async tx => {
    let changed = 0;
    for (const itemId of [...new Set(itemIds)]) {
      const item = await findItem(tx, itemId, true);
      if (!item) continue;
      const nextPrice = Math.max(0, Math.round(item.priceCents * (1 + percentDelta / 100)));
      await applyChangeInTx(tx, { itemId, action: "price_change", priceCents: nextPrice, reason, source: "group-price-tool", actorOpenId, metadata: JSON.stringify({ percentDelta }) });
      changed += 1;
    }
    return { changed };
  });
}

function makeConnectionSecret() { return `cv_live_${nanoid(36)}`; }
async function insertConnection(tx: DbExecutor, name: string, actorOpenId: string, action: "created" | "rotated") {
  const secret = makeConnectionSecret();
  const keyHash = createHash("sha256").update(secret).digest("hex");
  const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  await tx.insert(integrationClients).values({ name, keyHash, expiresAt, createdByOpenId: actorOpenId });
  const client = (await tx.select().from(integrationClients).where(eq(integrationClients.keyHash, keyHash)).limit(1))[0];
  if (!client) throw new Error("Unable to create integration client");
  await tx.insert(integrationAccessEvents).values({ integrationClientId: client.id, action, actorOpenId });
  return { id: client.id, name: client.name, secret, endpoint: "/api/inventory/sync", expiresAt };
}
export async function createIntegration(name: string, actorOpenId: string) { const db = requireDb(await getDb()); return db.transaction(tx => insertConnection(tx, name, actorOpenId, "created")); }
export async function revokeIntegration(id: number, actorOpenId: string) {
  const db = requireDb(await getDb());
  return db.transaction(async tx => { const client = (await tx.select().from(integrationClients).where(eq(integrationClients.id, id)).limit(1))[0]; if (!client) throw new Error("Integration connection not found"); await tx.update(integrationClients).set({ active: false, updatedAt: new Date() }).where(eq(integrationClients.id, id)); await tx.insert(integrationAccessEvents).values({ integrationClientId: id, action: "revoked", actorOpenId }); return { id }; });
}
export async function rotateIntegration(id: number, actorOpenId: string) {
  const db = requireDb(await getDb());
  return db.transaction(async tx => { const client = (await tx.select().from(integrationClients).where(eq(integrationClients.id, id)).limit(1))[0]; if (!client) throw new Error("Integration connection not found"); await tx.update(integrationClients).set({ active: false, updatedAt: new Date() }).where(eq(integrationClients.id, id)); await tx.insert(integrationAccessEvents).values({ integrationClientId: id, action: "rotated", actorOpenId }); return insertConnection(tx, client.name, actorOpenId, "rotated"); });
}
export async function validateIntegrationKey(secret: string) {
  const db = requireDb(await getDb());
  const keyHash = createHash("sha256").update(secret).digest("hex");
  const client = (await db.select().from(integrationClients).where(eq(integrationClients.keyHash, keyHash)).limit(1))[0];
  return client?.active && (!client.expiresAt || client.expiresAt > new Date()) ? client : null;
}

export type ExternalSyncEvent = { externalRef: string; action: EventAction; itemId?: number; sku?: string; quantityDelta?: number; priceCents?: number; reason?: string; item?: CreateInventoryItemInput; };
export async function processIntegrationSync(clientId: number, event: ExternalSyncEvent) {
  const db = requireDb(await getDb());
  try {
    return await db.transaction(async tx => {
      const currentClient = (await tx.select().from(integrationClients).where(eq(integrationClients.id, clientId)).limit(1))[0];
      if (!currentClient?.active || (currentClient.expiresAt && currentClient.expiresAt <= new Date())) throw new Error("Integration client is inactive or expired");
      let item = event.itemId ? await findItem(tx, event.itemId, true) : null;
      if (!item && event.sku) item = await findItemBySku(tx, event.sku, true);
      if (!item && event.item) item = await createItemInTx(tx, { ...event.item, quantity: 0 }, `integration:${clientId}`, `integration:${clientId}`, true);
      if (!item) throw new Error("Sync event requires a known itemId, SKU, or merchandise payload");
      const quantityDelta = event.quantityDelta ?? (event.action === "addition" ? event.item?.quantity : undefined);
      const result = await applyChangeInTx(tx, { itemId: item.id, action: event.action, quantityDelta, priceCents: event.priceCents, reason: event.reason || "External inventory sync", source: `integration:${clientId}`, externalRef: event.externalRef, integrationClientId: clientId, actorOpenId: `integration:${clientId}` });
      return { state: "applied" as const, externalRef: event.externalRef, item: result };
    });
  } catch (error) {
    if (isDuplicate(error)) return { state: "duplicate" as const, externalRef: event.externalRef };
    throw error;
  }
}
