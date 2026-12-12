# Manufacturing ERP Frontend — Beginner's Codebase Guide

This React 19 + Vite + Tailwind CSS + Redux Toolkit app is the UI for **VoltCraft Manufacturing ERP**.

---

## 1. How Data Flows Through the Frontend

```text
Page Component (src/pages/*)
   │  calls API helper (src/api/erpApi.js)
   ▼
Axios Client (src/services/httpClient.js)
   │  - Attaches Bearer JWT token automatically
   │  - Caches GET responses & invalidates ONLY changed domains on POST/PUT/DELETE
   ▼
Spring Boot Backend (http://localhost:8080/api/v1)
   │  returns updated record
   ▼
In-Place UI Update (src/utils/statePatch.js)
   │  - Patches ONLY the changed table row (no full-page reload flash)
   │  - Shows toast alert via react-toastify (useToast())
```

---

## 2. Key Reusable Building Blocks

| File | What It Does |
| :--- | :--- |
| `src/components/ReusableTable.jsx` (also imported as `DataTable.jsx`) | **One unified table component** used everywhere (main pages + modals). Supports sorting, pagination, compact sizes (`md`/`sm`/`xs`), sticky headers, row highlighting, and zero-flash refreshes. |
| `src/components/ToastContainer.jsx` & `src/store/hooks.js` | Global **`react-toastify`** notifications (`toast.success`, `toast.error`, `toast.info`, `toast.warning`) automatically synced with Light/Dark mode. |
| `src/components/Layout.jsx` | Sidebar navigation (filtered by user role), sticky top header, and lazy-loaded page outlet. |
| `src/components/NotificationBell.jsx` | Header notification bell with visibility-aware polling and one-click Manager/Admin approvals. |
| `src/components/InvoicePreviewModal.jsx` | Reusable printable GST Tax Invoice modal shared by Sales and Purchases pages. |
| `src/components/PendingActionsCard.jsx` | Live "Pending Actions Required" card displayed on every user's Dashboard. |
| `src/components/Modal.jsx` & `StatusBadge.jsx` | Reusable accessible dialog modal and color-coded workflow status badges. |

---

## 3. Pages Map (`src/pages/`)

| Page | Route | Primary Users |
| :--- | :--- | :--- |
| `DashboardPage.jsx` | `/` | All roles (KPIs + role-scoped Pending Actions) |
| `MasterDataPage.jsx` | `/master-data` | Products, Raw Materials, Categories, Units, Customers, Suppliers, Employees |
| `InventoryPage.jsx` | `/inventory` | Live Stock, Out of Stock (for Sales), Low Stock Alerts, Stock Ledger, Warehouses |
| `BomPage.jsx` | `/bom` | Bill of Materials recipes & raw material requirement calculator |
| `SalesPage.jsx` | `/sales` | Sales Orders (locked price/GST), Stage 1 Stock Review, Stage 5 Dispatch Approval, Invoices |
| `ProductionPage.jsx` | `/production` | Raw material check & reservation, Start Production, consumption, submit to QA |
| `QaInspectionPage.jsx` | `/qa` | QA Team post-production inspection gate (Pass to Warehouse / Fail for Rework) |
| `PurchasesPage.jsx` | `/purchases` | Purchase Requisitions (PR), Purchase Orders (PO), Quality-Inspected GRN, Warehouse Dispatch Orders |
| `ReportsPage.jsx` | `/reports` | Analytical reports, approval history, audit logs, CSV export |
| `UsersPage.jsx` | `/users` | Admin user & role management |
| `SettingsPage.jsx` | `/settings` | Theme toggle (Admin/Manager) + Company Identity & Brand (Admin only) |

---

## 4. State & Performance Helpers

- **`src/services/httpClient.js`** — Smart GET cache + in-flight request deduplication + automatic JWT header & 401 logout handling.
- **`src/utils/statePatch.js`** — `useDebouncedValue(search, 250)` (prevents API spam while typing), `patchPageRow()`, `removePageRow()`, and `patchArrayRow()` (updates only the changed row in memory).
- **`src/store/`** — Redux Toolkit slices for `auth`, `settings`, `notifications`, and `ui`.

---

## 5. Running & Building

- **Dev server:** `npm run dev` → opens on `http://localhost:5173`
- **Production build:** `npm run build`
