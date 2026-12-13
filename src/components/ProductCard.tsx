import { ShoppingBag } from 'lucide-react';
import { formatPkr } from '../lib/api';
import type { Product } from '../types';
import { ProductVisual } from './ProductVisual';

interface ProductCardProps {
  product: Product;
  onViewProduct: (productId: number) => void;
  onAddToCart: (product: Product) => void;
}

export function ProductCard({ product, onViewProduct, onAddToCart }: ProductCardProps) {
  const outOfStock = product.stock <= 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => onViewProduct(product.id)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <ProductVisual
          imageUrl={product.image_url}
          name={product.name}
          coinSymbol={product.coin_symbol}
          categoryName={product.category_name}
          className="h-full w-full"
        />
      </button>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          {/* Clean unboxed metadata line (Zero-Pill Discipline) */}
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <div className="flex items-center gap-1.5 truncate">
              <span className="font-mono font-semibold" style={{ color: product.coin_accent }}>
                {product.coin_symbol}
              </span>
              <span aria-hidden="true">·</span>
              <span>{product.category_name}</span>
              <span aria-hidden="true">·</span>
              <span>{product.size}</span>
            </div>
            <span
              className={`shrink-0 font-medium ${
                outOfStock ? 'text-red-600' : product.stock <= 5 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {outOfStock ? 'Out of stock' : `${product.stock} in stock`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onViewProduct(product.id)}
            className="mt-2 block text-left font-display text-base font-semibold leading-snug text-slate-900 hover:text-blue-600 transition-colors cursor-pointer"
          >
            {product.name}
          </button>
          <p className="mt-1 text-xs text-slate-500">{product.colour}</p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="font-mono text-[15px] font-semibold text-slate-900 tabular-nums">
            {formatPkr(product.price)}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onViewProduct(product.id)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Details
            </button>
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => onAddToCart(product)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1220] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{outOfStock ? 'Sold Out' : 'Add'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
