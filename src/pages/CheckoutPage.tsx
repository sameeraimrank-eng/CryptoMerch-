import { useState, type FormEvent } from 'react';
import { CheckCircle2, Truck } from 'lucide-react';
import { apiFetch, formatPkr } from '../lib/api';
import type { CartItem, Order, User } from '../types';
import type { RoutePath } from '../components/Navbar';

interface CheckoutPageProps {
  user: User | null;
  items: CartItem[];
  onOrderSuccess: () => Promise<void>;
  onNavigate: (path: RoutePath) => void;
}

export function CheckoutPage({ user, items, onOrderSuccess, onNavigate }: CheckoutPageProps) {
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Karachi');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">Sign In Required for Checkout</h1>
        <p className="mt-2 text-sm text-slate-600">
          Create a customer account or sign in so you can track your Cash on Delivery orders.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/auth')}
          className="mt-6 rounded-lg bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 cursor-pointer"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-slate-200 bg-white p-8">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="h-7 w-7 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Order {confirmedOrder.order_code} Confirmed
              </h1>
              <p className="text-sm text-slate-600">
                Preparing Shipment · Cash on Delivery ({formatPkr(confirmedOrder.total_amount)})
              </p>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-y border-slate-200 py-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Recipient</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{confirmedOrder.full_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Phone</dt>
              <dd className="mt-0.5 font-mono text-slate-900">{confirmedOrder.phone}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">Delivery Address</dt>
              <dd className="mt-0.5 text-slate-900">
                {confirmedOrder.address}, {confirmedOrder.city}
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            <h2 className="text-sm font-semibold text-slate-900">Ordered Items</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {confirmedOrder.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-slate-700">
                    <span className="font-mono font-semibold text-slate-900">{item.coin_symbol}</span> ·{' '}
                    {item.product_name} × {item.quantity}
                  </span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatPkr(item.subtotal)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/my-orders')}
              className="rounded-lg bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 cursor-pointer"
            >
              View My Orders
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  const grandTotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: Order }>('/api/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          phone,
          address,
          city,
        }),
      });
      await onOrderSuccess();
      setConfirmedOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">No Items to Checkout</h1>
        <p className="mt-2 text-sm text-slate-600">Add merchandise to your cart before placing a COD order.</p>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="mt-6 rounded-lg bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          Go to Shop
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-slate-900">Cash on Delivery Checkout</h1>
      <p className="mt-1 text-sm text-slate-600">
        Stock is reserved atomically and deducted immediately when your order is placed.
      </p>

      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7"
        >
          <h2 className="font-display text-lg font-bold text-slate-900">Delivery Details</h2>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          <div>
            <label htmlFor="cod-name" className="block text-xs font-medium text-slate-700">
              Full Name
            </label>
            <input
              id="cod-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Bilal Ahmed"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cod-phone" className="block text-xs font-medium text-slate-700">
                Phone Number
              </label>
              <input
                id="cod-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cod-city" className="block text-xs font-medium text-slate-700">
                City
              </label>
              <input
                id="cod-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Karachi, Lahore, Islamabad..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cod-address" className="block text-xs font-medium text-slate-700">
              Complete Address
            </label>
            <textarea
              id="cod-address"
              required
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/Apartment number, street, sector or block"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <Truck className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-slate-900">Payment Method: Cash on Delivery (COD)</p>
              <p className="text-xs text-slate-500">Pay the courier in PKR upon parcel arrival. Free nationwide shipping.</p>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#F7931A] px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-[#e8840e] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Confirming Order...' : `Confirm COD Order (${formatPkr(grandTotal)})`}
          </button>
        </form>

        <aside className="rounded-xl border border-slate-200 bg-slate-50 p-6 lg:col-span-5">
          <h2 className="font-display text-lg font-bold text-slate-900">Cart Summary</h2>
          <ul className="mt-4 divide-y divide-slate-200">
            {items.map((item) => (
              <li key={item.product_id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-slate-900">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    {item.coin_symbol} · {item.size} × {item.quantity}
                  </p>
                </div>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatPkr(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4">
            <span className="font-display text-base font-bold text-slate-900">Total Payable (COD)</span>
            <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">{formatPkr(grandTotal)}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
