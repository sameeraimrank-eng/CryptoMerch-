import type { RoutePath } from './Navbar';

interface FooterProps {
  onNavigate: (path: RoutePath) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-slate-200 bg-[#0B1220] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <p className="font-display text-lg font-bold text-white">CryptoMerch</p>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-400">
              Heavyweight crypto streetwear and stoneware desk gear built for builders, traders, and open-network communities across Pakistan.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Storefront</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <button type="button" onClick={() => onNavigate('/shop')} className="hover:text-white cursor-pointer">
                  All Merchandise
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/cart')} className="hover:text-white cursor-pointer">
                  Shopping Cart
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/my-orders')} className="hover:text-white cursor-pointer">
                  Track My Orders
                </button>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Operations & Analytics</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <button type="button" onClick={() => onNavigate('/analytics-demo')} className="hover:text-white cursor-pointer">
                  Sales & Coin Analytics Demo
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/admin-dashboard')} className="hover:text-white cursor-pointer">
                  Admin Console
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/auth')} className="hover:text-white cursor-pointer">
                  Customer Sign In / Register
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-800 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} CryptoMerch Store. Cash on Delivery across Pakistan.</p>
          <p>Prices listed in PKR · Local SQLite Inventory</p>
        </div>
      </div>
    </footer>
  );
}
