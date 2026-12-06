import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { z } from "zod";
import { nanoid } from "nanoid";
import { importCardPrintingsCsv, processIntegrationSync, validateIntegrationKey } from "../db";
import { storagePut } from "../storage";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { registerStorageProxy } from "./storageProxy";

const itemPayload = z.object({
  name: z.string().min(2).max(255), productName: z.string().max(255).optional(), variantName: z.string().max(128).optional(), sku: z.string().max(96).optional(), game: z.string().min(2).max(96), cardSet: z.string().max(128).optional(), rarity: z.string().max(64).optional(), condition: z.enum(["mint", "near_mint", "light_played", "moderately_played", "heavily_played"]), itemType: z.enum(["single", "sealed", "accessory", "supplies", "collectible", "video_game", "toy", "anime_figure"]), quantity: z.number().int().min(0).max(99999), reorderPoint: z.number().int().min(0).max(9999), priceCents: z.number().int().min(0).max(100000000), featured: z.boolean().optional(), description: z.string().max(5000).optional(),
});
const syncEvent = z.object({
  externalRef: z.string().min(4).max(128), action: z.enum(["addition", "removal", "price_change", "trade_in", "trade_out", "sync"]), itemId: z.number().int().positive().optional(), sku: z.string().max(96).optional(), quantityDelta: z.number().int().min(-99999).max(99999).optional(), priceCents: z.number().int().min(0).max(100000000).optional(), reason: z.string().max(255).optional(), item: itemPayload.optional(),
}).superRefine((value, ctx) => {
  if (!value.itemId && !value.sku && !value.item) ctx.addIssue({ code: "custom", path: ["itemId"], message: "Provide itemId, SKU, or an item payload" });
  if (["addition", "removal", "trade_in", "trade_out"].includes(value.action) && value.quantityDelta === undefined && !(value.action === "addition" && value.item)) ctx.addIssue({ code: "custom", path: ["quantityDelta"], message: "A quantity is required for stock movement" });
  if (["addition", "removal", "trade_in", "trade_out"].includes(value.action) && value.quantityDelta !== undefined && value.quantityDelta <= 0) ctx.addIssue({ code: "custom", path: ["quantityDelta"], message: "Stock movement quantity must be positive" });
  if (value.action === "price_change" && value.priceCents === undefined) ctx.addIssue({ code: "custom", path: ["priceCents"], message: "Price changes require priceCents" });
  if (value.action === "removal" && !value.reason?.trim()) ctx.addIssue({ code: "custom", path: ["reason"], message: "Removals require a reason" });
  if (value.action === "sync" && (value.quantityDelta ?? 0) < 0 && !value.reason?.trim()) ctx.addIssue({ code: "custom", path: ["reason"], message: "Negative syncs require a reason" });
  if (value.action === "sync" && (!value.quantityDelta || value.quantityDelta === 0) && value.priceCents === undefined) ctx.addIssue({ code: "custom", path: ["quantityDelta"], message: "Sync requires a non-zero quantityDelta or priceCents" });
});

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ limit: "2mb", extended: true }));
  registerStorageProxy(app);
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript()));
  app.post("/api/inventory/image-upload", express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "8mb" }), async (req, res) => {
    try {
      const context = await createContext({ req, res } as any);
      if (!context.user || (context.user.role !== "admin" && context.user.loginMethod !== "staff-password")) return res.status(401).json({ error: "Staff login required" });
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: "Choose an image first" });
      const contentType = req.header("content-type") || "image/jpeg";
      const uploaded = await storagePut(`inventory/${Date.now()}-${nanoid(8)}`, req.body, contentType);
      return res.json({ url: uploaded.url });
    } catch (error) {
      console.error("[Inventory image upload]", error instanceof Error ? error.message : "upload failed");
      return res.status(500).json({ error: "Image upload unavailable" });
    }
  });
  app.post("/api/staff/card-library/import", express.text({ type: ["text/csv", "text/plain", "application/json"], limit: "25mb" }), async (req, res) => {
    try {
      const context = await createContext({ req, res } as any);
      if (!context.user || (context.user.role !== "admin" && context.user.loginMethod !== "staff-password")) return res.status(401).json({ error: "Staff login required" });
      if (typeof req.body !== "string" || !req.body.trim()) return res.status(400).json({ error: "Choose a CSV or JSON file first" });
      const defaultGame = typeof req.query.defaultGame === "string" ? req.query.defaultGame : "Trading Cards";
      const result = await importCardPrintingsCsv(req.body, defaultGame, "staff-import");
      return res.json(result);
    } catch (error) {
      return res.status(422).json({ error: error instanceof Error ? error.message : "Card printing import failed" });
    }
  });
  app.post("/api/inventory/sync", async (req, res) => {
    const secret = req.header("x-cardvault-key");
    if (!secret) return res.status(401).json({ error: "Missing x-cardvault-key" });
    try {
      const client = await validateIntegrationKey(secret);
      if (!client) return res.status(401).json({ error: "Invalid, inactive, or expired integration key" });
      const parsed = z.object({ events: z.array(syncEvent).min(1).max(100) }).safeParse(req.body);
      if (!parsed.success) return res.status(422).json({ error: "Invalid sync payload", details: parsed.error.flatten() });
      const results = [];
      for (const event of parsed.data.events) {
        try { results.push(await processIntegrationSync(client.id, event)); }
        catch (error) { results.push({ state: "rejected", externalRef: event.externalRef, error: error instanceof Error ? error.message : "Sync failed" }); }
      }
      return res.status(results.some(result => result.state === "rejected") ? 207 : 200).json({ connection: client.name, results });
    } catch (error) { console.error("[Inventory sync]", error); return res.status(500).json({ error: "Inventory sync unavailable" }); }
  });
  registerOAuthRoutes(app);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server); else serveStatic(app);
  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}
startServer().catch(error => { console.error(error); process.exit(1); });
