import type {
  AnalyticsPayload,
  CartItem,
  Category,
  CoinTheme,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  User,
} from '../types';

const DB_STORAGE_KEY = 'cryptomerch_store_db_v1';
const SESSION_STORAGE_KEY = 'cryptomerch_active_user_id_v1';

interface StoredUser extends User {
  password_hash: string;
  created_at: string;
}

interface StoredProduct {
  id: number;
  name: string;
  description: string;
  coin_id: number;
  category_id: number;
  price: number;
  stock: number;
  size: string;
  colour: string;
  image_url: string;
  is_featured: number;
  created_at: string;
}

interface StoredMarketTrend {
  id: number;
  coin_id: number;
  date: string;
  price_change_percent: number;
  notes: string;
}

interface StoredOrder {
  id: number;
  order_code: string;
  user_id: number;
  full_name: string;
  phone: string;
  address: string;
  city: string;
  total_amount: number;
  payment_method: string;
  status: OrderStatus;
  stock_restored: number;
  is_demo: number;
  created_at: string;
}

interface StoredOrderItem {
  id: number;
  order_id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  subtotal: number;
}

interface StoredCartRow {
  user_id: number;
  product_id: number;
  quantity: number;
}

interface LocalDatabase {
  users: StoredUser[];
  categories: Category[];
  coinThemes: CoinTheme[];
  products: StoredProduct[];
  marketTrends: StoredMarketTrend[];
  orders: StoredOrder[];
  orderItems: StoredOrderItem[];
  cartItems: StoredCartRow[];
  nextIds: {
    user: number;
    category: number;
    coin: number;
    product: number;
    trend: number;
    order: number;
    orderItem: number;
  };
}

let inMemoryUserId: number | null = null;

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function isoTimestampDaysAgo(daysAgo: number, hourOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(9 + (hourOffset % 11), (hourOffset * 17) % 60, 0, 0);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('svg:')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for non-secure test contexts
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

async function hashPasswordClient(password: string): Promise<string> {
  const saltArr = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(saltArr);
  }
  const salt = Array.from(saltArr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const digest = await sha256Hex(`${salt}:${password}`);
  return `${salt}:${digest}`;
}

async function verifyPasswordClient(password: string, stored: string): Promise<boolean> {
  if (!stored || !stored.includes(':') || stored === '!DEMO_RECORD_ONLY') return false;
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = await sha256Hex(`${salt}:${password}`);
  return actual === expected;
}

function createInitialSeedDatabase(): LocalDatabase {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const categories: Category[] = [
    { id: 1, name: 'Hoodie', created_at: now },
    { id: 2, name: 'T-Shirt', created_at: now },
    { id: 3, name: 'Mug', created_at: now },
  ];

  const coinThemes: CoinTheme[] = [
    { id: 1, symbol: 'BTC', name: 'Bitcoin', accent_hex: '#F7931A', created_at: now },
    { id: 2, symbol: 'ETH', name: 'Ethereum', accent_hex: '#627EEA', created_at: now },
    { id: 3, symbol: 'SOL', name: 'Solana', accent_hex: '#14F195', created_at: now },
    { id: 4, symbol: 'DOGE', name: 'Dogecoin', accent_hex: '#C2A633', created_at: now },
    { id: 5, symbol: 'WEB3', name: 'Web3', accent_hex: '#2563EB', created_at: now },
  ];

  const coinIdBySymbol = new Map(coinThemes.map((c) => [c.symbol, c.id]));
  const catIdByName = new Map(categories.map((c) => [c.name, c.id]));

  const rawProducts = [
    {
      name: 'Genesis Block Heavyweight Hoodie',
      description:
        '460 GSM brushed organic fleece hoodie featuring an embossed brushed-gold Bitcoin geometric chest crest and double-lined hood.',
      coin: 'BTC',
      category: 'Hoodie',
      price: 7490,
      stock: 24,
      size: 'L',
      colour: 'Obsidian Black',
      image_url: '/src/assets/images/product_btc_hoodie_1797104687730.jpg',
      is_featured: 1,
    },
    {
      name: 'Ether Shard Architectural Tee',
      description:
        '280 GSM boxy-fit combed cotton crewneck t-shirt finished with a silver-blue Ethereum geometric linework emblem.',
      coin: 'ETH',
      category: 'T-Shirt',
      price: 3290,
      stock: 38,
      size: 'M',
      colour: 'Slate Charcoal',
      image_url: '/src/assets/images/product_eth_tshirt_1797104688270.jpg',
      is_featured: 1,
    },
    {
      name: 'Solana Velocity Fleece Hoodie',
      description:
        'Deep navy heavyweight pullover hoodie with high-density teal-cobalt Solana parallel bar embroidery and ribbed cuffs.',
      coin: 'SOL',
      category: 'Hoodie',
      price: 7890,
      stock: 18,
      size: 'XL',
      colour: 'Deep Navy',
      image_url: '/src/assets/images/product_sol_hoodie_1797104686782.jpg',
      is_featured: 1,
    },
    {
      name: 'Doge Standard Organic Tee',
      description:
        'Relaxed-fit off-white organic jersey t-shirt printed with warm amber-gold Shiba geometric line art on the left chest.',
      coin: 'DOGE',
      category: 'T-Shirt',
      price: 2990,
      stock: 42,
      size: 'S',
      colour: 'Chalk White',
      image_url: '/src/assets/images/product_doge_tshirt_1797104686472.jpg',
      is_featured: 1,
    },
    {
      name: 'Web3 Consensus Stoneware Mug',
      description:
        '350ml matte obsidian stoneware mug with a subtle electric-blue cryptographic node mesh etching. Dishwasher safe.',
      coin: 'WEB3',
      category: 'Mug',
      price: 1850,
      stock: 55,
      size: 'One Size',
      colour: 'Obsidian Black',
      image_url: '/src/assets/images/product_web3_mug_1797104687603.jpg',
      is_featured: 1,
    },
    {
      name: 'Satoshi Ledger Pullover Hoodie',
      description:
        'Structured 440 GSM charcoal fleece hoodie with tonal stitched cryptographic coordinates along the sleeve cuff.',
      coin: 'BTC',
      category: 'Hoodie',
      price: 7290,
      stock: 16,
      size: 'M',
      colour: 'Slate Charcoal',
      image_url: 'svg:hoodie:BTC:#1E293B',
      is_featured: 1,
    },
    {
      name: 'Beacon Chain Boxy Tee',
      description:
        'Dropped-shoulder midnight navy tee cut from ring-spun Pakistani cotton with minimalist Ethereum diamond back print.',
      coin: 'ETH',
      category: 'T-Shirt',
      price: 3490,
      stock: 27,
      size: 'L',
      colour: 'Deep Navy',
      image_url: 'svg:tshirt:ETH:#0F172A',
      is_featured: 0,
    },
    {
      name: 'Validator Node Ceramic Mug',
      description:
        'Kiln-fired pale stone ceramic mug celebrating 21 million hard-cap scarcity with gold foil rim detailing.',
      coin: 'BTC',
      category: 'Mug',
      price: 1690,
      stock: 34,
      size: 'One Size',
      colour: 'Chalk White',
      image_url: 'svg:mug:BTC:#F8FAFC',
      is_featured: 0,
    },
    {
      name: 'Proof of History Oversized Tee',
      description:
        'Lightweight breathable cotton tee in deep teal-slate featuring crisp Solana block-time typography on the hem.',
      coin: 'SOL',
      category: 'T-Shirt',
      price: 3190,
      stock: 22,
      size: 'XS',
      colour: 'Teal Slate',
      image_url: 'svg:tshirt:SOL:#115E59',
      is_featured: 0,
    },
    {
      name: 'Much Wow Heavy Hoodie',
      description:
        'Warm sand heavyweight fleece hoodie with clean embroidered amber-gold emblem for laid-back studio sessions.',
      coin: 'DOGE',
      category: 'Hoodie',
      price: 6890,
      stock: 14,
      size: 'L',
      colour: 'Warm Sand',
      image_url: 'svg:hoodie:DOGE:#D6D3D1',
      is_featured: 0,
    },
    {
      name: 'Decentralized Builder Hoodie',
      description:
        'Deep slate builder hoodie designed for late-night protocol shipping with reinforced kangaroo pocket stitching.',
      coin: 'WEB3',
      category: 'Hoodie',
      price: 7590,
      stock: 19,
      size: 'XL',
      colour: 'Slate Charcoal',
      image_url: 'svg:hoodie:WEB3:#0F172A',
      is_featured: 0,
    },
    {
      name: 'Gas Fee Survivor Ceramic Mug',
      description:
        'Cobalt blue glazed ceramic desk mug for early-morning mempool monitoring. Currently awaiting restock.',
      coin: 'ETH',
      category: 'Mug',
      price: 1790,
      stock: 0,
      size: 'One Size',
      colour: 'Cobalt Blue',
      image_url: 'svg:mug:ETH:#1D4ED8',
      is_featured: 0,
    },
  ];

  const products: StoredProduct[] = rawProducts.map((p, idx) => ({
    id: idx + 1,
    name: p.name,
    description: p.description,
    coin_id: coinIdBySymbol.get(p.coin)!,
    category_id: catIdByName.get(p.category)!,
    price: p.price,
    stock: p.stock,
    size: p.size,
    colour: p.colour,
    image_url: p.image_url,
    is_featured: p.is_featured,
    created_at: now,
  }));

  const productIdsByCoin = new Map<string, number[]>();
  const productPriceMap = new Map<number, number>();
  products.forEach((p, idx) => {
    const sym = rawProducts[idx].coin;
    const list = productIdsByCoin.get(sym) ?? [];
    list.push(p.id);
    productIdsByCoin.set(sym, list);
    productPriceMap.set(p.id, p.price);
  });

  const users: StoredUser[] = [
    {
      id: 1,
      full_name: 'Ahsan Raza',
      username: 'ahsan_demo',
      email: 'ahsan.demo@cryptomerch.local',
      password_hash: '!DEMO_RECORD_ONLY',
      role: 'customer',
      created_at: now,
    },
    {
      id: 2,
      full_name: 'Zoya Tariq',
      username: 'zoya_demo',
      email: 'zoya.demo@cryptomerch.local',
      password_hash: '!DEMO_RECORD_ONLY',
      role: 'customer',
      created_at: now,
    },
    {
      id: 3,
      full_name: 'Hamza Siddiqui',
      username: 'hamza_demo',
      email: 'hamza.demo@cryptomerch.local',
      password_hash: '!DEMO_RECORD_ONLY',
      role: 'customer',
      created_at: now,
    },
    {
      id: 4,
      full_name: 'Sana Farooq',
      username: 'sana_demo',
      email: 'sana.demo@cryptomerch.local',
      password_hash: '!DEMO_RECORD_ONLY',
      role: 'customer',
      created_at: now,
    },
  ];

  const marketProfiles: Record<string, { base: number; rally: number; note: string }> = {
    BTC: { base: 0.35, rally: 1.65, note: 'Spot ETF inflows & halving cycle momentum' },
    ETH: { base: 0.2, rally: 0.95, note: 'Layer-2 blob fee growth & staking demand' },
    SOL: { base: 0.4, rally: 2.35, note: 'DEX volume breakout & ecosystem rally' },
    DOGE: { base: 0.15, rally: 1.25, note: 'Social sentiment spike & retail volume' },
    WEB3: { base: 0.1, rally: 0.65, note: 'Developer tooling & infrastructure adoption' },
  };

  const marketTrends: StoredMarketTrend[] = [];
  let trendId = 1;
  for (let day = 29; day >= 0; day--) {
    const dateStr = isoDateDaysAgo(day);
    const isSecondHalf = day < 15;
    for (const coin of coinThemes) {
      const prof = marketProfiles[coin.symbol];
      const wave = Math.sin((29 - day) * 0.45 + coin.id) * 0.45;
      const pct = Number(((isSecondHalf ? prof.rally : prof.base) + wave).toFixed(2));
      marketTrends.push({
        id: trendId++,
        coin_id: coin.id,
        date: dateStr,
        price_change_percent: pct,
        notes: isSecondHalf ? `${prof.note} (Bull Run)` : 'Consolidation range',
      });
    }
  }

  const orderPlans: Array<{
    daysAgo: number;
    coin: string;
    qty: number;
    status: OrderStatus;
    productIndexOffset: number;
  }> = [
    { daysAgo: 28, coin: 'BTC', qty: 1, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 27, coin: 'ETH', qty: 1, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 26, coin: 'WEB3', qty: 2, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 25, coin: 'SOL', qty: 1, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 24, coin: 'DOGE', qty: 1, status: 'Cancelled', productIndexOffset: 0 },
    { daysAgo: 23, coin: 'BTC', qty: 1, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 22, coin: 'ETH', qty: 2, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 21, coin: 'SOL', qty: 1, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 20, coin: 'WEB3', qty: 1, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 19, coin: 'BTC', qty: 1, status: 'Delivered', productIndexOffset: 2 },
    { daysAgo: 18, coin: 'DOGE', qty: 1, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 17, coin: 'ETH', qty: 1, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 16, coin: 'SOL', qty: 1, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 15, coin: 'BTC', qty: 1, status: 'Cancelled', productIndexOffset: 0 },
    { daysAgo: 14, coin: 'SOL', qty: 2, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 13, coin: 'BTC', qty: 2, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 12, coin: 'SOL', qty: 2, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 11, coin: 'DOGE', qty: 2, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 11, coin: 'BTC', qty: 1, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 10, coin: 'ETH', qty: 2, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 9, coin: 'SOL', qty: 3, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 9, coin: 'BTC', qty: 2, status: 'Delivered', productIndexOffset: 2 },
    { daysAgo: 8, coin: 'DOGE', qty: 2, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 7, coin: 'WEB3', qty: 2, status: 'Delivered', productIndexOffset: 0 },
    { daysAgo: 7, coin: 'BTC', qty: 2, status: 'Shipped', productIndexOffset: 0 },
    { daysAgo: 6, coin: 'SOL', qty: 2, status: 'Shipped', productIndexOffset: 1 },
    { daysAgo: 6, coin: 'ETH', qty: 1, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 5, coin: 'BTC', qty: 2, status: 'Shipped', productIndexOffset: 1 },
    { daysAgo: 5, coin: 'SOL', qty: 2, status: 'Shipped', productIndexOffset: 0 },
    { daysAgo: 4, coin: 'DOGE', qty: 2, status: 'Shipped', productIndexOffset: 0 },
    { daysAgo: 4, coin: 'WEB3', qty: 2, status: 'Delivered', productIndexOffset: 1 },
    { daysAgo: 3, coin: 'BTC', qty: 2, status: 'Shipped', productIndexOffset: 0 },
    { daysAgo: 3, coin: 'SOL', qty: 2, status: 'Pending', productIndexOffset: 0 },
    { daysAgo: 2, coin: 'ETH', qty: 2, status: 'Shipped', productIndexOffset: 0 },
    { daysAgo: 2, coin: 'BTC', qty: 2, status: 'Pending', productIndexOffset: 1 },
    { daysAgo: 1, coin: 'SOL', qty: 3, status: 'Pending', productIndexOffset: 1 },
    { daysAgo: 1, coin: 'DOGE', qty: 2, status: 'Pending', productIndexOffset: 1 },
    { daysAgo: 1, coin: 'BTC', qty: 1, status: 'Cancelled', productIndexOffset: 2 },
    { daysAgo: 0, coin: 'SOL', qty: 2, status: 'Pending', productIndexOffset: 0 },
    { daysAgo: 0, coin: 'BTC', qty: 2, status: 'Pending', productIndexOffset: 0 },
    { daysAgo: 0, coin: 'ETH', qty: 1, status: 'Pending', productIndexOffset: 1 },
    { daysAgo: 0, coin: 'WEB3', qty: 2, status: 'Pending', productIndexOffset: 0 },
  ];

  const cities = ['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad'];
  const orders: StoredOrder[] = [];
  const orderItems: StoredOrderItem[] = [];

  orderPlans.forEach((plan, idx) => {
    const buyer = users[idx % users.length];
    const city = cities[idx % cities.length];
    const coinProducts = productIdsByCoin.get(plan.coin) ?? [1];
    const pid = coinProducts[plan.productIndexOffset % coinProducts.length];
    const unitPrice = productPriceMap.get(pid) ?? 3000;
    const subtotal = unitPrice * plan.qty;
    const orderId = idx + 1;

    orders.push({
      id: orderId,
      order_code: `CM-${1001 + idx}`,
      user_id: buyer.id,
      full_name: buyer.full_name,
      phone: `+92-300-${String(1000000 + idx * 7193).slice(0, 7)}`,
      address: `House ${12 + idx}, Block ${String.fromCharCode(65 + (idx % 6))}, Tech Avenue`,
      city,
      total_amount: subtotal,
      payment_method: 'COD',
      status: plan.status,
      stock_restored: plan.status === 'Cancelled' ? 1 : 0,
      is_demo: 1,
      created_at: isoTimestampDaysAgo(plan.daysAgo, idx + 1),
    });

    orderItems.push({
      id: orderId,
      order_id: orderId,
      product_id: pid,
      quantity: plan.qty,
      price_at_purchase: unitPrice,
      subtotal,
    });
  });

  return {
    users,
    categories,
    coinThemes,
    products,
    marketTrends,
    orders,
    orderItems,
    cartItems: [],
    nextIds: {
      user: users.length + 1,
      category: categories.length + 1,
      coin: coinThemes.length + 1,
      product: products.length + 1,
      trend: marketTrends.length + 1,
      order: orders.length + 1,
      orderItem: orderItems.length + 1,
    },
  };
}

function loadDb(): LocalDatabase {
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDatabase;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.coinThemes)) {
        return parsed;
      }
    }
  } catch {
    // Re-seed if localStorage was corrupted or unavailable
  }
  const seeded = createInitialSeedDatabase();
  saveDb(seeded);
  return seeded;
}

function saveDb(db: LocalDatabase): void {
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

function hydrateProduct(db: LocalDatabase, p: StoredProduct): Product {
  const coin = db.coinThemes.find((c) => c.id === p.coin_id) ?? {
    id: p.coin_id,
    symbol: 'BTC',
    name: 'Bitcoin',
    accent_hex: '#F7931A',
  };
  const cat = db.categories.find((c) => c.id === p.category_id) ?? {
    id: p.category_id,
    name: 'Apparel',
  };
  return {
    ...p,
    coin_symbol: coin.symbol,
    coin_name: coin.name,
    coin_accent: coin.accent_hex,
    category_name: cat.name,
  };
}

function hydrateOrder(db: LocalDatabase, o: StoredOrder): Order {
  const buyer = db.users.find((u) => u.id === o.user_id);
  const items: OrderItem[] = db.orderItems
    .filter((oi) => oi.order_id === o.id)
    .map((oi) => {
      const prod = db.products.find((p) => p.id === oi.product_id);
      const coin = prod ? db.coinThemes.find((c) => c.id === prod.coin_id) : undefined;
      return {
        ...oi,
        product_name: prod?.name ?? 'Merchandise Item',
        size: prod?.size ?? 'M',
        colour: prod?.colour ?? 'Black',
        image_url: prod?.image_url,
        coin_symbol: coin?.symbol ?? 'BTC',
      };
    });

  return {
    id: o.id,
    order_code: o.order_code,
    user_id: o.user_id,
    full_name: o.full_name,
    phone: o.phone,
    address: o.address,
    city: o.city,
    total_amount: o.total_amount,
    payment_method: o.payment_method,
    status: o.status,
    is_demo: o.is_demo,
    created_at: o.created_at,
    account_username: buyer?.username,
    account_email: buyer?.email,
    items,
  };
}

function toPublicUser(u: StoredUser): User {
  return {
    id: u.id,
    full_name: u.full_name,
    username: u.username,
    email: u.email,
    role: u.role,
  };
}

function getActiveUserId(): number | null {
  if (inMemoryUserId !== null) return inMemoryUserId;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isInteger(parsed) && parsed > 0) {
        inMemoryUserId = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function setActiveUserId(userId: number | null): void {
  inMemoryUserId = userId;
  try {
    if (userId === null) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, String(userId));
    }
  } catch {
    // ignore
  }
}

function getCurrentUser(db: LocalDatabase): User | null {
  const uid = getActiveUserId();
  if (!uid) return null;
  const user = db.users.find((u) => u.id === uid);
  return user ? toPublicUser(user) : null;
}

function requireAdminUser(db: LocalDatabase): User {
  const user = getCurrentUser(db);
  if (!user || user.role !== 'admin') {
    throw new Error('Administrator access required.');
  }
  return user;
}

// ============================================================================
// PUBLIC AUTHENTICATION OPERATIONS
// ============================================================================

export function storeGetAuthMe(): { user: User | null; adminConfigured: boolean } {
  const db = loadDb();
  const user = getCurrentUser(db);
  const adminConfigured = db.users.some((u) => u.role === 'admin');
  return { user, adminConfigured };
}

export async function storeRegisterCustomer(payload: {
  full_name: string;
  username: string;
  email: string;
  password: string;
  confirm_password: string;
}): Promise<{ user: User }> {
  const cleanName = payload.full_name.trim();
  const cleanUsername = payload.username.trim().toLowerCase();
  const cleanEmail = payload.email.trim().toLowerCase();

  if (cleanName.length < 2) throw new Error('Full name must be at least 2 characters.');
  if (!/^[a-z0-9_]{3,32}$/.test(cleanUsername)) {
    throw new Error('Username must be 3–32 characters (letters, numbers, underscores).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (payload.password.length < 6) throw new Error('Password must be at least 6 characters.');
  if (payload.password !== payload.confirm_password) throw new Error('Passwords do not match.');

  const db = loadDb();
  if (db.users.some((u) => u.username === cleanUsername || u.email === cleanEmail)) {
    throw new Error('An account with this username or email already exists.');
  }

  const newUser: StoredUser = {
    id: db.nextIds.user++,
    full_name: cleanName,
    username: cleanUsername,
    email: cleanEmail,
    password_hash: await hashPasswordClient(payload.password),
    role: 'customer',
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
  };

  db.users.push(newUser);
  saveDb(db);
  setActiveUserId(newUser.id);
  return { user: toPublicUser(newUser) };
}

export async function storeLogin(payload: {
  identifier: string;
  password: string;
}): Promise<{ user: User }> {
  const cleanId = payload.identifier.trim().toLowerCase();
  if (!cleanId || !payload.password) {
    throw new Error('Username or email and password are required.');
  }

  const db = loadDb();
  const found = db.users.find((u) => u.username === cleanId || u.email === cleanId);
  if (!found || !(await verifyPasswordClient(payload.password, found.password_hash))) {
    throw new Error('Invalid credentials. Please check your username/email and password.');
  }

  setActiveUserId(found.id);
  return { user: toPublicUser(found) };
}

export async function storeClaimAdmin(payload: {
  full_name: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ user: User }> {
  const cleanName = payload.full_name.trim();
  const cleanUsername = payload.username.trim().toLowerCase();
  const cleanEmail = payload.email.trim().toLowerCase();

  if (
    cleanName.length < 2 ||
    !/^[a-z0-9_]{3,32}$/.test(cleanUsername) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
    payload.password.length < 8
  ) {
    throw new Error('Provide valid full name, username (3–32 chars), email, and password (min 8 chars).');
  }

  const db = loadDb();
  if (db.users.some((u) => u.role === 'admin')) {
    throw new Error('Administrator account has already been claimed.');
  }
  if (db.users.some((u) => u.username === cleanUsername || u.email === cleanEmail)) {
    throw new Error('Username or email is already registered.');
  }

  const adminUser: StoredUser = {
    id: db.nextIds.user++,
    full_name: cleanName,
    username: cleanUsername,
    email: cleanEmail,
    password_hash: await hashPasswordClient(payload.password),
    role: 'admin',
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
  };

  db.users.push(adminUser);
  saveDb(db);
  setActiveUserId(adminUser.id);
  return { user: toPublicUser(adminUser) };
}

export function storeLogout(): void {
  setActiveUserId(null);
}

// ============================================================================
// CATALOG & PRODUCT QUERIES
// ============================================================================

export function storeGetCatalog(): {
  categories: Category[];
  coinThemes: CoinTheme[];
  colours: string[];
  sizes: string[];
} {
  const db = loadDb();
  const categories = [...db.categories].sort((a, b) => a.name.localeCompare(b.name));
  const coinThemes = [...db.coinThemes].sort((a, b) => a.id - b.id);
  const colours = Array.from(new Set(db.products.map((p) => p.colour))).sort((a, b) => a.localeCompare(b));
  const sizeOrder = ['XS', 'S', 'M', 'L', 'XL', 'One Size'];
  const sizes = Array.from(new Set(db.products.map((p) => p.size))).sort((a, b) => {
    const ia = sizeOrder.indexOf(a);
    const ib = sizeOrder.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  return {
    categories,
    coinThemes,
    colours,
    sizes: sizes.length > 0 ? sizes : sizeOrder,
  };
}

export function storeGetProducts(filters?: {
  q?: string;
  coin?: string;
  category?: string;
  size?: string;
  colour?: string;
  min_price?: string;
  max_price?: string;
  featured?: boolean;
}): { products: Product[] } {
  const db = loadDb();
  let list = db.products.map((p) => hydrateProduct(db, p));

  if (filters) {
    const q = filters.q?.trim().toLowerCase() ?? '';
    const coin = filters.coin?.trim().toUpperCase() ?? '';
    const category = filters.category?.trim() ?? '';
    const size = filters.size?.trim() ?? '';
    const colour = filters.colour?.trim() ?? '';
    const minP = filters.min_price ? Number(filters.min_price) : NaN;
    const maxP = filters.max_price ? Number(filters.max_price) : NaN;

    list = list.filter((p) => {
      if (
        q &&
        !`${p.name} ${p.description} ${p.coin_symbol} ${p.coin_name} ${p.category_name}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (coin && coin !== 'ALL' && p.coin_symbol.toUpperCase() !== coin) return false;
      if (category && category !== 'ALL' && p.category_name !== category) return false;
      if (size && size !== 'ALL' && p.size !== size) return false;
      if (colour && colour !== 'ALL' && p.colour !== colour) return false;
      if (!Number.isNaN(minP) && minP >= 0 && p.price < minP) return false;
      if (!Number.isNaN(maxP) && maxP >= 0 && p.price > maxP) return false;
      if (filters.featured && p.is_featured !== 1) return false;
      return true;
    });
  }

  list.sort((a, b) => b.is_featured - a.is_featured || a.id - b.id);
  return { products: list };
}

export function storeGetProductById(productId: number): { product: Product; related: Product[] } {
  const db = loadDb();
  const raw = db.products.find((p) => p.id === productId);
  if (!raw) throw new Error('Product not found.');

  const product = hydrateProduct(db, raw);
  const related = db.products
    .filter((p) => p.id !== productId && (p.coin_id === raw.coin_id || p.category_id === raw.category_id))
    .sort((a, b) => {
      const aMatch = a.coin_id === raw.coin_id ? 1 : 0;
      const bMatch = b.coin_id === raw.coin_id ? 1 : 0;
      return bMatch - aMatch || a.id - b.id;
    })
    .slice(0, 3)
    .map((p) => hydrateProduct(db, p));

  return { product, related };
}

// ============================================================================
// CART & COD CHECKOUT OPERATIONS
// ============================================================================

function buildCartResponse(db: LocalDatabase, userId: number): { items: CartItem[]; total: number; totalCount: number } {
  const items: CartItem[] = [];
  for (const row of db.cartItems) {
    if (row.user_id !== userId) continue;
    const raw = db.products.find((p) => p.id === row.product_id);
    if (!raw) continue;
    const prod = hydrateProduct(db, raw);
    items.push({
      product_id: prod.id,
      quantity: row.quantity,
      name: prod.name,
      price: prod.price,
      stock: prod.stock,
      size: prod.size,
      colour: prod.colour,
      image_url: prod.image_url,
      coin_symbol: prod.coin_symbol,
      coin_name: prod.coin_name,
      coin_accent: prod.coin_accent,
      category_name: prod.category_name,
    });
  }
  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const totalCount = items.reduce((s, i) => s + i.quantity, 0);
  return { items, total, totalCount };
}

export function storeGetCart(): { items: CartItem[]; total: number; totalCount: number } {
  const db = loadDb();
  const user = getCurrentUser(db);
  if (!user) return { items: [], total: 0, totalCount: 0 };
  return buildCartResponse(db, user.id);
}

export function storeAddCartItem(productId: number, quantity = 1): { items: CartItem[]; total: number; totalCount: number } {
  const db = loadDb();
  const user = getCurrentUser(db);
  if (!user) throw new Error('Authentication required. Please sign in.');

  const product = db.products.find((p) => p.id === productId);
  if (!product) throw new Error('Product not found.');
  if (product.stock <= 0) throw new Error(`${product.name} is currently out of stock.`);

  const existing = db.cartItems.find((ci) => ci.user_id === user.id && ci.product_id === productId);
  const nextQty = (existing?.quantity ?? 0) + quantity;
  if (nextQty > product.stock) {
    throw new Error(`Only ${product.stock} unit(s) of ${product.name} available in stock.`);
  }

  if (existing) {
    existing.quantity = nextQty;
  } else {
    db.cartItems.push({ user_id: user.id, product_id: productId, quantity: nextQty });
  }
  saveDb(db);
  return buildCartResponse(db, user.id);
}

export function storeUpdateCartItem(productId: number, quantity: number): { items: CartItem[]; total: number; totalCount: number } {
  const db = loadDb();
  const user = getCurrentUser(db);
  if (!user) throw new Error('Authentication required.');

  if (quantity <= 0) {
    db.cartItems = db.cartItems.filter((ci) => !(ci.user_id === user.id && ci.product_id === productId));
    saveDb(db);
    return buildCartResponse(db, user.id);
  }

  const product = db.products.find((p) => p.id === productId);
  if (!product) throw new Error('Product not found.');
  if (quantity > product.stock) throw new Error(`Cannot exceed available stock (${product.stock}).`);

  const existing = db.cartItems.find((ci) => ci.user_id === user.id && ci.product_id === productId);
  if (existing) {
    existing.quantity = quantity;
  } else {
    db.cartItems.push({ user_id: user.id, product_id: productId, quantity });
  }
  saveDb(db);
  return buildCartResponse(db, user.id);
}

export function storeRemoveCartItem(productId: number): { items: CartItem[]; total: number; totalCount: number } {
  const db = loadDb();
  const user = getCurrentUser(db);
  if (!user) throw new Error('Authentication required.');
  db.cartItems = db.cartItems.filter((ci) => !(ci.user_id === user.id && ci.product_id === productId));
  saveDb(db);
  return buildCartResponse(db, user.id);
}

export function storeSyncCart(items: Array<{ product_id: number; quantity: number }>): {
  items: CartItem[];
  total: number;
  totalCount: number;
} {
  const db = loadDb();
  const user = getCurrentUser(db);
  if (!user) return { items: [], total: 0, totalCount: 0 };

  for (const entry of items) {
    const product = db.products.find((p) => p.id === entry.product_id);
    if (!product || product.stock <= 0 || entry.quantity <= 0) continue;
    const existing = db.cartItems.find((ci) => ci.user_id === user.id && ci.product_id === entry.product_id);
    const merged = Math.min(product.stock, (existing?.quantity ?? 0) + entry.quantity);
    if (existing) {
      existing.quantity = merged;
    } else {
      db.cartItems.push({ user_id: user.id, product_id: entry.product_id, quantity: merged });
    }
  }
  saveDb(db);
  return buildCartResponse(db, user.id);
}

export function storeCheckoutOrder(payload: {
  full_name: string;
  phone: string;
  address: string;
  city: string;
}): { order: Order } {
  const db = loadDb();
  const user = getCurrentUser(db);
  if (!user) throw new Error('Authentication required. Please sign in.');

  const cleanName = payload.full_name.trim();
  const cleanPhone = payload.phone.trim();
  const cleanAddress = payload.address.trim();
  const cleanCity = payload.city.trim();

  if (cleanName.length < 2 || cleanPhone.length < 7 || cleanAddress.length < 5 || cleanCity.length < 2) {
    throw new Error('Please complete your full name, phone number, address, and city.');
  }

  const userCart = db.cartItems.filter((ci) => ci.user_id === user.id);
  if (userCart.length === 0) throw new Error('Your shopping cart is empty.');

  let totalAmount = 0;
  const reserved: Array<{ product: StoredProduct; quantity: number }> = [];

  for (const ci of userCart) {
    const prod = db.products.find((p) => p.id === ci.product_id);
    if (!prod || prod.stock < ci.quantity) {
      throw new Error(
        `Insufficient stock for ${prod?.name ?? 'item'}. Available: ${prod?.stock ?? 0}, requested: ${ci.quantity}.`
      );
    }
    totalAmount += prod.price * ci.quantity;
    reserved.push({ product: prod, quantity: ci.quantity });
  }

  const orderId = db.nextIds.order++;
  const orderCode = `CM-${1000 + orderId}`;
  const newOrder: StoredOrder = {
    id: orderId,
    order_code: orderCode,
    user_id: user.id,
    full_name: cleanName,
    phone: cleanPhone,
    address: cleanAddress,
    city: cleanCity,
    total_amount: totalAmount,
    payment_method: 'COD',
    status: 'Pending',
    stock_restored: 0,
    is_demo: 0,
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
  };

  db.orders.push(newOrder);

  for (const r of reserved) {
    db.orderItems.push({
      id: db.nextIds.orderItem++,
      order_id: orderId,
      product_id: r.product.id,
      quantity: r.quantity,
      price_at_purchase: r.product.price,
      subtotal: r.product.price * r.quantity,
    });
    r.product.stock -= r.quantity;
  }

  db.cartItems = db.cartItems.filter((ci) => ci.user_id !== user.id);
  saveDb(db);

  return { order: hydrateOrder(db, newOrder) };
}

export function storeGetMyOrders(): { orders: Order[] } {
  const db = loadDb();
  const user = getCurrentUser(db);
  if (!user) throw new Error('Authentication required.');
  const orders = db.orders
    .filter((o) => o.user_id === user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
    .map((o) => hydrateOrder(db, o));
  return { orders };
}

// ============================================================================
// ANALYTICS ENGINE (DYNAMIC LOCALSTORAGE AGGREGATIONS)
// ============================================================================

export function storeGetAnalytics(params?: {
  from_date?: string;
  to_date?: string;
  coin?: string;
}): AnalyticsPayload {
  const db = loadDb();
  const toDefault = isoDateDaysAgo(0);
  const fromDefault = isoDateDaysAgo(29);
  const fromDate = params?.from_date && /^\d{4}-\d{2}-\d{2}$/.test(params.from_date) ? params.from_date : fromDefault;
  const toDate = params?.to_date && /^\d{4}-\d{2}-\d{2}$/.test(params.to_date) ? params.to_date : toDefault;
  const coinFilter = params?.coin?.trim() ? params.coin.trim().toUpperCase() : 'ALL';

  if (fromDate > toDate) {
    throw new Error('From Date must be on or before To Date.');
  }

  const startMs = Date.parse(`${fromDate}T00:00:00Z`);
  const endMs = Date.parse(`${toDate}T23:59:59Z`);
  const midMs = startMs + Math.floor((endMs - startMs) / 2);
  const midDate = new Date(midMs).toISOString().slice(0, 10);

  const productMap = new Map(db.products.map((p) => [p.id, hydrateProduct(db, p)]));
  const orderMap = new Map(db.orders.map((o) => [o.id, o]));

  const matchingOrderIds = new Set<number>();
  const activeItems: Array<{
    order_id: number;
    order_date: string;
    status: OrderStatus;
    quantity: number;
    subtotal: number;
    size: string;
    category_name: string;
    coin_symbol: string;
  }> = [];

  for (const oi of db.orderItems) {
    const order = orderMap.get(oi.order_id);
    const prod = productMap.get(oi.product_id);
    if (!order || !prod) continue;
    const orderDate = order.created_at.slice(0, 10);
    if (orderDate < fromDate || orderDate > toDate) continue;
    if (coinFilter !== 'ALL' && prod.coin_symbol.toUpperCase() !== coinFilter) continue;

    matchingOrderIds.add(order.id);
    activeItems.push({
      order_id: order.id,
      order_date: orderDate,
      status: order.status,
      quantity: oi.quantity,
      subtotal: oi.subtotal,
      size: prod.size,
      category_name: prod.category_name,
      coin_symbol: prod.coin_symbol,
    });
  }

  const matchingOrders = Array.from(matchingOrderIds)
    .map((id) => orderMap.get(id)!)
    .filter(Boolean);

  const nonCancelledItems = activeItems.filter((i) => i.status !== 'Cancelled');
  const nonCancelledOrderIds = new Set(nonCancelledItems.map((i) => i.order_id));

  const totalRevenue = nonCancelledItems.reduce((sum, i) => sum + i.subtotal, 0);
  const totalOrders = matchingOrders.length;
  const activeOrderCount = nonCancelledOrderIds.size;
  const averageOrderValue = activeOrderCount > 0 ? Math.round(totalRevenue / activeOrderCount) : 0;

  const targetCoins =
    coinFilter === 'ALL'
      ? db.coinThemes
      : db.coinThemes.filter((c) => c.symbol.toUpperCase() === coinFilter);

  const coinComparison = targetCoins.map((coin) => {
    const coinItems = nonCancelledItems.filter((i) => i.coin_symbol === coin.symbol);
    const revenue = coinItems.reduce((s, i) => s + i.subtotal, 0);
    const units = coinItems.reduce((s, i) => s + i.quantity, 0);

    const firstHalfRev = coinItems
      .filter((i) => i.order_date <= midDate)
      .reduce((s, i) => s + i.subtotal, 0);
    const secondHalfRev = coinItems
      .filter((i) => i.order_date > midDate)
      .reduce((s, i) => s + i.subtotal, 0);

    let productSalesChangePercent = 0;
    if (firstHalfRev > 0) {
      productSalesChangePercent = Number((((secondHalfRev - firstHalfRev) / firstHalfRev) * 100).toFixed(1));
    } else if (secondHalfRev > 0) {
      productSalesChangePercent = 100;
    }

    const coinTrends = db.marketTrends.filter(
      (mt) => mt.coin_id === coin.id && mt.date >= fromDate && mt.date <= toDate
    );
    const coinPriceChangePercent = Number(
      coinTrends.reduce((sum, t) => sum + t.price_change_percent, 0).toFixed(1)
    );

    return {
      symbol: coin.symbol,
      name: coin.name,
      accentHex: coin.accent_hex,
      revenue,
      unitsSold: units,
      coinPriceChangePercent,
      productSalesChangePercent,
    };
  });

  const topPerformingCoins = [...coinComparison].sort((a, b) => b.revenue - a.revenue);
  const topCoin = topPerformingCoins[0] ?? {
    symbol: 'N/A',
    name: 'None',
    revenue: 0,
    unitsSold: 0,
  };

  const categoryRevenue = [...db.categories]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cat) => {
      const catItems = nonCancelledItems.filter((i) => i.category_name === cat.name);
      return {
        category: cat.name,
        revenue: catItems.reduce((s, i) => s + i.subtotal, 0),
        unitsSold: catItems.reduce((s, i) => s + i.quantity, 0),
      };
    });

  const dailyMap = new Map<string, { revenue: number; orderIds: Set<number> }>();
  const cursor = new Date(`${fromDate}T00:00:00Z`);
  const endCursor = new Date(`${toDate}T00:00:00Z`);
  let guard = 0;
  while (cursor <= endCursor && guard < 366) {
    dailyMap.set(cursor.toISOString().slice(0, 10), { revenue: 0, orderIds: new Set() });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard++;
  }
  for (const item of nonCancelledItems) {
    const entry = dailyMap.get(item.order_date) ?? { revenue: 0, orderIds: new Set<number>() };
    entry.revenue += item.subtotal;
    entry.orderIds.add(item.order_id);
    dailyMap.set(item.order_date, entry);
  }
  const revenuePerDay = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    revenue: val.revenue,
    orders: val.orderIds.size,
  }));

  const standardSizes = ['XS', 'S', 'M', 'L', 'XL', 'One Size'];
  const salesBySize = standardSizes.map((sz) => ({
    size: sz,
    units: nonCancelledItems.filter((i) => i.size === sz).reduce((s, i) => s + i.quantity, 0),
    revenue: nonCancelledItems.filter((i) => i.size === sz).reduce((s, i) => s + i.subtotal, 0),
  }));

  const orderStatuses: OrderStatus[] = ['Pending', 'Shipped', 'Delivered', 'Cancelled'];
  const orderStatusBreakdown = orderStatuses.map((st) => ({
    status: st,
    count: matchingOrders.filter((o) => o.status === st).length,
  }));

  return {
    disclaimer: 'Demo / Simulated Sales & Market Data',
    filters: {
      from_date: fromDate,
      to_date: toDate,
      coin: coinFilter,
    },
    kpis: {
      totalRevenue,
      totalOrders,
      averageOrderValue,
      topCoin: {
        symbol: topCoin.symbol,
        name: topCoin.name,
        revenue: topCoin.revenue,
        unitsSold: topCoin.unitsSold,
      },
    },
    charts: {
      coinVsSales: coinComparison,
      topPerformingCoins,
      categoryRevenue,
      revenuePerDay,
      salesBySize,
      orderStatusBreakdown,
    },
  };
}

// ============================================================================
// ADMIN MANAGEMENT OPERATIONS
// ============================================================================

export function storeAdminGetOrders(filters?: { status?: string; q?: string }): { orders: Order[] } {
  const db = loadDb();
  requireAdminUser(db);

  const status = filters?.status?.trim() ?? '';
  const q = filters?.q?.trim().toLowerCase() ?? '';

  const orders = db.orders
    .filter((o) => {
      if (status && status !== 'ALL' && o.status !== status) return false;
      if (q && !`${o.order_code} ${o.full_name} ${o.city} ${o.phone}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
    .map((o) => hydrateOrder(db, o));

  return { orders };
}

export function storeAdminUpdateOrderStatus(orderId: number, nextStatus: OrderStatus): { order: Order } {
  const db = loadDb();
  requireAdminUser(db);

  const order = db.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');

  const items = db.orderItems.filter((oi) => oi.order_id === orderId);

  if (nextStatus === 'Cancelled' && order.stock_restored === 0) {
    for (const item of items) {
      const prod = db.products.find((p) => p.id === item.product_id);
      if (prod) prod.stock += item.quantity;
    }
    order.stock_restored = 1;
  } else if (nextStatus !== 'Cancelled' && order.status === 'Cancelled' && order.stock_restored === 1) {
    for (const item of items) {
      const prod = db.products.find((p) => p.id === item.product_id);
      if (!prod || prod.stock < item.quantity) {
        throw new Error(`Insufficient stock to reactivate order (${prod?.name ?? 'item'}).`);
      }
    }
    for (const item of items) {
      const prod = db.products.find((p) => p.id === item.product_id);
      if (prod) prod.stock -= item.quantity;
    }
    order.stock_restored = 0;
  }

  order.status = nextStatus;
  saveDb(db);
  return { order: hydrateOrder(db, order) };
}

export function storeAdminSaveProduct(
  productId: number | null,
  payload: {
    name: string;
    description: string;
    coin_id: number;
    category_id: number;
    price: number;
    stock: number;
    size: string;
    colour: string;
    image_url: string;
    is_featured: boolean;
  }
): { product: Product } {
  const db = loadDb();
  requireAdminUser(db);

  const cleanName = payload.name.trim();
  const cleanDesc = payload.description.trim();
  const priceNum = Math.round(Number(payload.price));
  const stockNum = Math.round(Number(payload.stock));

  if (
    !cleanName ||
    !cleanDesc ||
    !Number.isInteger(payload.coin_id) ||
    !Number.isInteger(payload.category_id) ||
    !Number.isFinite(priceNum) ||
    priceNum < 0 ||
    !Number.isFinite(stockNum) ||
    stockNum < 0 ||
    !isValidImageUrl(payload.image_url)
  ) {
    throw new Error(
      'Provide valid name, description, coin, category, non-negative price/stock, and http(s) or local asset image URL.'
    );
  }

  if (productId === null) {
    const newProd: StoredProduct = {
      id: db.nextIds.product++,
      name: cleanName,
      description: cleanDesc,
      coin_id: payload.coin_id,
      category_id: payload.category_id,
      price: priceNum,
      stock: stockNum,
      size: payload.size.trim(),
      colour: payload.colour.trim(),
      image_url: payload.image_url.trim(),
      is_featured: payload.is_featured ? 1 : 0,
      created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    };
    db.products.push(newProd);
    saveDb(db);
    return { product: hydrateProduct(db, newProd) };
  }

  const existing = db.products.find((p) => p.id === productId);
  if (!existing) throw new Error('Product not found.');

  existing.name = cleanName;
  existing.description = cleanDesc;
  existing.coin_id = payload.coin_id;
  existing.category_id = payload.category_id;
  existing.price = priceNum;
  existing.stock = stockNum;
  existing.size = payload.size.trim();
  existing.colour = payload.colour.trim();
  existing.image_url = payload.image_url.trim();
  existing.is_featured = payload.is_featured ? 1 : 0;

  saveDb(db);
  return { product: hydrateProduct(db, existing) };
}

export function storeAdminDeleteProduct(productId: number): { deleted: boolean } {
  const db = loadDb();
  requireAdminUser(db);

  if (db.orderItems.some((oi) => oi.product_id === productId)) {
    throw new Error('Cannot delete a product linked to existing order history. Set stock to 0 instead.');
  }

  const prevLen = db.products.length;
  db.products = db.products.filter((p) => p.id !== productId);
  if (db.products.length === prevLen) throw new Error('Product not found.');
  db.cartItems = db.cartItems.filter((ci) => ci.product_id !== productId);
  saveDb(db);
  return { deleted: true };
}

export function storeAdminAddCategory(name: string): { category: Category } {
  const db = loadDb();
  requireAdminUser(db);

  const clean = name.trim();
  if (clean.length < 2) throw new Error('Category name must be at least 2 characters.');
  if (db.categories.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error('Category already exists.');
  }

  const category: Category = {
    id: db.nextIds.category++,
    name: clean,
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
  };
  db.categories.push(category);
  saveDb(db);
  return { category };
}

export function storeAdminAddCoinTheme(payload: {
  symbol: string;
  name: string;
  accent_hex: string;
}): { coin: CoinTheme } {
  const db = loadDb();
  requireAdminUser(db);

  const symbol = payload.symbol.trim().toUpperCase();
  const name = payload.name.trim();
  const accentHex = payload.accent_hex.trim() || '#2563EB';
  if (!/^[A-Z0-9]{2,8}$/.test(symbol) || name.length < 2 || !/^#[0-9A-Fa-f]{6}$/.test(accentHex)) {
    throw new Error('Provide valid coin symbol (2–8 uppercase chars), name, and hex color.');
  }
  if (db.coinThemes.some((c) => c.symbol.toUpperCase() === symbol)) {
    throw new Error('Coin theme symbol already exists.');
  }

  const coin: CoinTheme = {
    id: db.nextIds.coin++,
    symbol,
    name,
    accent_hex: accentHex,
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
  };
  db.coinThemes.push(coin);
  saveDb(db);
  return { coin };
}

export function storeAdminSimulateOrder(coin: string): {
  order: {
    id: number;
    order_code: string;
    product_name: string;
    coin_symbol: string;
    quantity: number;
    total_amount: number;
  };
} {
  const db = loadDb();
  const admin = requireAdminUser(db);

  const requested = coin.trim().toUpperCase();
  const hydrated = db.products.map((p) => hydrateProduct(db, p));
  const candidates =
    requested && requested !== 'ALL'
      ? hydrated.filter((p) => p.coin_symbol.toUpperCase() === requested)
      : hydrated.filter((p) => p.coin_symbol === 'SOL' || p.coin_symbol === 'BTC');

  const pool = candidates.length > 0 ? candidates : hydrated;
  if (pool.length === 0) throw new Error('No product available for simulation.');

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  const quantity = 2;
  const subtotal = chosen.price * quantity;
  const orderId = db.nextIds.order++;
  const orderCode = `CM-${1000 + orderId}`;
  const cities = ['Karachi', 'Lahore', 'Islamabad'];
  const nowTs = new Date().toISOString().replace('T', ' ').slice(0, 19);

  db.orders.push({
    id: orderId,
    order_code: orderCode,
    user_id: admin.id,
    full_name: 'Bull Run Demo Buyer',
    phone: '+92-300-5550199',
    address: 'Demo Presentation Plaza, Tech District',
    city: cities[orderId % cities.length],
    total_amount: subtotal,
    payment_method: 'COD',
    status: 'Delivered',
    stock_restored: 0,
    is_demo: 1,
    created_at: nowTs,
  });

  db.orderItems.push({
    id: db.nextIds.orderItem++,
    order_id: orderId,
    product_id: chosen.id,
    quantity,
    price_at_purchase: chosen.price,
    subtotal,
  });

  saveDb(db);

  return {
    order: {
      id: orderId,
      order_code: orderCode,
      product_name: chosen.name,
      coin_symbol: chosen.coin_symbol,
      quantity,
      total_amount: subtotal,
    },
  };
}
