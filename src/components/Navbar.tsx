import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import type { User } from '../types';

export type RoutePath =
  | '/'
  | '/shop'
  | '/analytics-demo'
  | '/my-orders'
  | '/cart'
  | '/checkout'
  | '/auth'
  | '/admin-dashboard'
  | `/product/${number}`;

interface NavbarProps {
  currentPath: string;
  user: User | null;
  cartCount: number;
  onNavigate: (path: RoutePath) => void;
  onLogout: () => void;
}

export function Navbar({ currentPath, user, cartCount, onNavigate, onLogout }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (target: string) =>
    currentPath === target ? 'text-white underline underline-offset-8 decoration-[#F7931A] decoration-2' : 'text-slate-300 hover:text-white';

  const handleNav = (path: RoutePath) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#0B1220] text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7931A] rounded"
        >
          CryptoMerch
        </button>

        {/* Zone 2: 4–5 Clean Single-Line Nav Links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => handleNav('/')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${isActive('/')}`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNav('/shop')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${isActive('/shop')}`}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => handleNav('/analytics-demo')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${isActive('/analytics-demo')}`}
          >
            Analytics Demo
          </button>
          <button
            type="button"
            onClick={() => handleNav('/my-orders')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${isActive('/my-orders')}`}
          >
            My Orders
          </button>
          {user?.role === 'admin' ? (
            <button
              type="button"
              onClick={() => handleNav('/admin-dashboard')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${isActive('/admin-dashboard')}`}
            >
              Admin
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/auth')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${isActive('/auth')}`}
            >
              {user ? user.username : 'Sign In'}
            </button>
          )}
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Menu Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          {user && (
            <button
              type="button"
              onClick={onLogout}
              className="hidden lg:inline-flex text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer px-2 py-1"
            >
              Logout
            </button>
          )}
          <button
            type="button"
            onClick={() => handleNav('/cart')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F7931A] px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-[#e8840e] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span className="tabular-nums">Cart ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-slate-700 p-2 text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-800 bg-[#0B1220] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1 text-sm font-medium">
            <button type="button" onClick={() => handleNav('/')} className="py-2 text-left text-slate-200 hover:text-white">
              Home
            </button>
            <button type="button" onClick={() => handleNav('/shop')} className="py-2 text-left text-slate-200 hover:text-white">
              Shop
            </button>
            <button
              type="button"
              onClick={() => handleNav('/analytics-demo')}
              className="py-2 text-left text-slate-200 hover:text-white"
            >
              Analytics Demo
            </button>
            <button
              type="button"
              onClick={() => handleNav('/my-orders')}
              className="py-2 text-left text-slate-200 hover:text-white"
            >
              My Orders
            </button>
            <button
              type="button"
              onClick={() => handleNav('/admin-dashboard')}
              className="py-2 text-left text-slate-200 hover:text-white"
            >
              Admin Dashboard
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
                className="py-2 text-left text-amber-400 hover:text-amber-300"
              >
                Logout ({user.username})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('/auth')}
                className="py-2 text-left text-[#F7931A] hover:text-amber-300"
              >
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
