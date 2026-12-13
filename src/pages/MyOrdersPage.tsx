import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';
import { formatOrderDate, formatPkr, getMyOrders } from '../lib/api';
import type { Order, OrderStatus, User } from '../types';
import type { RoutePath } from '../components/Navbar';

interface MyOrdersPageProps {
  user: User | null;
  onNavigate: (path: RoutePath) => void;
}

function StatusDisplay({ status }: { status: OrderStatus }) {
  const config: Record<OrderStatus, { color: string; Icon: typeof Clock }> = {
    Pending: { color: 'text-amber-700', Icon: Clock },
    Shipped: { color: 'text-blue-700', Icon: Truck },
    Delivered: { color: 'text-emerald-700', Icon: PackageCheck },
    Cancelled: { color: 'text-red-700', Icon: XCircle },
  };
  const { color, Icon } = config[status] ?? config.Pending;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${color}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function MyOrdersPage({ user, onNavigate }: MyOrdersPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    setError(null);
    getMyOrders()
      .then((res) => {
        if (active) setOrders(Array.isArray(res?.orders) ? res.orders : []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">Sign In to Track Your Orders</h1>
        <p className="mt-2 text-sm text-slate-600">
          View order statuses, Cash on Delivery totals, and delivery details in your account.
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

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="font-display text-3xl font-bold text-slate-900">My Orders</h1>
        <p className="mt-1 text-sm text-slate-600">
          Signed in as <span className="font-medium text-slate-900">{user.full_name}</span> ({user.email})
        </p>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      {loading ? (
        <div className="mt-6 space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-40 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-12 text-center">
          <CheckCircle2 className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-3 font-display text-lg font-semibold text-slate-900">No Orders Placed Yet</p>
          <p className="mt-1 text-sm text-slate-600">Your Cash on Delivery orders will appear here after checkout.</p>
          <button
            type="button"
            onClick={() => onNavigate('/shop')}
            className="mt-5 rounded-lg bg-[#0B1220] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 cursor-pointer"
          >
            Browse CryptoMerch
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {orders.map((order) => (
            <div key={order.id} className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-mono font-bold text-slate-900">{order.order_code}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-slate-500">{formatOrderDate(order.created_at)}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-slate-600">{order.payment_method}</span>
                </div>
                <div className="flex items-center gap-5">
                  <StatusDisplay status={order.status} />
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {formatPkr(order.total_amount)}
                  </span>
                </div>
              </div>

              <div className="mt-4 divide-y divide-slate-100">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2 text-sm">
                    <span className="text-slate-700">
                      <span className="font-mono font-semibold text-slate-900">{item.coin_symbol}</span> ·{' '}
                      {item.product_name} ({item.size}) × {item.quantity}
                    </span>
                    <span className="font-mono text-slate-800 tabular-nums">{formatPkr(item.subtotal)}</span>
                  </div>
                ))}
              </div>

              <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                Deliver to: {order.full_name} · {order.phone} · {order.address}, {order.city}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
