import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  addCartItem,
  getAuthMe,
  getCart,
  getCatalog,
  getProducts,
  logoutAccount,
  removeCartItem,
  subscribeAuth,
  syncCart,
  updateCartItem,
} from './lib/api';
import { Navbar, type RoutePath } from './components/Navbar';
import { Footer } from './components/Footer';
import { AnalyticsSection } from './components/AnalyticsSection';
import { HomePage } from './pages/HomePage';
import { ShopPage, type ShopFilters } from './pages/ShopPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { AuthPage } from './pages/AuthPage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import type { CartItem, Category, CoinTheme, Product, User } from './types';

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export default function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [user, setUser] = useState<User | null>(null);
  const [adminConfigured, setAdminConfigured] = useState(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [coinThemes, setCoinThemes] = useState<CoinTheme[]>([]);
  const [colours, setColours] = useState<string[]>([]);
  const [sizes, setSizes] = useState<string[]>([]);
  const [homeProducts, setHomeProducts] = useState<Product[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [shopFilters, setShopFilters] = useState<ShopFilters>({
    q: '',
    coin: 'ALL',
    category: 'ALL',
    size: 'ALL',
    colour: 'ALL',
    minPrice: '',
    maxPrice: '',
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const navigate = useCallback((nextPath: RoutePath) => {
    const clean = normalizePath(nextPath);
    if (window.location.pathname !== clean) {
      window.history.pushState(null, '', clean);
    }
    setPath(clean);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadCatalogAndHome = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const meRes = await getAuthMe();
      setUser(meRes?.user ?? null);
      setAdminConfigured(Boolean(meRes?.adminConfigured));

      const [catRes, prodRes] = await Promise.all([getCatalog(), getProducts()]);
      setCategories(Array.isArray(catRes?.categories) ? catRes.categories : []);
      setCoinThemes(Array.isArray(catRes?.coinThemes) ? catRes.coinThemes : []);
      setColours(Array.isArray(catRes?.colours) ? catRes.colours : []);
      setSizes(Array.isArray(catRes?.sizes) ? catRes.sizes : []);
      setHomeProducts(Array.isArray(prodRes?.products) ? prodRes.products : []);
      if (meRes?.user) {
        const cartRes = await getCart();
        setCartItems(Array.isArray(cartRes?.items) ? cartRes.items : []);
      }
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    loadCatalogAndHome().catch((err) => {
      console.error('Initialization failed:', err);
    });
    const unsubscribe = subscribeAuth((nextUser) => {
      setUser(nextUser);
    });
    return unsubscribe;
  }, [loadCatalogAndHome]);

  const refreshServerCart = useCallback(async () => {
    const res = await getCart();
    setCartItems(Array.isArray(res?.items) ? res.items : []);
  }, []);

  const handleAuthSuccess = async (authedUser: User) => {
    setUser(authedUser);
    setAdminConfigured(true);

    const guestItems = cartItems.map((i) => ({ product_id: i.product_id, quantity: i.quantity }));
    try {
      await loadCatalogAndHome();
      if (guestItems.length > 0) {
        const synced = await syncCart(guestItems);
        setCartItems(Array.isArray(synced?.items) ? synced.items : []);
      } else {
        await refreshServerCart();
      }
    } catch (err) {
      console.warn('Post-auth catalog/cart sync warning:', err);
    }

    if (authedUser.role === 'admin') {
      navigate('/admin-dashboard');
    } else {
      navigate(guestItems.length > 0 ? '/cart' : '/');
    }
  };

  const handleLogout = async () => {
    await logoutAccount();
    setUser(null);
    setCartItems([]);
    navigate('/');
    showToast('Signed out.');
  };

  const handleAddToCart = async (product: Product, quantity = 1) => {
    if (product.stock <= 0) return;

    if (user) {
      try {
        const res = await addCartItem(product.id, quantity);
        setCartItems(Array.isArray(res?.items) ? res.items : []);
        showToast(`Added ${product.name} to cart.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not add item.');
      }
      return;
    }

    setCartItems((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      const nextQty = Math.min(product.stock, (existing?.quantity ?? 0) + quantity);
      if (existing) {
        return prev.map((i) => (i.product_id === product.id ? { ...i, quantity: nextQty } : i));
      }
      return [
        ...prev,
        {
          product_id: product.id,
          quantity: nextQty,
          name: product.name,
          price: product.price,
          stock: product.stock,
          size: product.size,
          colour: product.colour,
          image_url: product.image_url,
          coin_symbol: product.coin_symbol,
          coin_name: product.coin_name,
          coin_accent: product.coin_accent,
          category_name: product.category_name,
        },
      ];
    });
    showToast(`Added ${product.name} to cart.`);
  };

  const handleUpdateCartQuantity = async (productId: number, quantity: number) => {
    if (user) {
      try {
        const res = await updateCartItem(productId, quantity);
        setCartItems(Array.isArray(res?.items) ? res.items : []);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update quantity.');
      }
      return;
    }

    setCartItems((prev) => {
      if (quantity <= 0) return prev.filter((i) => i.product_id !== productId);
      return prev.map((i) =>
        i.product_id === productId ? { ...i, quantity: Math.min(i.stock, quantity) } : i
      );
    });
  };

  const handleRemoveCartItem = async (productId: number) => {
    if (user) {
      const res = await removeCartItem(productId);
      setCartItems(Array.isArray(res?.items) ? res.items : []);
      return;
    }
    setCartItems((prev) => prev.filter((i) => i.product_id !== productId));
  };

  const handleSelectCoinCollection = (symbol: string) => {
    setShopFilters({
      q: '',
      coin: symbol,
      category: 'ALL',
      size: 'ALL',
      colour: 'ALL',
      minPrice: '',
      maxPrice: '',
    });
    navigate('/shop');
  };

  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);
  const productMatch = /^\/product\/(\d+)$/.exec(path);

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Navbar
        currentPath={path}
        user={user}
        cartCount={cartCount}
        onNavigate={navigate}
        onLogout={handleLogout}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border border-slate-800 bg-[#0B1220] px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-[#F7931A]" aria-hidden="true" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <main className="flex-1">
        {path === '/' && (
          <HomePage
            products={homeProducts}
            coinThemes={coinThemes}
            loading={loadingCatalog}
            onNavigate={navigate}
            onSelectCoinCollection={handleSelectCoinCollection}
            onViewProduct={(id) => navigate(`/product/${id}`)}
            onAddToCart={(p) => handleAddToCart(p, 1)}
          />
        )}

        {path === '/shop' && (
          <ShopPage
            filters={shopFilters}
            categories={categories}
            coinThemes={coinThemes}
            colours={colours}
            sizes={sizes}
            onChangeFilters={setShopFilters}
            onViewProduct={(id) => navigate(`/product/${id}`)}
            onAddToCart={(p) => handleAddToCart(p, 1)}
          />
        )}

        {productMatch && (
          <ProductDetailPage
            productId={Number(productMatch[1])}
            onNavigate={navigate}
            onViewProduct={(id) => navigate(`/product/${id}`)}
            onAddToCart={handleAddToCart}
          />
        )}

        {path === '/cart' && (
          <CartPage
            items={cartItems}
            user={user}
            onUpdateQuantity={handleUpdateCartQuantity}
            onRemoveItem={handleRemoveCartItem}
            onNavigate={navigate}
          />
        )}

        {path === '/checkout' && (
          <CheckoutPage
            user={user}
            items={cartItems}
            onOrderSuccess={async () => {
              await Promise.all([refreshServerCart(), loadCatalogAndHome()]);
            }}
            onNavigate={navigate}
          />
        )}

        {path === '/my-orders' && <MyOrdersPage user={user} onNavigate={navigate} />}

        {path === '/auth' && (
          <AuthPage
            adminConfigured={adminConfigured}
            currentUser={user}
            onAuthSuccess={handleAuthSuccess}
            onNavigate={navigate}
            onLogout={handleLogout}
          />
        )}

        {path === '/analytics-demo' && <AnalyticsSection coinThemes={coinThemes} />}

        {path === '/admin-dashboard' && (
          <AdminDashboardPage
            user={user}
            adminConfigured={adminConfigured}
            categories={categories}
            coinThemes={coinThemes}
            onAuthSuccess={handleAuthSuccess}
            onCatalogChanged={loadCatalogAndHome}
          />
        )}
      </main>

      {path !== '/admin-dashboard' && <Footer onNavigate={navigate} />}
    </div>
  );
}
