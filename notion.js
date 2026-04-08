require("dotenv").config();
const { Client } = require("@notionhq/client");

const notion = new Client({ auth: process.env.NOTION_TOKEN });

const DB = {
  products: process.env.NOTION_PRODUCTS_DB_ID,
  sales: process.env.NOTION_SALES_DB_ID,
  alerts: process.env.NOTION_ALERTS_DB_ID,
};

// ─── Helpers ────────────────────────────────────────────────────────────────

function extractText(prop) {
  if (!prop) return "";
  if (prop.type === "title") return prop.title.map((t) => t.plain_text).join("");
  if (prop.type === "rich_text") return prop.rich_text.map((t) => t.plain_text).join("");
  return "";
}

function extractNumber(prop) {
  return prop?.number ?? 0;
}

function extractSelect(prop) {
  return prop?.select?.name ?? "";
}

function extractDate(prop) {
  return prop?.date?.start ?? null;
}

function extractRelationIds(prop) {
  return prop?.relation?.map((r) => r.id) ?? [];
}

function extractFormula(prop) {
  if (!prop || prop.type !== "formula") return null;
  const f = prop.formula;
  if (f.type === "number") return f.number;
  if (f.type === "string") return f.string;
  return null;
}

function extractRollup(prop) {
  if (!prop || prop.type !== "rollup") return null;
  const r = prop.rollup;
  if (r.type === "number") return r.number;
  if (r.type === "array") return r.array;
  return null;
}

function today() {
  return new Date().toISOString().split("T")[0];
}

// ─── Products ────────────────────────────────────────────────────────────────

async function getProducts() {
  const response = await notion.databases.query({
    database_id: DB.products,
    sorts: [{ property: "Name", direction: "ascending" }],
  });

  return response.results.map((page) => {
    const p = page.properties;
    return {
      id: page.id,
      name: extractText(p["Name"]),
      category: extractSelect(p["Category"]),
      stock: extractNumber(p["Stock"]),
      threshold: extractNumber(p["Low Stock Threshold"]),
      unitPrice: extractNumber(p["Unit Price"]),
      reorderAmount: extractNumber(p["Reorder Amount"]),
      isLow: extractNumber(p["Stock"]) <= extractNumber(p["Low Stock Threshold"]),
    };
  });
}

async function getProductById(productId) {
  const page = await notion.pages.retrieve({ page_id: productId });
  const p = page.properties;
  return {
    id: page.id,
    name: extractText(p["Name"]),
    stock: extractNumber(p["Stock"]),
    threshold: extractNumber(p["Low Stock Threshold"]),
    unitPrice: extractNumber(p["Unit Price"]),
    reorderAmount: extractNumber(p["Reorder Amount"]),
  };
}

async function updateStock(productId, newStock) {
  return notion.pages.update({
    page_id: productId,
    properties: {
      Stock: { number: newStock },
    },
  });
}

async function addProduct({ name, category, stock, threshold, unitPrice, reorderAmount }) {
  return notion.pages.create({
    parent: { database_id: DB.products },
    properties: {
      Name: { title: [{ text: { content: name } }] },
      Category: { select: { name: category } },
      Stock: { number: stock },
      "Low Stock Threshold": { number: threshold },
      "Unit Price": { number: unitPrice },
      "Reorder Amount": { number: reorderAmount },
    },
  });
}

// ─── Sales ───────────────────────────────────────────────────────────────────

async function logSale({ productId, quantity, cashier }) {
  const product = await getProductById(productId);
  const total = quantity * product.unitPrice;

  // 1. Create sale record
  await notion.pages.create({
    parent: { database_id: DB.sales },
    properties: {
      "Sale ID": { title: [{ text: { content: `SALE-${Date.now()}` } }] },
      Product: { relation: [{ id: productId }] },
      "Quantity Sold": { number: quantity },
      Date: { date: { start: new Date().toISOString() } },
      Total: { number: total },
      Cashier: { rich_text: [{ text: { content: cashier || "Staff" } }] },
    },
  });

  // 2. Decrement stock
  const newStock = Math.max(0, product.stock - quantity);
  await updateStock(productId, newStock);

  // 3. Create low-stock alert if needed
  let alertCreated = false;
  if (newStock <= product.threshold) {
    const existingAlert = await getOpenAlertForProduct(productId);
    if (!existingAlert) {
      await createAlert(productId, newStock);
      alertCreated = true;
    }
  }

  return { product: product.name, newStock, total, alertCreated };
}

async function getSales({ limit = 50 } = {}) {
  const response = await notion.databases.query({
    database_id: DB.sales,
    sorts: [{ property: "Date", direction: "descending" }],
    page_size: limit,
  });

  return response.results.map((page) => {
    const p = page.properties;
    return {
      id: page.id,
      saleId: extractText(p["Sale ID"]),
      productIds: extractRelationIds(p["Product"]),
      quantitySold: extractNumber(p["Quantity Sold"]),
      date: extractDate(p["Date"]),
      total: extractNumber(p["Total"]),
      cashier: extractText(p["Cashier"]),
    };
  });
}

async function getTodaysSales() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const response = await notion.databases.query({
    database_id: DB.sales,
    filter: {
      property: "Date",
      date: { on_or_after: startOfDay.toISOString() },
    },
  });

  const sales = response.results.map((page) => {
    const p = page.properties;
    return {
      id: page.id,
      quantitySold: extractNumber(p["Quantity Sold"]),
      total: extractNumber(p["Total"]),
    };
  });

  const totalRevenue = sales.reduce((sum, s) => sum + s.total, 0);
  const totalUnitsSold = sales.reduce((sum, s) => sum + s.quantitySold, 0);
  return { count: sales.length, totalRevenue, totalUnitsSold };
}

// ─── Alerts ──────────────────────────────────────────────────────────────────

async function getAlerts() {
  const response = await notion.databases.query({
    database_id: DB.alerts,
    filter: {
      property: "Status",
      select: { does_not_equal: "Done" },
    },
    sorts: [{ property: "Date Flagged", direction: "descending" }],
  });

  return response.results.map((page) => {
    const p = page.properties;
    return {
      id: page.id,
      productIds: extractRelationIds(p["Product"]),
      currentStock: extractNumber(p["Current Stock"]),
      status: extractSelect(p["Status"]),
      dateFlagged: extractDate(p["Date Flagged"]),
    };
  });
}

async function getOpenAlertForProduct(productId) {
  const response = await notion.databases.query({
    database_id: DB.alerts,
    filter: {
      and: [
        { property: "Product", relation: { contains: productId } },
        { property: "Status", select: { does_not_equal: "Done" } },
      ],
    },
  });
  return response.results[0] ?? null;
}

async function createAlert(productId, currentStock) {
  return notion.pages.create({
    parent: { database_id: DB.alerts },
    properties: {
      "Alert ID": { title: [{ text: { content: `ALERT-${Date.now()}` } }] },
      Product: { relation: [{ id: productId }] },
      "Current Stock": { number: currentStock },
      Status: { select: { name: "Pending" } },
      "Date Flagged": { date: { start: today() } },
    },
  });
}

async function resolveAlert(alertId, productId) {
  const product = await getProductById(productId);
  const newStock = product.stock + product.reorderAmount;

  // 1. Update alert to Done
  await notion.pages.update({
    page_id: alertId,
    properties: {
      Status: { select: { name: "Done" } },
    },
  });

  // 2. Restock the product
  await updateStock(productId, newStock);

  return { productName: product.name, newStock };
}

async function updateAlertStatus(alertId, status) {
  return notion.pages.update({
    page_id: alertId,
    properties: {
      Status: { select: { name: status } },
    },
  });
}

// ─── Summary ─────────────────────────────────────────────────────────────────

async function getSummary() {
  const [products, todayStats, alerts] = await Promise.all([
    getProducts(),
    getTodaysSales(),
    getAlerts(),
  ]);

  const totalInventoryValue = products.reduce(
    (sum, p) => sum + p.stock * p.unitPrice,
    0
  );
  const lowStockCount = products.filter((p) => p.isLow).length;

  return {
    totalProducts: products.length,
    lowStockCount,
    pendingAlerts: alerts.length,
    totalInventoryValue,
    todayRevenue: todayStats.totalRevenue,
    todaySalesCount: todayStats.count,
    todayUnitsSold: todayStats.totalUnitsSold,
  };
}

module.exports = {
  getProducts,
  getProductById,
  updateStock,
  addProduct,
  logSale,
  getSales,
  getTodaysSales,
  getAlerts,
  createAlert,
  resolveAlert,
  updateAlertStatus,
  getSummary,
};
