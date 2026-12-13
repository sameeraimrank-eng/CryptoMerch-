import { useEffect, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ProductCard } from '../components/ProductCard';
import type { Category, CoinTheme, Product } from '../types';

export interface ShopFilters {
  q: string;
  coin: string;
  category: string;
  size: string;
  colour: string;
  minPrice: string;
  maxPrice: string;
}

interface ShopPageProps {
  filters: ShopFilters;
  categories: Category[];
  coinThemes: CoinTheme[];
  colours: string[];
  sizes: string[];
  onChangeFilters: (next: ShopFilters) => void;
  onViewProduct: (productId: number) => void;
  onAddToCart: (product: Product) => void;
}

export function ShopPage({
  filters,
  categories,
  coinThemes,
  colours,
  sizes,
  onChangeFilters,
  onViewProduct,
  onAddToCart,
}: ShopPageProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (filters.q.trim()) params.set('q', filters.q.trim());
    if (filters.coin !== 'ALL') params.set('coin', filters.coin);
    if (filters.category !== 'ALL') params.set('category', filters.category);
    if (filters.size !== 'ALL') params.set('size', filters.size);
    if (filters.colour !== 'ALL') params.set('colour', filters.colour);
    if (filters.minPrice.trim()) params.set('min_price', filters.minPrice.trim());
    if (filters.maxPrice.trim()) params.set('max_price', filters.maxPrice.trim());

    setLoading(true);
    setError(null);
    apiFetch<{ products: Product[] }>(`/api/products?${params.toString()}`)
      .then((res) => {
        if (active) setProducts(res.products);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load products.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters]);

  const resetFilters = () => {
    onChangeFilters({
      q: '',
      coin: 'ALL',
      category: 'ALL',
      size: 'ALL',
      colour: 'ALL',
      minPrice: '',
      maxPrice: '',
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">Shop CryptoMerch</h1>
          <p className="mt-1 text-sm text-slate-600">
            Filter apparel and accessories by cryptocurrency, category, size, colour, or PKR budget.
          </p>
        </div>
        <p className="font-mono text-xs text-slate-500 tabular-nums">
          {loading ? 'Loading catalog...' : `${products.length} product${products.length === 1 ? '' : 's'} shown`}
        </p>
      </div>

      {/* Filter Bar */}
      <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          {/* Search Input */}
          <div className="md:col-span-5">
            <label htmlFor="shop-search" className="block text-xs font-medium text-slate-600">
              Search Merchandise
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="shop-search"
                type="search"
                value={filters.q}
                onChange={(e) => onChangeFilters({ ...filters, q: e.target.value })}
                placeholder="Search hoodies, Bitcoin, mugs..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Colour Select */}
          <div className="md:col-span-3">
            <label htmlFor="shop-colour" className="block text-xs font-medium text-slate-600">
              Colour
            </label>
            <select
              id="shop-colour"
              value={filters.colour}
              onChange={(e) => onChangeFilters({ ...filters, colour: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Colours</option>
              {colours.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Min Price */}
          <div className="md:col-span-2">
            <label htmlFor="shop-min-price" className="block text-xs font-medium text-slate-600">
              Min Price (PKR)
            </label>
            <input
              id="shop-min-price"
              type="number"
              min={0}
              value={filters.minPrice}
              onChange={(e) => onChangeFilters({ ...filters, minPrice: e.target.value })}
              placeholder="0"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </div>

          {/* Max Price */}
          <div className="md:col-span-2">
            <label htmlFor="shop-max-price" className="block text-xs font-medium text-slate-600">
              Max Price (PKR)
            </label>
            <input
              id="shop-max-price"
              type="number"
              min={0}
              value={filters.maxPrice}
              onChange={(e) => onChangeFilters({ ...filters, maxPrice: e.target.value })}
              placeholder="15000"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Segmented Filter Controls (Buttons) */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* Coin Filter */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => onChangeFilters({ ...filters, coin: 'ALL' })}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filters.coin === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Coins
              </button>
              {coinThemes.map((coin) => (
                <button
                  key={coin.id}
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, coin: coin.symbol })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filters.coin === coin.symbol
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {coin.symbol}
                </button>
              ))}
            </div>

            {/* Category Filter */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => onChangeFilters({ ...filters, category: 'ALL' })}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filters.category === 'ALL'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, category: cat.name })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filters.category === cat.name
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Size Filter */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => onChangeFilters({ ...filters, size: 'ALL' })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filters.size === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Sizes
              </button>
              {sizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, size: sz })}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filters.size === sz ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Product Grid */}
      {error ? (
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>
      ) : loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-12 text-center">
          <p className="font-display text-lg font-semibold text-slate-900">No merchandise matched your filters</p>
          <p className="mt-1 text-sm text-slate-600">
            Try clearing your search term or widening the price and coin filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-lg bg-[#0B1220] px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 cursor-pointer"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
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
  );
}
