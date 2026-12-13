import { useEffect, useState } from 'react';
import { ArrowLeft, Minus, Plus, ShoppingBag, Truck } from 'lucide-react';
import { apiFetch, formatPkr } from '../lib/api';
import { ProductCard } from '../components/ProductCard';
import { ProductVisual } from '../components/ProductVisual';
import type { Product } from '../types';
import type { RoutePath } from '../components/Navbar';

interface ProductDetailPageProps {
  productId: number;
  onNavigate: (path: RoutePath) => void;
  onViewProduct: (id: number) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
}

export function ProductDetailPage({
  productId,
  onNavigate,
  onViewProduct,
  onAddToCart,
}: ProductDetailPageProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setQuantity(1);

    apiFetch<{ product: Product; related: Product[] }>(`/api/products/${productId}`)
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        setRelated(res.related);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load product.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [productId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="aspect-[4/3] animate-pulse rounded-xl bg-slate-100 lg:col-span-7" />
          <div className="h-96 animate-pulse rounded-xl bg-slate-100 lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <p className="font-display text-xl font-bold text-slate-900">{error ?? 'Product not found'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B1220] px-4 py-2 text-sm font-medium text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Shop</span>
        </button>
      </div>
    );
  }

  const outOfStock = product.stock <= 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate('/shop')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Shop</span>
      </button>

      {/* Contiguous Purchase Module */}
      <div className="mt-6 grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
            <ProductVisual
              imageUrl={product.image_url}
              name={product.name}
              coinSymbol={product.coin_symbol}
              categoryName={product.category_name}
              className="h-full w-full"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="font-mono font-bold" style={{ color: product.coin_accent }}>
              {product.coin_symbol} ({product.coin_name})
            </span>
            <span aria-hidden="true">·</span>
            <span>{product.category_name}</span>
          </div>

          <h1 className="mt-2 font-display text-2xl font-bold text-slate-900 sm:text-3xl">{product.name}</h1>

          <div className="mt-4 flex items-baseline justify-between border-b border-slate-100 pb-4">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {formatPkr(product.price)}
            </span>
            <span
              className={`text-sm font-semibold ${
                outOfStock ? 'text-red-600' : product.stock <= 5 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {outOfStock ? 'Out of Stock' : `${product.stock} units available`}
            </span>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-600">{product.description}</p>

          <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-slate-100 py-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Size</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{product.size}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Colour</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{product.colour}</dd>
            </div>
          </dl>

          {/* Quantity & Add to Cart */}
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Quantity</span>
              <div className="inline-flex items-center rounded-lg border border-slate-200">
                <button
                  type="button"
                  disabled={outOfStock || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="p-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-12 text-center font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {outOfStock ? 0 : quantity}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || quantity >= product.stock}
                  onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                  aria-label="Increase quantity"
                  className="p-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={outOfStock}
              onClick={() => onAddToCart(product, quantity)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B1220] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>{outOfStock ? 'Currently Out of Stock' : 'Add to Cart'}</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Truck className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>Pay via Cash on Delivery (COD) anywhere in Pakistan.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Related Items */}
      {related.length > 0 && (
        <section className="mt-16 border-t border-slate-200 pt-10">
          <h2 className="font-display text-xl font-bold text-slate-900">More from the Collection</h2>
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                onViewProduct={onViewProduct}
                onAddToCart={(p) => onAddToCart(p, 1)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
