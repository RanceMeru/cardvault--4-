import {
  boolean,
  foreignKey,
  int,
  index,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/** Core user table backing the Manus OAuth flow. */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const staffAccounts = mysqlTable("staff_accounts", {
  id: int("id").autoincrement().primaryKey(),
  username: varchar("username", { length: 96 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 256 }).notNull(),
  displayName: varchar("displayName", { length: 128 }).notNull(),
  role: mysqlEnum("role", ["employee", "admin", "owner"]).default("employee").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const staffSessions = mysqlTable("staff_sessions", {
  id: int("id").autoincrement().primaryKey(),
  staffAccountId: int("staffAccountId").notNull(),
  tokenHash: varchar("tokenHash", { length: 128 }).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [
  foreignKey({ name: "ss_account_fk", columns: [table.staffAccountId], foreignColumns: [staffAccounts.id] }).onDelete("cascade"),
]);

export const itemTypes = ["single", "sealed", "accessory", "supplies", "collectible", "video_game", "toy", "anime_figure"] as const;
export const itemConditions = ["mint", "near_mint", "light_played", "moderately_played", "heavily_played"] as const;
export const stockStatuses = ["in_stock", "low_stock", "sold_out", "incoming"] as const;
export const eventTypes = ["addition", "removal", "price_change", "trade_in", "trade_out", "sync"] as const;

/** A merchandise family can own one or more sellable variants. */
export const inventoryProducts = mysqlTable("inventory_products", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  game: varchar("game", { length: 96 }).notNull(),
  itemType: mysqlEnum("itemType", itemTypes).default("single").notNull(),
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/** A sellable inventory row, optionally a named variant of a product. */
export const inventoryItems = mysqlTable("inventory_items", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId"),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  variantName: varchar("variantName", { length: 128 }),
  sku: varchar("sku", { length: 96 }).unique(),
  game: varchar("game", { length: 96 }).notNull(),
  cardSet: varchar("cardSet", { length: 128 }),
  rarity: varchar("rarity", { length: 64 }),
  condition: mysqlEnum("condition", itemConditions).default("near_mint").notNull(),
  itemType: mysqlEnum("itemType", itemTypes).default("single").notNull(),
  quantity: int("quantity").default(0).notNull(),
  reorderPoint: int("reorderPoint").default(1).notNull(),
  priceCents: int("priceCents").default(0).notNull(),
  status: mysqlEnum("status", stockStatuses).default("in_stock").notNull(),
  featured: boolean("featured").default(false).notNull(),
  description: text("description"),
  imageUrl: varchar("imageUrl", { length: 512 }),
  printingKey: varchar("printingKey", { length: 512 }),
  archivedAt: timestamp("archivedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [
  foreignKey({ name: "ii_prod_fk", columns: [table.productId], foreignColumns: [inventoryProducts.id] }).onDelete("restrict"),
]);

/** Searchable reference catalog of exact card printings imported by staff. */
export const cardPrintings = mysqlTable("card_printings", {
  id: int("id").autoincrement().primaryKey(),
  catalogKey: varchar("catalogKey", { length: 512 }).notNull().unique(),
  game: varchar("game", { length: 96 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  setName: varchar("setName", { length: 160 }),
  setCode: varchar("setCode", { length: 64 }),
  collectorNumber: varchar("collectorNumber", { length: 64 }),
  rarity: varchar("rarity", { length: 96 }),
  variant: varchar("variant", { length: 128 }),
  language: varchar("language", { length: 64 }),
  imageUrl: varchar("imageUrl", { length: 512 }),
  source: varchar("source", { length: 128 }).default("staff-import").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [
  uniqueIndex("card_printings_search_key").on(table.game, table.name, table.setName, table.collectorNumber),
]);

export const referenceCategories = ["card", "video_game", "sealed", "toy", "anime_figure", "accessory", "other"] as const;

/** Private staff reference catalog; rows here never appear in the public consumer catalog. */
export const referenceInventory = mysqlTable("reference_inventory", {
  id: int("id").autoincrement().primaryKey(),
  referenceKey: varchar("referenceKey", { length: 512 }).notNull().unique(),
  category: mysqlEnum("category", referenceCategories).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  game: varchar("game", { length: 96 }),
  setName: varchar("setName", { length: 160 }),
  setCode: varchar("setCode", { length: 64 }),
  collectorNumber: varchar("collectorNumber", { length: 64 }),
  printing: varchar("printing", { length: 128 }),
  condition: varchar("condition", { length: 96 }),
  quantity: int("quantity").default(0).notNull(),
  sku: varchar("sku", { length: 96 }),
  imageUrl: varchar("imageUrl", { length: 512 }),
  previewUrl: varchar("previewUrl", { length: 512 }),
  notes: text("notes"),
  source: varchar("source", { length: 128 }).default("csv-import").notNull(),
  importedByOpenId: varchar("importedByOpenId", { length: 128 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [
  index("reference_inventory_category_idx").on(table.category),
  index("reference_inventory_name_idx").on(table.name),
  index("reference_inventory_set_idx").on(table.setName),
]);

/** API connections are short-lived and can be revoked or rotated by staff. */
export const integrationClients = mysqlTable("integration_clients", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 96 }).notNull(),
  keyHash: varchar("keyHash", { length: 128 }).notNull().unique(),
  active: boolean("active").default(true).notNull(),
  expiresAt: timestamp("expiresAt"),
  createdByOpenId: varchar("createdByOpenId", { length: 128 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const integrationAccessEvents = mysqlTable("integration_access_events", {
  id: int("id").autoincrement().primaryKey(),
  integrationClientId: int("integrationClientId").notNull(),
  action: mysqlEnum("action", ["created", "revoked", "rotated"]).notNull(),
  actorOpenId: varchar("actorOpenId", { length: 128 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [
  foreignKey({ name: "iae_client_fk", columns: [table.integrationClientId], foreignColumns: [integrationClients.id] }).onDelete("restrict"),
]);

/** Append-only operational ledger. The hash links an event to the event before it. */
export const inventoryEvents = mysqlTable("inventory_events", {
  id: int("id").autoincrement().primaryKey(),
  itemId: int("itemId").notNull(),
  integrationClientId: int("integrationClientId"),
  eventType: mysqlEnum("eventType", eventTypes).notNull(),
  quantityDelta: int("quantityDelta").default(0).notNull(),
  previousPriceCents: int("previousPriceCents"),
  priceCents: int("priceCents"),
  reason: varchar("reason", { length: 255 }),
  source: varchar("source", { length: 128 }).default("staff").notNull(),
  externalRef: varchar("externalRef", { length: 128 }),
  actorOpenId: varchar("actorOpenId", { length: 128 }).notNull(),
  metadata: text("metadata"),
  integrityHash: varchar("integrityHash", { length: 64 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [
  uniqueIndex("inventory_events_client_external_ref_unique").on(table.integrationClientId, table.externalRef),
  foreignKey({ name: "ie_item_fk", columns: [table.itemId], foreignColumns: [inventoryItems.id] }).onDelete("restrict"),
  foreignKey({ name: "ie_client_fk", columns: [table.integrationClientId], foreignColumns: [integrationClients.id] }).onDelete("restrict"),
]);

export const scanModes = ["lookup", "stock_in", "stock_out", "count"] as const;
export const scanStatuses = ["success", "not_found", "error", "duplicate_ignored"] as const;

/** Append-only barcode activity log. Corrections are represented by new rows, never deletion. */
export const scanLogs = mysqlTable("scan_logs", {
  id: int("id").autoincrement().primaryKey(),
  createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
  barcode: varchar("barcode", { length: 160 }).notNull(),
  productId: int("productId"),
  productName: varchar("productName", { length: 255 }),
  mode: mysqlEnum("mode", scanModes).notNull(),
  quantityChange: int("quantityChange").default(0).notNull(),
  stockBefore: int("stockBefore"),
  stockAfter: int("stockAfter"),
  status: mysqlEnum("status", scanStatuses).notNull(),
  userOpenId: varchar("userOpenId", { length: 128 }).notNull(),
  station: varchar("station", { length: 128 }),
  notes: text("notes"),
  metadata: text("metadata"),
}, table => [
  index("scan_logs_created_at_idx").on(table.createdAt),
  index("scan_logs_barcode_idx").on(table.barcode),
  index("scan_logs_product_id_idx").on(table.productId),
  index("scan_logs_status_idx").on(table.status),
  index("scan_logs_user_idx").on(table.userOpenId),
  foreignKey({ name: "sl_item_fk", columns: [table.productId], foreignColumns: [inventoryItems.id] }).onDelete("restrict"),
]);

export const trades = mysqlTable("trades", {
  id: int("id").autoincrement().primaryKey(),
  reference: varchar("reference", { length: 32 }).notNull().unique(),
  direction: mysqlEnum("direction", ["intake", "outgoing", "mixed"]).notNull(),
  intakeValueCents: int("intakeValueCents").default(0).notNull(),
  outgoingValueCents: int("outgoingValueCents").default(0).notNull(),
  cashDifferenceCents: int("cashDifferenceCents").default(0).notNull(),
  notes: text("notes"),
  actorOpenId: varchar("actorOpenId", { length: 128 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/** Normalized line items make a bilateral trade reconstructible without parsing audit metadata. */
export const tradeLines = mysqlTable("trade_lines", {
  id: int("id").autoincrement().primaryKey(),
  tradeId: int("tradeId").notNull(),
  inventoryItemId: int("inventoryItemId").notNull(),
  direction: mysqlEnum("direction", ["incoming", "outgoing"]).notNull(),
  quantity: int("quantity").notNull(),
  condition: mysqlEnum("condition", itemConditions).notNull(),
  assessedCents: int("assessedCents").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [
  foreignKey({ name: "tl_trade_fk", columns: [table.tradeId], foreignColumns: [trades.id] }).onDelete("restrict"),
  foreignKey({ name: "tl_item_fk", columns: [table.inventoryItemId], foreignColumns: [inventoryItems.id] }).onDelete("restrict"),
]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type InventoryItem = typeof inventoryItems.$inferSelect;
export type InventoryEvent = typeof inventoryEvents.$inferSelect;
