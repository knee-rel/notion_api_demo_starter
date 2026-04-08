require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const notion = require("./notion");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// ─── Health Check ─────────────────────────────────────────────────────────────

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ─── Summary (dashboard stats) ───────────────────────────────────────────────

// GET /api/summary
// Returns: totalProducts, lowStockCount, pendingAlerts, totalInventoryValue,
//          todayRevenue, todaySalesCount, todayUnitsSold
app.get("/api/summary", async (req, res) => {
  try {
    const summary = await notion.getSummary();
    res.json(summary);
  } catch (err) {
    console.error("GET /api/summary error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Products ─────────────────────────────────────────────────────────────────

// GET /api/inventory
// Returns all products with stock levels
app.get("/api/inventory", async (req, res) => {
  try {
    const products = await notion.getProducts();
    res.json(products);
  } catch (err) {
    console.error("GET /api/inventory error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/inventory
// Body: { name, category, stock, threshold, unitPrice, reorderAmount }
// Creates a new product in Notion
app.post("/api/inventory", async (req, res) => {
  const { name, category, stock, threshold, unitPrice, reorderAmount } = req.body;

  if (!name || unitPrice == null || stock == null) {
    return res.status(400).json({ error: "name, stock, and unitPrice are required" });
  }

  try {
    await notion.addProduct({
      name,
      category: category || "General",
      stock: Number(stock),
      threshold: Number(threshold ?? 5),
      unitPrice: Number(unitPrice),
      reorderAmount: Number(reorderAmount ?? 10),
    });
    res.status(201).json({ message: `Product "${name}" added successfully` });
  } catch (err) {
    console.error("POST /api/inventory error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/inventory/:id/stock
// Body: { stock }
// Manually set the stock level for a product
app.patch("/api/inventory/:id/stock", async (req, res) => {
  const { id } = req.params;
  const { stock } = req.body;

  if (stock == null || isNaN(Number(stock))) {
    return res.status(400).json({ error: "stock (number) is required" });
  }

  try {
    await notion.updateStock(id, Number(stock));
    res.json({ message: "Stock updated", newStock: Number(stock) });
  } catch (err) {
    console.error("PATCH /api/inventory/:id/stock error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Sales ────────────────────────────────────────────────────────────────────

// POST /api/sale
// Body: { productId, quantity, cashier }
// Logs a sale, decrements stock, and creates a low-stock alert if needed
app.post("/api/sale", async (req, res) => {
  const { productId, quantity, cashier } = req.body;

  if (!productId || !quantity) {
    return res.status(400).json({ error: "productId and quantity are required" });
  }
  if (Number(quantity) <= 0) {
    return res.status(400).json({ error: "quantity must be greater than 0" });
  }

  try {
    const result = await notion.logSale({
      productId,
      quantity: Number(quantity),
      cashier: cashier || "Staff",
    });
    res.status(201).json({
      message: `Sale logged for "${result.product}"`,
      newStock: result.newStock,
      total: result.total,
      alertCreated: result.alertCreated,
    });
  } catch (err) {
    console.error("POST /api/sale error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sales
// Query params: limit (default 50)
// Returns recent sales log
app.get("/api/sales", async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  try {
    const sales = await notion.getSales({ limit });
    res.json(sales);
  } catch (err) {
    console.error("GET /api/sales error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sales/today
// Returns today's sales stats
app.get("/api/sales/today", async (req, res) => {
  try {
    const stats = await notion.getTodaysSales();
    res.json(stats);
  } catch (err) {
    console.error("GET /api/sales/today error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Alerts ──────────────────────────────────────────────────────────────────

// GET /api/alerts
// Returns all open (non-Done) restock alerts
app.get("/api/alerts", async (req, res) => {
  try {
    const alerts = await notion.getAlerts();
    res.json(alerts);
  } catch (err) {
    console.error("GET /api/alerts error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/alerts/:id/resolve
// Body: { productId }
// Marks alert as Done and restocks the product by its reorderAmount
app.post("/api/alerts/:id/resolve", async (req, res) => {
  const { id } = req.params;
  const { productId } = req.body;

  if (!productId) {
    return res.status(400).json({ error: "productId is required" });
  }

  try {
    const result = await notion.resolveAlert(id, productId);
    res.json({
      message: `Restocked "${result.productName}"`,
      newStock: result.newStock,
    });
  } catch (err) {
    console.error("POST /api/alerts/:id/resolve error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/alerts/:id/status
// Body: { status } — "Pending" | "Ordered" | "Done"
// Update alert status without restocking (e.g. mark as "Ordered")
app.patch("/api/alerts/:id/status", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const valid = ["Pending", "Ordered", "Done"];

  if (!valid.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${valid.join(", ")}` });
  }

  try {
    await notion.updateAlertStatus(id, status);
    res.json({ message: `Alert status updated to "${status}"` });
  } catch (err) {
    console.error("PATCH /api/alerts/:id/status error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Serve frontend ──────────────────────────────────────────────────────────

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// ─── Start ───────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🏪  Inventory Tracker running at http://localhost:${PORT}`);
  console.log(`   API docs: see README or server.js for all endpoints\n`);
});
