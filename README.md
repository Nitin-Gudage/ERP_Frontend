# ForgeERP — Manufacturing ERP Frontend (React JS + Tailwind CSS)

A modern JavaScript (non-TypeScript) React + Tailwind CSS frontend built specifically for the Spring Boot Manufacturing ERP Backend (`../ERP_Project`).

## Tech Stack
- **React 19** (JavaScript / `.jsx` & `.js`)
- **Vite 6**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **React Router v7**
- **Axios** (JWT Bearer interceptor + automatic session expiry handling)
- **Lucide React** icons

## Modules Covered
- **Authentication & Profile**: JWT login, forgot/reset password, token-versioning logout, change password
- **Executive Dashboard**: Inventory valuation, operational queues, master data counters, and low-stock alert table
- **Master Data**: Paginated CRUD with search, filtering, and soft delete for Products, Categories, Units, Customers, Suppliers, and Employees
- **Inventory & Warehouses**: Multi-warehouse stock levels, low stock alerts, stock adjustments, deadlock-safe warehouse transfers, immutable stock transaction ledger, and warehouse management
- **Bill of Materials (BOM)**: Multi-component recipes, wastage %, versioning, activation, and material requirement calculator
- **Purchases & GRN**: Purchase order lifecycle (`DRAFT → PENDING → APPROVED → PARTIALLY_RECEIVED → RECEIVED`), idempotent partial/full goods receiving, and GRN history
- **Production Management**: Active BOM auto-loading, shortage visibility, approve, material issuance, start, actual material consumption tracking, batch completion (accepted vs rejected), and status history timeline
- **Sales & Delivery**: Customer orders, atomic finished-goods reservation on confirm, reservation release on cancel, partial/full deliveries, and delivery history
- **Analytical Reports**: All 9 ERP reports with date-range filtering and one-click CSV export
- **Admin User Management**: User registration, role assignment (`ADMIN`, `MANAGER`, `SALES`, `PRODUCTION`, `WAREHOUSE`), and account deactivation

## Running Locally

1. Ensure the Spring Boot backend in `../ERP_Project` is running on `http://localhost:8080`.
2. Install dependencies and start the Vite dev server:

```powershell
cd C:\Users\Nitin\Documents\ERP_Frontend
npm install
npm run dev
```

3. Open `http://localhost:5173` in your browser and sign in with the development Admin account (`admin` / `Admin@123`).

## Environment Variables (`.env`)
```env
VITE_API_BASE_URL=http://localhost:8080/api/v1
```
