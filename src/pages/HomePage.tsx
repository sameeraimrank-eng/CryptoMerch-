import { ArrowRight } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import type { CoinTheme, Product } from '../types';
import type { RoutePath } from '../components/Navbar';

interface HomePageProps {
  products: Product[];
  coinThemes: CoinTheme[];
  loading: boolean;
  onNavigate: (path: RoutePath) => void;
  onSelectCoinCollection: (symbol: string) => void;
  onViewProduct: (productId: number) => void;
  onAddToCart: (product: Product) => void;
}

const COIN_DESCRIPTIONS: Record<string, string> = {
  BTC: 'Sound money essentials & heavyweight fleece',
  ETH: 'Programmable blockspace apparel & gear',
  SOL: 'High-throughput velocity streetwear',
  DOGE: 'Community-first organic cotton staples',
  WEB3: 'Builder deskware & node operator kits',
};

export function HomePage({
  products,
  coinThemes,
  loading,
  onNavigate,
  onSelectCoinCollection,
  onViewProduct,
  onAddToCart,
}: HomePageProps) {
  const featured = products.filter((p) => p.is_featured === 1).slice(0, 6);
  const displayProducts = featured.length > 0 ? featured : products.slice(0, 6);

  return (
    <div>
      {/* 1. Storefront Hero Split */}
      <section className="bg-[#0B1220] text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold tracking-wide text-[#F7931A]">
              CryptoMerch Apparel &amp; Deskware
            </p>
            <h1 className="mt-3 max-w-xl font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-white [text-wrap:balance]">
              Wear the Future of Finance
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-300">
              Premium Hoodies, T-Shirts &amp; Mugs for the Crypto Community. Crafted in heavyweight organic cotton with Cash on Delivery nationwide.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/shop')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#F7931A] px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-[#e8840e] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Shop Now</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/analytics-demo')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>View Analytics Demo</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 sm:h-96 lg:h-full lg:min-h-[380px]">
              <img
                src="/src/assets/images/hero_cryptomerch_streetwear_1797104685342.jpg"
                alt="CryptoMerch heavyweight Bitcoin obsidian hoodie and ceramic desk mug on concrete studio plinth"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Featured Coin Collections Strip */}
      <section className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Featured Coin Collections</h2>
              <p className="mt-1 text-sm text-slate-600">Select a network theme to filter the catalog.</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="text-sm font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse All
            </button>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {coinThemes.map((coin) => (
              <button
                key={coin.id}
                type="button"
                onClick={() => onSelectCoinCollection(coin.symbol)}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm cursor-pointer"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono text-sm font-bold" style={{ color: coin.accent_hex }}>
                    {coin.symbol}
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </div>
                <span className="mt-2 font-display text-base font-semibold text-slate-900">{coin.name}</span>
                <span className="mt-1 text-xs leading-snug text-slate-500">
                  {COIN_DESCRIPTIONS[coin.symbol] ?? 'Curated crypto merchandise'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Featured Crypto Merch & Bull Run Best Sellers */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Featured Merch &amp; Bull Run Best Sellers
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Heavyweight hoodies, architectural tees, and kiln-fired stoneware mugs ready for COD dispatch.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View Full Catalog</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-96 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
              ))}
            </div>
          ) : displayProducts.length === 0 ? (
            <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
              <p className="text-sm font-medium text-slate-800">
                Firestore catalog is not initialized yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sign in with your administrator Google account to automatically seed the initial crypto merch catalog, coin trends, and simulated orders.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/auth')}
                className="mt-4 rounded-lg bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 cursor-pointer"
              >
                Sign In to Initialize Store
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {displayProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onViewProduct={onViewProduct}
                  onAddToCart={onAddToCart}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
