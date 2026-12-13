import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { formatPkr } from '../lib/api';
import { ProductVisual } from '../components/ProductVisual';
import type { CartItem, User } from '../types';
import type { RoutePath } from '../components/Navbar';

interface CartPageProps {
  items: CartItem[];
  user: User | null;
  onUpdateQuantity: (productId: number, quantity: number) => void;
  onRemoveItem: (productId: number) => void;
  onNavigate: (path: RoutePath) => void;
}

export function CartPage({ items, user, onUpdateQuantity, onRemoveItem, onNavigate }: CartPageProps) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <ShoppingBag className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900">Your Shopping Cart is Empty</h1>
        <p className="mt-2 text-sm text-slate-600">
          Browse our Bitcoin, Ethereum, Solana, Dogecoin, and Web3 collections to add items.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 cursor-pointer"
        >
          <span>Explore Shop</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-slate-900">Shopping Cart</h1>
      <p className="mt-1 text-sm text-slate-600">Review quantities against live stock before Cash on Delivery checkout.</p>

      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white lg:col-span-8">
          {items.map((item) => (
            <div key={item.product_id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  <ProductVisual
                    imageUrl={item.image_url}
                    name={item.name}
                    coinSymbol={item.coin_symbol}
                    categoryName={item.category_name}
                    className="h-full w-full"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span className="font-mono font-semibold" style={{ color: item.coin_accent }}>
                      {item.coin_symbol}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.size}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.colour}</span>
                  </div>
                  <h2 className="mt-1 font-display text-base font-semibold text-slate-900">{item.name}</h2>
                  <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
                    {formatPkr(item.price)} each · {item.stock} available
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-5 sm:justify-end">
                <div className="inline-flex items-center rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.product_id, item.quantity - 1)}
                    aria-label={`Decrease quantity for ${item.name}`}
                    className="p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    disabled={item.quantity >= item.stock}
                    onClick={() => onUpdateQuantity(item.product_id, item.quantity + 1)}
                    aria-label={`Increase quantity for ${item.name}`}
                    className="p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <span className="w-28 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatPkr(item.price * item.quantity)}
                </span>

                <button
                  type="button"
                  onClick={() => onRemoveItem(item.product_id)}
                  aria-label={`Remove ${item.name}`}
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <aside className="rounded-xl border border-slate-200 bg-slate-50 p-6 lg:col-span-4">
          <h2 className="font-display text-lg font-bold text-slate-900">Order Summary</h2>
          <dl className="mt-4 space-y-3 border-b border-slate-200 pb-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Subtotal</dt>
              <dd className="font-mono font-medium text-slate-900 tabular-nums">{formatPkr(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Shipping (COD)</dt>
              <dd className="font-medium text-emerald-700">Free</dd>
            </div>
          </dl>
          <div className="mt-4 flex items-center justify-between">
            <span className="font-display text-base font-bold text-slate-900">Grand Total</span>
            <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">{formatPkr(subtotal)}</span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(user ? '/checkout' : '/auth')}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B1220] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-600 cursor-pointer"
          >
            <span>{user ? 'Proceed to COD Checkout' : 'Sign In to Checkout'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <p className="mt-3 text-center text-xs text-slate-500">
            Payment Method: Cash on Delivery (COD)
          </p>
        </aside>
      </div>
    </div>
  );
}
