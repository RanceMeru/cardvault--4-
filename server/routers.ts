import { z } from "zod";
import { parse } from "cookie";
import { COOKIE_NAME } from "@shared/const";
import { STAFF_COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, protectedProcedure, publicProcedure, router, staffProcedure } from "./_core/trpc";
import { applyInventoryChange, archiveInventoryItem, authenticateStaff, bulkUpdatePrices, createIntegration, createInventoryItem, createStaffAccount, exportScanHistoryCsv, getCatalog, getCatalogItem, getInventoryDashboard, getRecentScans, getScanHistory, getStaffAccountById, getStaffActivity, importCardPrintingsCsv, importReferenceInventoryCsv, listStaffAccounts, logoutStaff, performScan, recordTrade, resetStaffPassword, revokeIntegration, rotateIntegration, searchCardPrintings, searchReferenceInventory, setStaffAccountActive, undoLastScan } from "./db";
import { searchScryfallCards } from "./scryfall";
import { searchProducts } from "./productLookup";

const conditionSchema = z.enum(["mint", "near_mint", "light_played", "moderately_played", "heavily_played"]);
const itemTypeSchema = z.enum(["single", "sealed", "accessory", "supplies", "collectible", "video_game", "toy", "anime_figure"]);
const itemInput = z.object({
  name: z.string().min(2).max(255), productName: z.string().max(255).optional(), variantName: z.string().max(128).optional(), sku: z.string().max(96).optional(), game: z.string().min(2).max(96), cardSet: z.string().max(128).optional(), rarity: z.string().max(64).optional(), condition: conditionSchema, itemType: itemTypeSchema, quantity: z.number().int().min(0).max(99999), reorderPoint: z.number().int().min(0).max(9999), priceCents: z.number().int().min(0).max(100000000), featured: z.boolean().optional(), description: z.string().max(5000).optional(), imageUrl: z.string().max(512).refine(value => value.startsWith("/manus-storage/") || value.startsWith("/local-storage/") || value.startsWith("https://"), "Image must use HTTPS or project storage").optional(), printingKey: z.string().max(512).optional(),
});
const inventoryChangeInput = z.object({
  itemId: z.number().int().positive(), action: z.enum(["addition", "removal", "price_change"]), quantityDelta: z.number().int().min(-99999).max(99999).optional(), priceCents: z.number().int().min(0).max(100000000).optional(), reason: z.string().max(255).optional(),
}).superRefine((value, ctx) => {
  if (value.action === "removal" && !value.reason?.trim()) ctx.addIssue({ code: "custom", path: ["reason"], message: "A removal reason is required" });
  if (["addition", "removal", "trade_in", "trade_out"].includes(value.action) && (!value.quantityDelta || value.quantityDelta <= 0)) ctx.addIssue({ code: "custom", path: ["quantityDelta"], message: "Use a positive whole-unit quantity" });
  if (value.action === "price_change" && value.priceCents === undefined) ctx.addIssue({ code: "custom", path: ["priceCents"], message: "A new price is required" });
});

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    staffLogin: publicProcedure.input(z.object({ username: z.string().min(1).max(96), password: z.string().min(1).max(256) })).mutation(async ({ input, ctx }) => { const result = await authenticateStaff(input.username, input.password); ctx.res.cookie(STAFF_COOKIE_NAME, result.token, { ...getSessionCookieOptions(ctx.req), maxAge: 8 * 60 * 60 * 1000 }); return { user: result.user }; }),
    staffProfile: adminProcedure.query(async ({ ctx }) => { const account = ctx.user.id < 0 ? await getStaffAccountById(-ctx.user.id) : null; return { account, identity: { name: ctx.user.name, email: ctx.user.email, role: account?.role || "admin" }, privileges: ["View inventory and protected audit history", "Add and update merchandise", "Use barcode scanning and record trades", "Create, deactivate, reactivate, and reset staff accounts", "Assign Owner, Admin, or Employee privilege titles"] }; }),
    staffAccounts: adminProcedure.query(() => listStaffAccounts()),
    staffActivity: adminProcedure.query(() => getStaffActivity()),
    createStaffAccount: adminProcedure.input(z.object({ username: z.string().trim().min(3).max(96), displayName: z.string().trim().min(2).max(128), password: z.string().min(10).max(256), role: z.enum(["employee", "admin", "owner"]).default("employee") })).mutation(({ input }) => createStaffAccount(input)),
    setStaffAccountActive: adminProcedure.input(z.object({ id: z.number().int().positive(), active: z.boolean() })).mutation(({ input }) => setStaffAccountActive(input.id, input.active)),
    resetStaffPassword: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => resetStaffPassword(input.id)),
    logout: publicProcedure.mutation(async ({ ctx }) => { const cookieOptions = getSessionCookieOptions(ctx.req); await logoutStaff(parse(ctx.req.headers.cookie || "")[STAFF_COOKIE_NAME]); ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 }); ctx.res.clearCookie(STAFF_COOKIE_NAME, { ...cookieOptions, maxAge: -1 }); return { success: true } as const; }),
  }),
  inventory: router({
    catalog: publicProcedure.query(() => getCatalog()),
    bySlug: publicProcedure.input(z.object({ slug: z.string().min(1) })).query(({ input }) => getCatalogItem(input.slug)),
    dashboard: staffProcedure.query(() => getInventoryDashboard()),
    create: staffProcedure.input(itemInput).mutation(({ input, ctx }) => createInventoryItem(input, ctx.user.openId)),
    change: staffProcedure.input(inventoryChangeInput).mutation(({ input, ctx }) => applyInventoryChange({ ...input, actorOpenId: ctx.user.openId })),
    archive: staffProcedure.input(z.object({ itemId: z.number().int().positive(), reason: z.string().trim().min(3).max(255) })).mutation(({ input, ctx }) => archiveInventoryItem({ ...input, actorOpenId: ctx.user.openId })),
    bulkPrice: staffProcedure.input(z.object({ itemIds: z.array(z.number().int().positive()).min(1).max(250), percentDelta: z.number().min(-90).max(500), reason: z.string().min(3).max(255) })).mutation(({ input, ctx }) => bulkUpdatePrices(input.itemIds, input.percentDelta, ctx.user.openId, input.reason)),
    trade: staffProcedure.input(z.object({
      intakeValueCents: z.number().int().min(0), outgoingValueCents: z.number().int().min(0), cashDifferenceCents: z.number().int().min(-100000000).max(100000000), notes: z.string().max(3000).optional(), lines: z.array(z.object({ itemId: z.number().int().positive(), direction: z.enum(["incoming", "outgoing"]), quantity: z.number().int().positive(), condition: conditionSchema, assessedCents: z.number().int().min(0) })).min(1),
    })).mutation(({ input, ctx }) => recordTrade(input, ctx.user.openId)),
    createIntegration: staffProcedure.input(z.object({ name: z.string().min(2).max(96) })).mutation(({ input, ctx }) => createIntegration(input.name, ctx.user.openId)),
    revokeIntegration: staffProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => revokeIntegration(input.id, ctx.user.openId)),
    rotateIntegration: staffProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => rotateIntegration(input.id, ctx.user.openId)),
  }),
  cardLibrary: router({
    search: staffProcedure.input(z.object({ q: z.string().max(160).default(""), limit: z.number().int().min(1).max(50).default(30) })).query(({ input }) => searchCardPrintings(input.q, input.limit)),
  }),
  scryfall: router({
    search: staffProcedure.input(z.object({ q: z.string().trim().min(2).max(160), limit: z.number().int().min(1).max(20).default(12) })).query(({ input }) => searchScryfallCards(input.q, input.limit)),
  }),
  productLookup: router({
    search: staffProcedure.input(z.object({ provider: z.enum(["video_game", "pokemon", "one_piece", "tcgplayer"]), q: z.string().trim().min(2).max(160) })).query(({ input }) => searchProducts(input.provider, input.q)),
  }),
  referenceCatalog: router({
    search: staffProcedure.input(z.object({ q: z.string().max(160).optional(), category: z.enum(["card", "video_game", "sealed", "toy", "anime_figure", "accessory", "other"]).optional(), setName: z.string().max(160).optional(), condition: z.string().max(96).optional(), limit: z.number().int().min(1).max(250).default(100) })).query(({ input }) => searchReferenceInventory(input)),
    importCsv: adminProcedure.input(z.object({ csv: z.string().min(2).max(25_000_000) })).mutation(({ input, ctx }) => importReferenceInventoryCsv(input.csv, ctx.user.openId)),
  }),
  dataImports: router({
    jsonFiles: adminProcedure.input(z.object({ target: z.enum(["card_printings", "reference_catalog"]), defaultGame: z.string().max(96).default(""), files: z.array(z.object({ name: z.string().max(255), content: z.string().min(2).max(25_000_000) })).min(1).max(25) })).mutation(async ({ input, ctx }) => {
      const results = [] as Array<{ name: string; imported: number }>;
      for (const file of input.files) {
        const imported = input.target === "card_printings" ? await importCardPrintingsCsv(file.content, input.defaultGame, `json:${file.name}`) : await importReferenceInventoryCsv(file.content, ctx.user.openId, `json:${file.name}`, input.defaultGame);
        results.push({ name: file.name, imported: imported.imported });
      }
      return { target: input.target, results, total: results.reduce((sum, result) => sum + result.imported, 0) };
    }),
  }),
  scan: router({
    perform: protectedProcedure.input(z.object({ barcode: z.string().min(1).max(160), mode: z.enum(["lookup", "stock_in", "stock_out", "count"]), quantity: z.number().int().min(0).max(99999).default(1), allowNegative: z.boolean().default(false), station: z.string().max(128).optional(), notes: z.string().max(2000).optional() }).superRefine((value, ctx) => { if (["stock_in", "stock_out"].includes(value.mode) && value.quantity < 1) ctx.addIssue({ code: "custom", path: ["quantity"], message: "Stock movement quantity must be at least 1" }); })).mutation(({ input, ctx }) => { if (input.mode !== "lookup" && ctx.user.loginMethod !== "staff-password" && ctx.user.role !== "admin") throw new Error("Staff access is required to adjust stock"); if (input.allowNegative && ctx.user.role !== "admin") throw new Error("Only admins can allow negative stock"); return performScan({ ...input, actorOpenId: ctx.user.openId }); }),
    recent: protectedProcedure.query(({ ctx }) => getRecentScans(ctx.user.openId)),
    history: adminProcedure.input(z.object({ q: z.string().max(160).optional(), from: z.string().optional(), to: z.string().optional(), mode: z.enum(["lookup", "stock_in", "stock_out", "count"]).optional(), status: z.enum(["success", "not_found", "error", "duplicate_ignored"]).optional(), productId: z.number().int().positive().optional(), userOpenId: z.string().max(128).optional(), station: z.string().max(128).optional(), page: z.number().int().min(1).default(1), pageSize: z.number().int().min(10).max(100).default(50), sort: z.enum(["createdAt", "barcode", "status", "quantityChange"]).default("createdAt"), direction: z.enum(["asc", "desc"]).default("desc") })).query(({ input }) => getScanHistory(input)),
    exportCsv: adminProcedure.input(z.object({ q: z.string().max(160).optional(), from: z.string().optional(), to: z.string().optional(), mode: z.enum(["lookup", "stock_in", "stock_out", "count"]).optional(), status: z.enum(["success", "not_found", "error", "duplicate_ignored"]).optional(), productId: z.number().int().positive().optional(), userOpenId: z.string().max(128).optional(), station: z.string().max(128).optional() })).query(({ input }) => exportScanHistoryCsv(input)),
    undoLast: adminProcedure.mutation(({ ctx }) => undoLastScan(ctx.user.openId)),
  }),
});
export type AppRouter = typeof appRouter;
