import { useEffect, useState, type FormEvent } from 'react';
import { BarChart3, Box, ClipboardList, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { apiFetch, formatOrderDate, formatPkr } from '../lib/api';
import { AnalyticsSection } from '../components/AnalyticsSection';
import { AuthPage } from './AuthPage';
import type { Category, CoinTheme, Order, OrderStatus, Product, User } from '../types';

interface AdminDashboardPageProps {
  user: User | null;
  adminConfigured: boolean;
  categories: Category[];
  coinThemes: CoinTheme[];
  onAuthSuccess: (token: string, user: User) => Promise<void>;
  onCatalogChanged: () => Promise<void>;
}

const IMAGE_PRESETS = [
  { label: 'BTC Studio Hoodie', url: '/src/assets/images/product_btc_hoodie_1797104687730.jpg' },
  { label: 'ETH Studio T-Shirt', url: '/src/assets/images/product_eth_tshirt_1797104688270.jpg' },
  { label: 'SOL Studio Hoodie', url: '/src/assets/images/product_sol_hoodie_1797104686782.jpg' },
  { label: 'DOGE Studio T-Shirt', url: '/src/assets/images/product_doge_tshirt_1797104686472.jpg' },
  { label: 'WEB3 Studio Mug', url: '/src/assets/images/product_web3_mug_1797104687603.jpg' },
  { label: 'Vector Hoodie Render', url: 'svg:hoodie:BTC:#1E293B' },
  { label: 'Vector T-Shirt Render', url: 'svg:tshirt:ETH:#0F172A' },
  { label: 'Vector Mug Render', url: 'svg:mug:WEB3:#F8FAFC' },
];

export function AdminDashboardPage({
  user,
  adminConfigured,
  categories,
  coinThemes,
  onAuthSuccess,
  onCatalogChanged,
}: AdminDashboardPageProps) {
  const [activeTab, setActiveTab] = useState<'analytics' | 'products' | 'orders'>('analytics');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Product Form State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCoinId, setProdCoinId] = useState<number>(coinThemes[0]?.id ?? 1);
  const [prodCatId, setProdCatId] = useState<number>(categories[0]?.id ?? 1);
  const [prodPrice, setProdPrice] = useState('3500');
  const [prodStock, setProdStock] = useState('20');
  const [prodSize, setProdSize] = useState('L');
  const [prodColour, setProdColour] = useState('Obsidian Black');
  const [prodImageUrl, setProdImageUrl] = useState(IMAGE_PRESETS[0].url);
  const [prodFeatured, setProdFeatured] = useState(false);

  // Category & Coin forms
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCoinSymbol, setNewCoinSymbol] = useState('');
  const [newCoinName, setNewCoinName] = useState('');
  const [newCoinHex, setNewCoinHex] = useState('#2563EB');

  useEffect(() => {
    if (coinThemes.length > 0 && !coinThemes.some((c) => c.id === prodCoinId)) {
      setProdCoinId(coinThemes[0].id);
    }
  }, [coinThemes, prodCoinId]);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === prodCatId)) {
      setProdCatId(categories[0].id);
    }
  }, [categories, prodCatId]);

  const loadProducts = async () => {
    const res = await apiFetch<{ products: Product[] }>('/api/products');
    setProducts(res.products);
  };

  const loadOrders = async () => {
    const params = new URLSearchParams();
    if (orderStatusFilter !== 'ALL') params.set('status', orderStatusFilter);
    if (orderSearch.trim()) params.set('q', orderSearch.trim());
    const res = await apiFetch<{ orders: Order[] }>(`/api/admin/orders?${params.toString()}`);
    setOrders(res.orders);
  };

  useEffect(() => {
    if (user?.role !== 'admin') return;
    if (activeTab === 'products') {
      loadProducts().catch((e) => setError(e instanceof Error ? e.message : 'Failed to load products'));
    } else if (activeTab === 'orders') {
      loadOrders().catch((e) => setError(e instanceof Error ? e.message : 'Failed to load orders'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, activeTab, orderStatusFilter]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-5 py-3.5 text-sm text-slate-700">
          <ShieldAlert className="h-5 w-5 shrink-0 text-[#F7931A]" aria-hidden="true" />
          <span>
            {user
              ? 'Customer accounts do not have permission to manage inventory or orders. Sign in with an administrator account below.'
              : 'Administrator authentication is required to access the Admin Dashboard.'}
          </span>
        </div>
        <AuthPage
          adminConfigured={adminConfigured}
          initialMode="admin"
          onAuthSuccess={onAuthSuccess}
        />
      </div>
    );
  }

  const resetProductForm = () => {
    setEditingId(null);
    setProdName('');
    setProdDesc('');
    setProdPrice('3500');
    setProdStock('20');
    setProdSize('L');
    setProdColour('Obsidian Black');
    setProdImageUrl(IMAGE_PRESETS[0].url);
    setProdFeatured(false);
  };

  const startEditProduct = (p: Product) => {
    setEditingId(p.id);
    setProdName(p.name);
    setProdDesc(p.description);
    setProdCoinId(p.coin_id);
    setProdCatId(p.category_id);
    setProdPrice(String(p.price));
    setProdStock(String(p.stock));
    setProdSize(p.size);
    setProdColour(p.colour);
    setProdImageUrl(p.image_url);
    setProdFeatured(p.is_featured === 1);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const payload = {
      name: prodName,
      description: prodDesc,
      coin_id: prodCoinId,
      category_id: prodCatId,
      price: Number(prodPrice),
      stock: Number(prodStock),
      size: prodSize,
      colour: prodColour,
      image_url: prodImageUrl,
      is_featured: prodFeatured,
    };

    try {
      if (editingId) {
        await apiFetch(`/api/admin/products/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setFeedback('Product updated.');
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback('Product created.');
      }
      resetProductForm();
      await Promise.all([loadProducts(), onCatalogChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      setFeedback('Product removed.');
      await Promise.all([loadProducts(), onCatalogChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete product.');
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName }),
      });
      setNewCategoryName('');
      await onCatalogChanged();
      setFeedback('Category added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add category.');
    }
  };

  const handleAddCoin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/coins', {
        method: 'POST',
        body: JSON.stringify({ symbol: newCoinSymbol, name: newCoinName, accent_hex: newCoinHex }),
      });
      setNewCoinSymbol('');
      setNewCoinName('');
      await onCatalogChanged();
      setFeedback('Coin theme added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add coin theme.');
    }
  };

  const handleOrderStatusChange = async (orderId: number, status: OrderStatus) => {
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(
        status === 'Cancelled'
          ? 'Order marked Cancelled and inventory stock restored.'
          : `Order status updated to ${status}.`
      );
      await Promise.all([loadOrders(), loadProducts(), onCatalogChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update order status.');
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-64px)] flex-col bg-slate-50 lg:flex-row">
      {/* Dark Admin Sidebar */}
      <aside className="w-full shrink-0 border-b border-slate-800 bg-[#0B1220] text-white lg:w-64 lg:border-b-0 lg:border-r">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-400">Admin Console</p>
          <p className="mt-1 font-display text-base font-bold text-white truncate">{user.full_name}</p>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-6">
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'analytics' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            <span>Overview &amp; Analytics</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'products' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Box className="h-4 w-4" aria-hidden="true" />
            <span>Manage Products</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'orders' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Manage Orders</span>
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 p-5 sm:p-8">
        {feedback && (
          <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {feedback}
          </div>
        )}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {activeTab === 'analytics' && <AnalyticsSection coinThemes={coinThemes} isAdminView />}

        {activeTab === 'products' && (
          <div className="space-y-8">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">Manage Products &amp; Taxonomy</h1>
              <p className="mt-1 text-sm text-slate-600">
                Create, edit, or restock products and configure store categories and coin themes.
              </p>
            </div>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* Product Editor Form */}
              <form
                onSubmit={handleSaveProduct}
                className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {editingId ? 'Edit Product' : 'Add New Product'}
                  </h2>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div>
                  <label htmlFor="p-name" className="block text-xs font-medium text-slate-700">
                    Product Name
                  </label>
                  <input
                    id="p-name"
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="p-coin" className="block text-xs font-medium text-slate-700">
                      Coin Theme
                    </label>
                    <select
                      id="p-coin"
                      value={prodCoinId}
                      onChange={(e) => setProdCoinId(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    >
                      {coinThemes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.symbol} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="p-cat" className="block text-xs font-medium text-slate-700">
                      Category
                    </label>
                    <select
                      id="p-cat"
                      value={prodCatId}
                      onChange={(e) => setProdCatId(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="p-price" className="block text-xs font-medium text-slate-700">
                      Price (PKR)
                    </label>
                    <input
                      id="p-price"
                      type="number"
                      min={0}
                      required
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-stock" className="block text-xs font-medium text-slate-700">
                      Stock
                    </label>
                    <input
                      id="p-stock"
                      type="number"
                      min={0}
                      required
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-size" className="block text-xs font-medium text-slate-700">
                      Size
                    </label>
                    <select
                      id="p-size"
                      value={prodSize}
                      onChange={(e) => setProdSize(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    >
                      {['XS', 'S', 'M', 'L', 'XL', 'One Size'].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="p-colour" className="block text-xs font-medium text-slate-700">
                    Colour
                  </label>
                  <input
                    id="p-colour"
                    type="text"
                    required
                    value={prodColour}
                    onChange={(e) => setProdColour(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="p-img" className="block text-xs font-medium text-slate-700">
                    Image URL or Studio Preset
                  </label>
                  <select
                    value={IMAGE_PRESETS.some((x) => x.url === prodImageUrl) ? prodImageUrl : 'custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') setProdImageUrl(e.target.value);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
                  >
                    {IMAGE_PRESETS.map((preset) => (
                      <option key={preset.url} value={preset.url}>
                        {preset.label}
                      </option>
                    ))}
                    <option value="custom">Custom URL</option>
                  </select>
                  <input
                    id="p-img"
                    type="text"
                    required
                    value={prodImageUrl}
                    onChange={(e) => setProdImageUrl(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="p-desc" className="block text-xs font-medium text-slate-700">
                    Description
                  </label>
                  <textarea
                    id="p-desc"
                    rows={3}
                    required
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={prodFeatured}
                    onChange={(e) => setProdFeatured(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Feature on Homepage</span>
                </label>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B1220] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{editingId ? 'Save Product Changes' : 'Create Product'}</span>
                </button>
              </form>

              {/* Products Inventory Table + Taxonomy */}
              <div className="space-y-6 lg:col-span-7">
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Spec</th>
                        <th className="px-4 py-3 text-right">Price</th>
                        <th className="px-4 py-3 text-right">Stock</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {p.coin_symbol} · {p.category_name} · {p.size}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                            {formatPkr(p.price)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                              p.stock === 0 ? 'text-red-600' : 'text-slate-900'
                            }`}
                          >
                            {p.stock}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => startEditProduct(p)}
                              className="mr-3 text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p.id)}
                              aria-label={`Delete ${p.name}`}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="inline h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Categories & Coin Themes Management */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <form onSubmit={handleAddCategory} className="rounded-xl border border-slate-200 bg-white p-5">
                    <h3 className="font-display text-sm font-bold text-slate-900">Categories</h3>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="text"
                        required
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="e.g. Cap"
                        className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#0B1220] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                    <ul className="mt-3 space-y-1 text-xs text-slate-600">
                      {categories.map((c) => (
                        <li key={c.id}>{c.name}</li>
                      ))}
                    </ul>
                  </form>

                  <form onSubmit={handleAddCoin} className="rounded-xl border border-slate-200 bg-white p-5">
                    <h3 className="font-display text-sm font-bold text-slate-900">Coin Themes</h3>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        required
                        value={newCoinSymbol}
                        onChange={(e) => setNewCoinSymbol(e.target.value)}
                        placeholder="AVAX"
                        className="rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-xs uppercase text-slate-900"
                      />
                      <input
                        type="text"
                        required
                        value={newCoinName}
                        onChange={(e) => setNewCoinName(e.target.value)}
                        placeholder="Avalanche"
                        className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#0B1220] px-2 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                      <label htmlFor="coin-hex">Accent:</label>
                      <input
                        id="coin-hex"
                        type="color"
                        value={newCoinHex}
                        onChange={(e) => setNewCoinHex(e.target.value)}
                        className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {coinThemes.map((c) => (
                        <li key={c.id}>
                          <span className="font-mono font-semibold" style={{ color: c.accent_hex }}>
                            {c.symbol}
                          </span>{' '}
                          · {c.name}
                        </li>
                      ))}
                    </ul>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">Manage Customer Orders</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Update shipment statuses. Setting an order to Cancelled automatically restores product stock once.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadOrders();
                  }}
                  placeholder="Search order code or city..."
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                />
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Shipped">Shipped</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
                <button
                  type="button"
                  onClick={() => loadOrders()}
                  className="rounded-lg bg-[#0B1220] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Search
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3 text-right">Total (PKR)</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900 whitespace-nowrap">
                        {o.order_code}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatOrderDate(o.created_at)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <p className="font-semibold text-slate-900">{o.full_name}</p>
                        <p className="text-slate-500">
                          {o.city} · {o.phone}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {o.items.map((it) => `${it.coin_symbol} ${it.product_name} ×${it.quantity}`).join(', ')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatPkr(o.total_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Status for order ${o.order_code}`}
                          value={o.status}
                          onChange={(e) => handleOrderStatusChange(o.id, e.target.value as OrderStatus)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Shipped">Shipped</option>
                          <option value="Delivered">Delivered</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
