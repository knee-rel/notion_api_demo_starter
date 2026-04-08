# Setup Guide — Notion Inventory Tracker

This guide walks you through setting up the Notion databases and connecting them to the app.
No prior Notion experience required.

---

## Prerequisites

- A free [Notion](https://notion.so) account
- [Node.js](https://nodejs.org) v18 or higher installed
- This project folder with dependencies installed (`npm install`)

---

## Step 1 — Create a Notion Integration

This gives the app permission to read and write to your Notion databases.

1. Go to [https://www.notion.so/my-integrations](https://www.notion.so/my-integrations)
2. Click **"+ New integration"**
3. Fill in:
   - **Name:** `Inventory Tracker`
   - **Associated workspace:** your workspace
   - **Type:** Internal
4. Click **Submit**
5. On the next screen, copy the **Internal Integration Secret** — it looks like:
   ```
   secret_aBcDeFgHiJkLmNoPqRsTuVwXyZ...
   ```
6. Open your `.env` file and paste it:
   ```
   NOTION_TOKEN=secret_aBcDeFgHiJkLmNoPqRsTuVwXyZ...
   ```

---

## Step 2 — Create the Notion Databases

You need to create **3 databases** in Notion. Do this from any Notion page:
- Type `/database` and choose **"Table — Full page"**
- Or click **"+ New page"** → choose **"Table"**

---

### Database 1: Products

Name the page/database **`Products`**.

Add these properties (columns):

| Property Name | Type | Notes |
|---|---|---|
| Name | Title | Already exists by default |
| Category | Select | Options: Drinks, Snacks, Supplies, General |
| Stock | Number | Format: Number |
| Low Stock Threshold | Number | Format: Number |
| Unit Price | Number | Format: Number |
| Reorder Amount | Number | Format: Number |

**How to add a property:**
1. Click **"+"** at the end of the column headers
2. Choose the type from the list
3. Type the exact property name shown above

---

### Database 2: Sales Log

Name the page/database **`Sales Log`**.

Add these properties:

| Property Name | Type | Notes |
|---|---|---|
| Sale ID | Title | Already exists — rename it from "Name" to "Sale ID" |
| Product | Relation | Link to the **Products** database |
| Quantity Sold | Number | Format: Number |
| Date | Date | Include time |
| Total | Number | Format: Number |
| Cashier | Text | Plain text |

**Setting up the Relation property:**
1. Add a new property → choose **"Relation"**
2. Search for and select your **Products** database
3. Toggle off "Show on Products" (optional — keeps Products clean)

---

### Database 3: Restock Alerts

Name the page/database **`Restock Alerts`**.

Add these properties:

| Property Name | Type | Notes |
|---|---|---|
| Alert ID | Title | Already exists — rename it to "Alert ID" |
| Product | Relation | Link to the **Products** database |
| Current Stock | Number | Format: Number |
| Status | Select | Options: Pending, Ordered, Done |
| Date Flagged | Date | Date only (no time needed) |

---

## Step 3 — Get the Database IDs

Each Notion database has a unique ID in its URL. Here's how to find it:

1. Open each database in Notion (open as **full page**, not as an inline view)
2. Look at the URL in your browser — it looks like this:
   ```
   https://www.notion.so/Your-Workspace/XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX?v=...
   ```
3. The 32-character string between the last `/` and the `?` is the database ID.
   It may also appear with hyphens:
   ```
   xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
   ```
   Both formats work.

4. Copy each ID into your `.env` file:
   ```
   NOTION_PRODUCTS_DB_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   NOTION_SALES_DB_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   NOTION_ALERTS_DB_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```

---

## Step 4 — Share Databases with Your Integration

Notion requires you to explicitly grant your integration access to each database.

For **each of the 3 databases**:
1. Open the database as a full page
2. Click the **"..."** (three dots) menu in the top-right corner
3. Click **"Connections"** (or **"Connect to"** depending on your Notion version)
4. Search for **"Inventory Tracker"** (the integration you created)
5. Click to add it

If you skip this step, the app will return a `Could not find database` error.

---

## Step 5 — Add Sample Data

Add a few products to your Products database so you have something to work with:

| Name | Category | Stock | Low Stock Threshold | Unit Price | Reorder Amount |
|---|---|---|---|---|---|
| Royal Tru-Orange | Drinks | 30 | 5 | 15 | 24 |
| Chippy BBQ | Snacks | 20 | 5 | 12 | 20 |
| Kopiko Black | Drinks | 50 | 10 | 8 | 48 |
| Skyflakes | Snacks | 15 | 5 | 10 | 20 |
| Mineral Water | Drinks | 40 | 8 | 10 | 24 |

---

## Step 6 — Start the App

```bash
npm start
```

Open your browser at:
```
http://localhost:3000
```

For development with auto-restart on file changes:
```bash
npm run dev
```

---

## Your Final `.env` Should Look Like This

```
NOTION_TOKEN=secret_aBcDeFgHiJkLmNoPqRsTuVwXyZ...

NOTION_PRODUCTS_DB_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
NOTION_SALES_DB_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
NOTION_ALERTS_DB_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

PORT=3000
```

---

## Troubleshooting

**"Could not find database with ID..."**
- Make sure you shared the database with your integration (Step 4)
- Double-check the database ID is correct in `.env`

**"API token is invalid"**
- Re-copy the token from [notion.so/my-integrations](https://notion.so/my-integrations)
- Make sure there are no extra spaces in `.env`

**"Property not found" or data not showing correctly**
- The property names in your Notion database must match exactly, including capitalization and spacing
- Example: `Low Stock Threshold` not `Low stock threshold`

**App starts but dashboard is empty**
- Add at least one product to the Products database in Notion
- Click **Refresh** on the dashboard

**Port 3000 already in use**
- Change `PORT=3001` in `.env` and restart

---

## Project File Overview

```
notion-inventory-demo/
├── .env          ← Your secret tokens (never share or commit this)
├── package.json  ← Project dependencies
├── notion.js     ← All Notion API logic
├── server.js     ← Express server and API routes
├── index.html    ← Dashboard frontend
└── setup.md      ← This file
```
