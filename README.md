# CryptoMerch — Crypto Merchandise Store & Sales Analytics Dashboard

[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore_%26_Auth-FFCA28?style=flat-square&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Chart.js](https://img.shields.io/badge/Chart.js-v4-FF6384?style=flat-square&logo=chartdotjs&logoColor=white)](https://www.chartjs.org/)
[![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.app)

- **Live Demo:** [https://vercel.app](https://vercel.app)
- **GitHub Repository:** [https://github.com](https://github.com)

---

## Project Overview & Problem Statement

Cryptocurrency market rallies ("Bull Runs") consistently trigger surges in community engagement, social buzz, and demand for crypto-themed apparel and collectibles. Standard e-commerce storefronts display static sales figures without connecting store performance to real-time market momentum.

**CryptoMerch** bridges direct-to-consumer e-commerce with live cryptocurrency market intelligence. Built on a serverless React + Firebase architecture, it combines a PKR-priced merchandise storefront, atomic Cash on Delivery (COD) checkout, and an interactive **Sales & Coin-Market Correlation Dashboard** powered by Chart.js and live CoinGecko market feeds.

> **Disclaimer:** *Note: Store sales and historical coin trend figures use Demo / Simulated Sales Data for educational and analytical demonstration, paired with live market prices from CoinGecko.*

---

## Key Features

### 1. Customer Storefront
- **Curated Crypto Apparel & Gear:** Browse Hoodies, T-Shirts, and Mugs across five coin themes: **Bitcoin (`BTC`)**, **Ethereum (`ETH`)**, **Solana (`SOL`)**, **Dogecoin (`DOGE`)**, and **Web3 (`WEB3`)**.
- **Multi-Filter Catalog:** Filter products by Coin Theme, Category, Size (`XS`, `S`, `M`, `L`, `XL`, `One Size`), Colour, and PKR Price range, with dedicated product detail views.
- **Persistent Shopping Cart:** Seamless guest-to-authenticated cart synchronization stored per user in Firestore (`carts/{uid}`).
- **Cash on Delivery (COD) Checkout:** Atomic Firestore transactions validate available inventory, deduct product stock in real time, create customer order records, and mirror PII-free metrics for analytics.
- **Customer Order Tracking:** Track active and past orders (`Pending`, `Shipped`, `Delivered`, `Cancelled`) with item breakdowns and order codes.

### 2. Sales Analytics Dashboard (`/analytics-demo`)
- **Live CoinGecko Market Ticker:** Fetches real-time USD prices and 24-hour percentage changes from the CoinGecko Public REST API every 60 seconds, with automatic fallback to simulated market rates if offline or rate-limited.
- **Market-to-Merch Insight Banner:** Plain-English insight summary highlighting top-moving coins and merchandise demand trends.
- **Interactive Filters:** Filter analytics using Coin Filter Pills (`All Coins`, `BTC`, `ETH`, `SOL`, `DOGE`, `WEB3`) and custom `From` / `To` date ranges.
- **4 Dynamic KPI Cards:** Total Revenue (PKR), Total Orders, Average Order Value (PKR), and Top Performing Coin Merch (units + revenue).
- **6 Interactive Chart.js Visualizations:**
  1. **Coin Price Change % vs. Merch Sales Growth %** (Dual-axis bar + line comparison chart)
  2. **Top Performing Coin Merch** (PKR revenue & units sold ranking)
  3. **Revenue Per Day (PKR)** (Daily sales trend line/area chart)
  4. **Category Wise Revenue** (Hoodies, T-Shirts, and Mugs share)
  5. **Sales By Size** (Units sold across `XS`, `S`, `M`, `L`, `XL`, and `One Size`)
  6. **Order Status Breakdown** (`Pending`, `Shipped`, `Delivered`, and `Cancelled` counts)

### 3. Admin Console (`/admin`)
- **Role-Based Google Sign-In Authentication:** Enforced via Firebase Authentication and `firestore.rules` admin verification.
- **Catalog Management:** Create, update, and delete Products, Categories, and Coin Themes.
- **Order Status Management:** Update order lifecycle statuses (`Pending` → `Shipped` → `Delivered` or `Cancelled`) with automatic one-time stock restoration when an order is cancelled.
- **Bull Run Simulator:** One-click **"Simulate New Bull Run Order"** control to generate realistic demo orders and watch dashboard KPIs and charts update live.
- **Automatic First-Run Seeding:** When an authorized admin signs in against an empty Firestore catalog, initial categories, coin themes, 12 products, 30-day coin trend points, and simulated demo orders are seeded automatically.

---

## Tech Stack & Serverless Architecture

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React |
| **Data Visualization** | Chart.js v4 (`chart.js/auto`) |
| **Database** | Firebase Firestore (Serverless NoSQL Cloud Database with `firestore.rules`) |
| **Authentication** | Firebase Authentication (Google Sign-In via `signInWithPopup`) |
| **External Market API** | CoinGecko Public REST API (`/api/v3/simple/price`) |
| **Deployment** | Vercel (Static SPA hosting with `vercel.json` route rewrites) |

### Architecture Highlights
- **Zero-Backend Client Architecture:** All storefront, cart, checkout, order tracking, admin CRUD, and analytics queries run directly from the React client against Cloud Firestore using the Firebase Web SDK (`firebase/app`, `firebase/firestore`, `firebase/auth`).
- **PII Isolation (`orders` vs. `order_metrics`):** Full shipping details (`fullName`, `phone`, `address`, `city`) live strictly in `orders/{orderId}` and are readable only by the order owner or an admin. Anonymized, PII-free summaries are atomically mirrored into `order_metrics/{orderId}` inside checkout transactions so public visitors can explore the Analytics Dashboard without exposing customer PII.

---

## Database Collections Overview

| Collection | Purpose |
| :--- | :--- |
| `products` | Merch catalog items (title, coin theme, category, PKR price, stock, size, colour, image URL, featured flag). |
| `categories` | Product categories (`Hoodie`, `T-Shirt`, `Mug`). |
| `coin_themes` | Supported cryptocurrency themes (`BTC`, `ETH`, `SOL`, `DOGE`, `WEB3`) and brand accent hex colors. |
| `coin_trends` | Simulated 30-day coin price-change percentage series used for historical market correlation charts. |
| `carts` | Per-user shopping cart items (`carts/{uid}`) synced across sessions. |
| `orders` | Customer COD orders containing shipping PII, itemized totals, and fulfillment status. |
| `order_metrics` | PII-free order aggregates mirrored atomically from `orders` for public Chart.js analytics. |
| `users` & `admins` | Registered user profiles (`users/{uid}`) and trusted administrator UID markers (`admins/{uid}`). |

---

## Project Structure

```text
├── firebase-applet-config.json   # Firebase project & Firestore database config
├── firebase-blueprint.json       # Firestore entities & schema definitions
├── firestore.rules               # Role-based Firestore security rules
├── vercel.json                   # SPA fallback rewrites for Vercel deployment
├── vite.config.ts                # Vite 8 build config + static asset copy plugin
└── src/
    ├── assets/                   # Product & hero visual assets
    ├── components/
    │   ├── AnalyticsSection.tsx  # CoinGecko ticker, KPIs & 6 Chart.js dashboards
    │   ├── ErrorBoundary.tsx     # React error boundary for Firestore/UI errors
    │   ├── Footer.tsx
    │   ├── Navbar.tsx
    │   ├── ProductCard.tsx
    │   └── ProductVisual.tsx
    ├── lib/
    │   ├── api.ts                # Client data facade & PKR formatting helpers
    │   ├── firebase.ts           # Firebase app, Auth & named Firestore initialization
    │   └── firebaseStore.ts      # Firestore queries, atomic COD checkout & seeding
    ├── pages/
    │   ├── AdminDashboardPage.tsx
    │   ├── AuthPage.tsx
    │   ├── CartPage.tsx
    │   ├── CheckoutPage.tsx
    │   ├── HomePage.tsx
    │   ├── MyOrdersPage.tsx
    │   ├── ProductDetailPage.tsx
    │   └── ShopPage.tsx
    ├── App.tsx                   # Client-side routing & auth state subscription
    ├── main.tsx
    └── types.ts
```

---

## Local Setup & Installation

### Prerequisites
- **Node.js** `v20+` and **npm** (or **Bun**)
- A **Firebase** project with **Cloud Firestore** and **Authentication (Google Sign-In provider)** enabled

### Step-by-Step Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/<your-username>/cryptomerch.git
   cd cryptomerch
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Verify Firebase Configuration**
   Ensure `firebase-applet-config.json` in the project root contains your Firebase project credentials (`apiKey`, `authDomain`, `projectId`, `appId`, and `firestoreDatabaseId`) and deploy `firestore.rules` to your Firebase project.

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

5. **Build & Type-Check for Production**
   ```bash
   npm run lint
   npm run build
   ```
   The production bundle will be generated in `dist/`, ready to deploy to **Vercel**.
