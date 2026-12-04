# Into the Retroverse — Delivery To Do

## Public shop and catalog
- [x] Build a responsive local card-shop website with store details, hours, contact information, and clear navigation into the inventory catalog.
- [x] Provide a public inventory catalog with search and filters for game, set, rarity, condition, price, item type, and availability.
- [x] Provide card and merchandise detail pages showing item information, current price, condition, quantity, and stock status.

## Secure inventory workspace
- [x] Provide secure sign-in for authorized inventory users with role-based access to protected management tools.
- [x] Build an inventory dashboard that summarizes stock levels, recent changes, low-stock items, and key catalog activity.
- [x] Record removals for sold, withdrawn, damaged, or otherwise removed inventory with quantity, required reason, date, and responsible account.
- [x] Provide pricing tools for individual and grouped card and merchandise updates while preserving a change history.
- [x] Provide a trade intake workflow that records incoming and outgoing line items, assessed values, conditions, cash difference, and resulting stock adjustments atomically.
- [x] Provide new-merchandise intake for product families, variants, quantities, prices, and identifying details such as SKU or card set.

## Connected inventory and traceability
- [x] Use persistent storage for catalog data, product variants, stock quantities, prices, trades, authorized accounts, synchronization events, and hash-linked change history.
- [x] Provide an authenticated app connection endpoint for approved external inventory updates, with action validation, scoped idempotency, audit logging, expiry, revoke, and rotate controls.
- [x] Add a HID-keyboard barcode Scan page that uses the existing `inventory_items.sku` field, auto-refocuses after scans, completes on Enter, trims and ignores empty input, debounces duplicate scans within 500ms, supports Check Info, Stock In, Stock Out / Sale, and Count / Audit modes, records recent scans, and allows admin-only undo as a reversing ledger entry.
- [x] Add the append-only `scan_logs` table with UTC timestamps, barcode, nullable product reference, product-name snapshot, mode, quantity change, before/after stock, status, scanner user, station, notes, required indexes, transactional stock/log writes, non-negative protection with admin allow-negative control, and sample manual test barcodes.
- [x] Add an admin Scan History page with pagination, combined URL-persisted filters for date range/presets, free-text, mode, status, product, user, and station, sortable columns, summary metrics, row details, and export of the current filtered result set to CSV.

## Completion evidence
- [x] Confirm TypeScript diagnostics, apply the latest managed-database migration, run the production build, and inspect the finished responsive storefront and workspace.
