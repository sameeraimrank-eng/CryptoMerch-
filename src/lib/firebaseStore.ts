import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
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
import {
  auth,
  BOOTSTRAP_ADMIN_EMAILS,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function toSafeUsername(email: string, uid: string): string {
  const local = (email.split('@')[0] || 'member').toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const trimmed = local.replace(/^_+|_+$/g, '') || 'member';
  const base = trimmed.slice(0, 28);
  const suffix = uid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
  const combined = `${base}_${suffix}`;
  return combined.length >= 2 ? combined.slice(0, 40) : `user_${suffix || '01'}`;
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

function mapProductDoc(data: Record<string, unknown>): Product {
  return {
    id: Number(data.id),
    name: String(data.name ?? ''),
    description: String(data.description ?? ''),
    coin_id: Number(data.coinId),
    category_id: Number(data.categoryId),
    price: Number(data.price),
    stock: Number(data.stock),
    size: String(data.size ?? 'M'),
    colour: String(data.colour ?? 'Obsidian Black'),
    image_url: String(data.imageUrl ?? ''),
    is_featured: Number(data.isFeatured ?? 0),
    created_at: toIsoString(data.createdAt),
    coin_symbol: String(data.coinSymbol ?? 'BTC'),
    coin_name: String(data.coinName ?? 'Bitcoin'),
    coin_accent: String(data.coinAccent ?? '#F7931A'),
    category_name: String(data.categoryName ?? 'Apparel'),
  };
}

function mapOrderDoc(data: Record<string, unknown>): Order {
  const rawItems = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];
  const items: OrderItem[] = rawItems.map((it, idx) => ({
    id: Number(it.id ?? idx + 1),
    order_id: Number(data.id),
    product_id: Number(it.productId ?? 0),
    quantity: Number(it.quantity ?? 1),
    price_at_purchase: Number(it.priceAtPurchase ?? 0),
    subtotal: Number(it.subtotal ?? 0),
    product_name: String(it.productName ?? 'Merchandise Item'),
    size: String(it.size ?? 'M'),
    colour: String(it.colour ?? 'Black'),
    image_url: it.imageUrl ? String(it.imageUrl) : undefined,
    coin_symbol: String(it.coinSymbol ?? 'BTC'),
  }));

  return {
    id: Number(data.id),
    order_code: String(data.orderCode ?? ''),
    user_id: data.userId ? String(data.userId) : null,
    full_name: String(data.fullName ?? ''),
    phone: String(data.phone ?? ''),
    address: String(data.address ?? ''),
    city: String(data.city ?? ''),
    total_amount: Number(data.totalAmount ?? 0),
    payment_method: String(data.paymentMethod ?? 'Cash on Delivery (COD)'),
    status: (data.status as OrderStatus) ?? 'Pending',
    is_demo: Number(data.isDemo ?? 0),
    created_at: data.orderDate ? `${String(data.orderDate)}T12:00:00Z` : toIsoString(data.createdAt),
    account_username: data.accountUsername ? String(data.accountUsername) : undefined,
    account_email: data.accountEmail ? String(data.accountEmail) : undefined,
    items,
  };
}

function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  const lower = (email ?? '').toLowerCase();
  return BOOTSTRAP_ADMIN_EMAILS.some((adminEmail) => adminEmail.toLowerCase() === lower);
}

async function checkIsCurrentUserAdmin(): Promise<boolean> {
  const current = auth.currentUser;
  if (!current) return false;
  const lower = (current.email ?? '').toLowerCase();
  if (lower === 'khan12@gmail.com') {
    return true;
  }
  if (current.emailVerified && lower === 'sameerakhilji818@gmail.com') {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', current.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

const profileInFlight = new Map<string, Promise<User>>();
let pendingRegistrationMeta: { email: string; fullName: string; username?: string } | null = null;

function sanitizeUsernameInput(raw: string | undefined, email: string, uid: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (cleaned.length >= 2) return cleaned;
  return toSafeUsername(email, uid);
}

function mapFirebaseAuthError(err: unknown, fallback: string): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  const msg = err instanceof Error ? err.message : fallback;

  if (code === 'auth/operation-not-allowed' || msg.includes('auth/operation-not-allowed')) {
    return new Error(
      'Email/Password sign-in is not enabled in Firebase Authentication yet. Enable it under Firebase Console → Authentication → Sign-in method → Email/Password, or use Continue with Google.'
    );
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    return new Error(
      `Domain "${window.location.hostname}" is not authorized in Firebase Authentication yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.`
    );
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('auth/invalid-credential')
  ) {
    return new Error('Invalid email or password.');
  }
  if (code === 'auth/email-already-in-use' || msg.includes('auth/email-already-in-use')) {
    return new Error('An account with this email already exists. Try signing in instead.');
  }
  if (code === 'auth/weak-password' || msg.includes('auth/weak-password')) {
    return new Error('Password must be at least 6 characters.');
  }
  if (code === 'auth/invalid-email' || msg.includes('auth/invalid-email')) {
    return new Error('Please enter a valid email address.');
  }
  if (code === 'auth/popup-closed-by-user' || msg.includes('auth/popup-closed-by-user')) {
    return new Error('Google sign-in popup was closed before completing.');
  }
  if (code === 'auth/popup-blocked' || msg.includes('auth/popup-blocked')) {
    return new Error('Sign-in popup was blocked by your browser. Please allow pop-ups for this site and try again.');
  }
  if (code === 'auth/cancelled-popup-request' || msg.includes('auth/cancelled-popup-request')) {
    return new Error('Another sign-in window is already open. Please complete or close it and try again.');
  }
  if (code === 'auth/network-request-failed' || msg.includes('auth/network-request-failed')) {
    return new Error('Network error while connecting to Firebase Authentication. Please check your connection.');
  }
  if (
    code === 'auth/account-exists-with-different-credential' ||
    msg.includes('auth/account-exists-with-different-credential')
  ) {
    return new Error('An account with this email already exists with a different sign-in method.');
  }
  return err instanceof Error ? err : new Error(fallback);
}

async function ensureUserProfile(uid: string, email: string, displayName: string): Promise<User> {
  const existing = profileInFlight.get(uid);
  if (existing) return existing;

  const task = (async (): Promise<User> => {
    const isAdminUser = await checkIsCurrentUserAdmin();
    const desiredRole: 'admin' | 'customer' = isAdminUser ? 'admin' : 'customer';

    if (isAdminUser) {
      try {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            email: email.toLowerCase(),
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        if (!isBootstrapAdminEmail(email)) {
          handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
        } else {
          console.warn('Bootstrap admin marker sync skipped:', err);
        }
      }
    }

    const userRef = doc(db, 'users', uid);
    try {
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        const meta =
          pendingRegistrationMeta && pendingRegistrationMeta.email.toLowerCase() === email.toLowerCase()
            ? pendingRegistrationMeta
            : null;
        const fullName = (meta?.fullName || displayName || email.split('@')[0] || 'Customer').trim().slice(0, 100);
        const username = sanitizeUsernameInput(meta?.username, email, uid);
        await setDoc(userRef, {
          uid,
          fullName,
          username,
          email: email.toLowerCase(),
          role: desiredRole,
          createdAt: serverTimestamp(),
        });
        return {
          id: uid,
          full_name: fullName,
          username,
          email: email.toLowerCase(),
          role: desiredRole,
        };
      }

      const data = userSnap.data();
      const role: 'admin' | 'customer' = isAdminUser || data.role === 'admin' ? 'admin' : 'customer';
      return {
        id: uid,
        full_name: String(data.fullName ?? displayName ?? 'Customer'),
        username: String(data.username ?? toSafeUsername(email, uid)),
        email: String(data.email ?? email),
        role,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  })().finally(() => {
    profileInFlight.delete(uid);
  });

  profileInFlight.set(uid, task);
  return task;
}

const DEFAULT_CATEGORIES = [
  { id: 1, name: 'Hoodie' },
  { id: 2, name: 'T-Shirt' },
  { id: 3, name: 'Mug' },
];

const DEFAULT_COIN_THEMES = [
  { id: 1, symbol: 'BTC', name: 'Bitcoin', accentHex: '#F7931A' },
  { id: 2, symbol: 'ETH', name: 'Ethereum', accentHex: '#627EEA' },
  { id: 3, symbol: 'SOL', name: 'Solana', accentHex: '#14F195' },
  { id: 4, symbol: 'DOGE', name: 'Dogecoin', accentHex: '#C2A633' },
  { id: 5, symbol: 'WEB3', name: 'Web3', accentHex: '#2563EB' },
];

const DEFAULT_RAW_PRODUCTS = [
  {
    id: 1,
    name: 'Genesis Block Heavyweight Hoodie',
    description:
      '460 GSM brushed organic fleece hoodie featuring an embossed brushed-gold Bitcoin geometric chest crest and double-lined hood.',
    coin: 'BTC',
    category: 'Hoodie',
    price: 7490,
    stock: 24,
    size: 'L',
    colour: 'Obsidian Black',
    imageUrl: '/src/assets/images/product_btc_hoodie_1797104687730.jpg',
    isFeatured: 1,
  },
  {
    id: 2,
    name: 'Ether Shard Architectural Tee',
    description:
      '280 GSM boxy-fit combed cotton crewneck t-shirt finished with a silver-blue Ethereum geometric linework emblem.',
    coin: 'ETH',
    category: 'T-Shirt',
    price: 3290,
    stock: 38,
    size: 'M',
    colour: 'Slate Charcoal',
    imageUrl: '/src/assets/images/product_eth_tshirt_1797104688270.jpg',
    isFeatured: 1,
  },
  {
    id: 3,
    name: 'Solana Velocity Fleece Hoodie',
    description:
      'Deep navy heavyweight pullover hoodie with high-density teal-cobalt Solana parallel bar embroidery and ribbed cuffs.',
    coin: 'SOL',
    category: 'Hoodie',
    price: 7890,
    stock: 18,
    size: 'XL',
    colour: 'Deep Navy',
    imageUrl: '/src/assets/images/product_sol_hoodie_1797104686782.jpg',
    isFeatured: 1,
  },
  {
    id: 4,
    name: 'Doge Standard Organic Tee',
    description:
      'Relaxed-fit off-white organic jersey t-shirt printed with warm amber-gold Shiba geometric line art on the left chest.',
    coin: 'DOGE',
    category: 'T-Shirt',
    price: 2990,
    stock: 42,
    size: 'S',
    colour: 'Chalk White',
    imageUrl: '/src/assets/images/product_doge_tshirt_1797104686472.jpg',
    isFeatured: 1,
  },
  {
    id: 5,
    name: 'Web3 Consensus Stoneware Mug',
    description:
      '350ml matte obsidian stoneware mug with a subtle electric-blue cryptographic node mesh etching. Dishwasher safe.',
    coin: 'WEB3',
    category: 'Mug',
    price: 1850,
    stock: 55,
    size: 'One Size',
    colour: 'Obsidian Black',
    imageUrl: '/src/assets/images/product_web3_mug_1797104687603.jpg',
    isFeatured: 1,
  },
  {
    id: 6,
    name: 'Satoshi Ledger Pullover Hoodie',
    description:
      'Structured 440 GSM charcoal fleece hoodie with tonal stitched cryptographic coordinates along the sleeve cuff.',
    coin: 'BTC',
    category: 'Hoodie',
    price: 7290,
    stock: 16,
    size: 'M',
    colour: 'Slate Charcoal',
    imageUrl: 'svg:hoodie:BTC:#1E293B',
    isFeatured: 1,
  },
  {
    id: 7,
    name: 'Beacon Chain Boxy Tee',
    description:
      'Dropped-shoulder midnight navy tee cut from ring-spun Pakistani cotton with minimalist Ethereum diamond back print.',
    coin: 'ETH',
    category: 'T-Shirt',
    price: 3490,
    stock: 27,
    size: 'L',
    colour: 'Deep Navy',
    imageUrl: 'svg:tshirt:ETH:#0F172A',
    isFeatured: 0,
  },
  {
    id: 8,
    name: 'Validator Node Ceramic Mug',
    description:
      'Kiln-fired pale stone ceramic mug celebrating 21 million hard-cap scarcity with gold foil rim detailing.',
    coin: 'BTC',
    category: 'Mug',
    price: 1690,
    stock: 34,
    size: 'One Size',
    colour: 'Chalk White',
    imageUrl: 'svg:mug:BTC:#F8FAFC',
    isFeatured: 0,
  },
  {
    id: 9,
    name: 'Proof of History Oversized Tee',
    description:
      'Lightweight breathable cotton tee in deep teal-slate featuring crisp Solana block-time typography on the hem.',
    coin: 'SOL',
    category: 'T-Shirt',
    price: 3190,
    stock: 22,
    size: 'XS',
    colour: 'Teal Slate',
    imageUrl: 'svg:tshirt:SOL:#115E59',
    isFeatured: 0,
  },
  {
    id: 10,
    name: 'Much Wow Heavy Hoodie',
    description:
      'Warm sand heavyweight fleece hoodie with clean embroidered amber-gold emblem for laid-back studio sessions.',
    coin: 'DOGE',
    category: 'Hoodie',
    price: 6890,
    stock: 14,
    size: 'L',
    colour: 'Warm Sand',
    imageUrl: 'svg:hoodie:DOGE:#D6D3D1',
    isFeatured: 0,
  },
  {
    id: 11,
    name: 'Decentralized Builder Hoodie',
    description:
      'Deep slate builder hoodie designed for late-night protocol shipping with reinforced kangaroo pocket stitching.',
    coin: 'WEB3',
    category: 'Hoodie',
    price: 7590,
    stock: 19,
    size: 'XL',
    colour: 'Slate Charcoal',
    imageUrl: 'svg:hoodie:WEB3:#0F172A',
    isFeatured: 0,
  },
  {
    id: 12,
    name: 'Gas Fee Survivor Ceramic Mug',
    description:
      'Cobalt blue glazed ceramic desk mug for early-morning mempool monitoring. Currently awaiting restock.',
    coin: 'ETH',
    category: 'Mug',
    price: 1790,
    stock: 0,
    size: 'One Size',
    colour: 'Cobalt Blue',
    imageUrl: 'svg:mug:ETH:#1D4ED8',
    isFeatured: 0,
  },
];

const DEFAULT_TREND_PROFILES: Record<string, { base: number; rally: number; notes: string }> = {
  BTC: { base: 0.35, rally: 1.45, notes: 'Spot ETF inflows & halving cycle momentum' },
  ETH: { base: 0.2, rally: 0.85, notes: 'Layer-2 blob fee growth & staking demand' },
  SOL: { base: 0.4, rally: 2.15, notes: 'DEX volume breakout & ecosystem rally' },
  DOGE: { base: 0.15, rally: 1.05, notes: 'Social sentiment spike & retail volume' },
  WEB3: { base: 0.1, rally: 0.6, notes: 'Developer tooling & infrastructure adoption' },
};

const DEFAULT_DEMO_SPECS: Array<{
  id: number;
  prodId: number;
  qty: number;
  daysAgo: number;
  status: OrderStatus;
  buyer: string;
  city: string;
}> = [
  { id: 1, prodId: 1, qty: 1, daysAgo: 26, status: 'Delivered', buyer: 'Ahsan Raza', city: 'Lahore' },
  { id: 2, prodId: 2, qty: 2, daysAgo: 24, status: 'Delivered', buyer: 'Zoya Tariq', city: 'Karachi' },
  { id: 3, prodId: 3, qty: 1, daysAgo: 22, status: 'Delivered', buyer: 'Hamza Siddiqui', city: 'Islamabad' },
  { id: 4, prodId: 4, qty: 1, daysAgo: 20, status: 'Cancelled', buyer: 'Sana Farooq', city: 'Rawalpindi' },
  { id: 5, prodId: 5, qty: 2, daysAgo: 18, status: 'Delivered', buyer: 'Ahsan Raza', city: 'Lahore' },
  { id: 6, prodId: 6, qty: 1, daysAgo: 16, status: 'Delivered', buyer: 'Zoya Tariq', city: 'Karachi' },
  { id: 7, prodId: 1, qty: 2, daysAgo: 13, status: 'Delivered', buyer: 'Hamza Siddiqui', city: 'Islamabad' },
  { id: 8, prodId: 3, qty: 2, daysAgo: 11, status: 'Delivered', buyer: 'Sana Farooq', city: 'Multan' },
  { id: 9, prodId: 9, qty: 2, daysAgo: 9, status: 'Shipped', buyer: 'Ahsan Raza', city: 'Lahore' },
  { id: 10, prodId: 7, qty: 1, daysAgo: 8, status: 'Delivered', buyer: 'Zoya Tariq', city: 'Karachi' },
  { id: 11, prodId: 3, qty: 1, daysAgo: 6, status: 'Delivered', buyer: 'Hamza Siddiqui', city: 'Islamabad' },
  { id: 12, prodId: 10, qty: 1, daysAgo: 5, status: 'Shipped', buyer: 'Sana Farooq', city: 'Faisalabad' },
  { id: 13, prodId: 8, qty: 2, daysAgo: 4, status: 'Delivered', buyer: 'Ahsan Raza', city: 'Lahore' },
  { id: 14, prodId: 11, qty: 1, daysAgo: 3, status: 'Pending', buyer: 'Zoya Tariq', city: 'Karachi' },
  { id: 15, prodId: 3, qty: 2, daysAgo: 2, status: 'Delivered', buyer: 'Hamza Siddiqui', city: 'Islamabad' },
  { id: 16, prodId: 1, qty: 1, daysAgo: 1, status: 'Pending', buyer: 'Sana Farooq', city: 'Lahore' },
  { id: 17, prodId: 2, qty: 2, daysAgo: 1, status: 'Delivered', buyer: 'Ahsan Raza', city: 'Karachi' },
  { id: 18, prodId: 9, qty: 1, daysAgo: 0, status: 'Delivered', buyer: 'Zoya Tariq', city: 'Islamabad' },
];

function buildDefaultProductsList(): Product[] {
  const coinBySymbol = new Map(DEFAULT_COIN_THEMES.map((c) => [c.symbol, c]));
  const catByName = new Map(DEFAULT_CATEGORIES.map((c) => [c.name, c]));
  const nowIso = new Date().toISOString();
  return DEFAULT_RAW_PRODUCTS.map((p) => {
    const coin = coinBySymbol.get(p.coin)!;
    const cat = catByName.get(p.category)!;
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      coin_id: coin.id,
      category_id: cat.id,
      price: p.price,
      stock: p.stock,
      size: p.size,
      colour: p.colour,
      image_url: p.imageUrl,
      is_featured: p.isFeatured,
      created_at: nowIso,
      coin_symbol: coin.symbol,
      coin_name: coin.name,
      coin_accent: coin.accentHex,
      category_name: cat.name,
    };
  });
}

function buildDefaultCoinTrendPoints(coinId: number, symbol: string): Array<{ date: string; priceChangePercent: number }> {
  const prof = DEFAULT_TREND_PROFILES[symbol] ?? { base: 0.2, rally: 0.9, notes: '' };
  const points: Array<{ date: string; priceChangePercent: number }> = [];
  for (let day = 29; day >= 0; day--) {
    const isSecondHalf = day < 15;
    const wave = Math.sin((29 - day) * 0.45 + coinId) * 0.35;
    const pct = Number(((isSecondHalf ? prof.rally : prof.base) + wave).toFixed(2));
    points.push({ date: isoDateDaysAgo(day), priceChangePercent: pct });
  }
  return points;
}

function buildDefaultDemoOrderMetrics(): Array<Record<string, unknown>> {
  const productLookup = new Map(DEFAULT_RAW_PRODUCTS.map((p) => [p.id, p]));
  return DEFAULT_DEMO_SPECS.map((spec) => {
    const prod = productLookup.get(spec.prodId)!;
    const subtotal = prod.price * spec.qty;
    return {
      orderId: spec.id,
      orderDate: isoDateDaysAgo(spec.daysAgo),
      status: spec.status,
      totalAmount: subtotal,
      isDemo: 1,
      items: [
        {
          coinSymbol: prod.coin,
          categoryName: prod.category,
          size: prod.size,
          quantity: spec.qty,
          subtotal,
        },
      ],
    };
  });
}

async function isDatabaseSeeded(): Promise<boolean> {
  try {
    const seedSnap = await getDoc(doc(db, 'meta', 'seed'));
    return seedSnap.exists() && seedSnap.data().seeded === true;
  } catch {
    return false;
  }
}

let seedInFlight: Promise<boolean> | null = null;

export async function ensureFirestoreSeeded(): Promise<boolean> {
  if (seedInFlight) return seedInFlight;

  seedInFlight = (async () => {
    const isAdminUser = await checkIsCurrentUserAdmin();
    if (!isAdminUser || !auth.currentUser) {
      return false;
    }

    try {
      const existingProducts = await getDocs(query(collection(db, 'products'), limit(1)));
      if (!existingProducts.empty) {
        return false;
      }

      const seedMetaSnap = await getDoc(doc(db, 'meta', 'seed'));
      if (seedMetaSnap.exists() && seedMetaSnap.data().seeded === true && !existingProducts.empty) {
        return false;
      }

      const batch = writeBatch(db);

      for (const cat of DEFAULT_CATEGORIES) {
        batch.set(doc(db, 'categories', String(cat.id)), {
          id: cat.id,
          name: cat.name,
          createdAt: serverTimestamp(),
        });
      }

      for (const coin of DEFAULT_COIN_THEMES) {
        batch.set(doc(db, 'coin_themes', String(coin.id)), {
          id: coin.id,
          symbol: coin.symbol,
          name: coin.name,
          accentHex: coin.accentHex,
          createdAt: serverTimestamp(),
        });
      }

      const coinBySymbol = new Map(DEFAULT_COIN_THEMES.map((c) => [c.symbol, c]));
      const catByName = new Map(DEFAULT_CATEGORIES.map((c) => [c.name, c]));
      const productLookup = new Map<number, (typeof DEFAULT_RAW_PRODUCTS)[number]>();

      for (const p of DEFAULT_RAW_PRODUCTS) {
        const coin = coinBySymbol.get(p.coin)!;
        const cat = catByName.get(p.category)!;
        productLookup.set(p.id, p);
        batch.set(doc(db, 'products', String(p.id)), {
          id: p.id,
          name: p.name,
          description: p.description,
          coinId: coin.id,
          coinSymbol: coin.symbol,
          coinName: coin.name,
          coinAccent: coin.accentHex,
          categoryId: cat.id,
          categoryName: cat.name,
          price: p.price,
          stock: p.stock,
          size: p.size,
          colour: p.colour,
          imageUrl: p.imageUrl,
          isFeatured: p.isFeatured,
          createdAt: serverTimestamp(),
        });
      }

      for (const coin of DEFAULT_COIN_THEMES) {
        const prof = DEFAULT_TREND_PROFILES[coin.symbol];
        batch.set(doc(db, 'coin_trends', coin.symbol), {
          symbol: coin.symbol,
          name: coin.name,
          accentHex: coin.accentHex,
          notes: prof.notes,
          points: buildDefaultCoinTrendPoints(coin.id, coin.symbol),
          updatedAt: serverTimestamp(),
        });
      }

      for (const spec of DEFAULT_DEMO_SPECS) {
        const prod = productLookup.get(spec.prodId)!;
        const subtotal = prod.price * spec.qty;
        const orderDate = isoDateDaysAgo(spec.daysAgo);
        const orderCode = `CM-DEMO-${String(spec.id).padStart(3, '0')}`;

        batch.set(doc(db, 'orders', String(spec.id)), {
          id: spec.id,
          orderCode,
          userId: auth.currentUser.uid,
          fullName: spec.buyer,
          phone: `+92 300 ${1000000 + spec.id * 17321}`,
          address: `House ${10 + spec.id}, Block ${String.fromCharCode(65 + (spec.id % 5))}, DHA`,
          city: spec.city,
          totalAmount: subtotal,
          paymentMethod: 'Cash on Delivery (COD)',
          status: spec.status,
          stockRestored: false,
          isDemo: 1,
          orderDate,
          accountUsername: 'demo_buyer',
          accountEmail: 'demo@cryptomerch.store',
          items: [
            {
              id: spec.id,
              productId: prod.id,
              quantity: spec.qty,
              priceAtPurchase: prod.price,
              subtotal,
              productName: prod.name,
              size: prod.size,
              colour: prod.colour,
              imageUrl: prod.imageUrl,
              coinSymbol: prod.coin,
              categoryName: prod.category,
            },
          ],
          createdAt: serverTimestamp(),
        });

        batch.set(doc(db, 'order_metrics', String(spec.id)), {
          orderId: spec.id,
          orderDate,
          status: spec.status,
          totalAmount: subtotal,
          isDemo: 1,
          items: [
            {
              coinSymbol: prod.coin,
              categoryName: prod.category,
              size: prod.size,
              quantity: spec.qty,
              subtotal,
            },
          ],
          createdAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'meta', 'seed'), {
        seeded: true,
        seededAt: serverTimestamp(),
      });

      await batch.commit();
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      seedInFlight = null;
    }
  })();

  return seedInFlight;
}

// ============================================================================
// AUTHENTICATION (Firebase Email/Password + Google Sign-In)
// ============================================================================

export function subscribeToFirebaseAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, async (fbUser) => {
    if (!fbUser) {
      callback(null);
      return;
    }
    try {
      const profile = await ensureUserProfile(fbUser.uid, fbUser.email ?? '', fbUser.displayName ?? '');
      if (profile.role === 'admin') {
        await ensureFirestoreSeeded();
      }
      callback(profile);
    } catch (err) {
      console.error('Auth listener profile load failed:', err);
      callback(null);
    }
  });
}

export async function fbGetAuthMe(): Promise<{ user: User | null; adminConfigured: boolean }> {
  await auth.authStateReady();
  const fbUser = auth.currentUser;
  if (!fbUser) {
    return { user: null, adminConfigured: true };
  }
  const user = await ensureUserProfile(fbUser.uid, fbUser.email ?? '', fbUser.displayName ?? '');
  if (user.role === 'admin') {
    await ensureFirestoreSeeded();
  }
  return { user, adminConfigured: true };
}

export async function fbSignInWithGoogle(options?: { requireAdmin?: boolean }): Promise<{ user: User }> {
  try {
    const credential = await signInWithPopup(auth, googleAuthProvider);
    const fbUser = credential.user;
    const user = await ensureUserProfile(fbUser.uid, fbUser.email ?? '', fbUser.displayName ?? '');
    if (options?.requireAdmin && user.role !== 'admin') {
      await signOut(auth);
      throw new Error('This Google account does not have administrator privileges in Firestore.');
    }
    if (user.role === 'admin') {
      await ensureFirestoreSeeded();
    }
    return { user };
  } catch (err) {
    if (err instanceof Error && err.message.includes('administrator privileges')) {
      throw err;
    }
    throw mapFirebaseAuthError(err, 'Google sign-in failed.');
  }
}

export async function fbLoginWithEmail(email: string, password: string): Promise<{ user: User }> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    throw new Error('Please enter both your email and password.');
  }
  try {
    const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const fbUser = credential.user;
    const user = await ensureUserProfile(fbUser.uid, fbUser.email ?? cleanEmail, fbUser.displayName ?? '');
    if (user.role === 'admin') {
      await ensureFirestoreSeeded();
    }
    return { user };
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Unable to sign in.');
  }
}

export async function fbRegisterWithEmail(payload: {
  full_name: string;
  username?: string;
  email: string;
  password: string;
}): Promise<{ user: User }> {
  const cleanName = payload.full_name.trim();
  const cleanEmail = payload.email.trim();
  if (cleanName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }
  if (!cleanEmail) {
    throw new Error('Please enter a valid email address.');
  }
  if (payload.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  pendingRegistrationMeta = {
    email: cleanEmail.toLowerCase(),
    fullName: cleanName,
    username: payload.username,
  };
  try {
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, payload.password);
    const fbUser = credential.user;
    try {
      await updateProfile(fbUser, { displayName: cleanName });
    } catch {
      // Display name sync on Auth profile is best-effort; Firestore users/{uid} holds the profile.
    }
    const user = await ensureUserProfile(fbUser.uid, fbUser.email ?? cleanEmail, cleanName);
    return { user };
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Unable to create account.');
  } finally {
    pendingRegistrationMeta = null;
  }
}

export async function fbAdminLoginWithEmail(email: string, password: string): Promise<{ user: User }> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    throw new Error('Please enter your administrator email and password.');
  }
  try {
    const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const fbUser = credential.user;
    const user = await ensureUserProfile(fbUser.uid, fbUser.email ?? cleanEmail, fbUser.displayName ?? '');
    if (user.role !== 'admin') {
      await signOut(auth);
      throw new Error(
        !fbUser.emailVerified && cleanEmail.toLowerCase() === 'sameerakhilji818@gmail.com'
          ? 'This administrator email requires verification. Please verify your email or use Continue with Google.'
          : 'This account does not have administrator privileges in Firestore.'
      );
    }
    await ensureFirestoreSeeded();
    return { user };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('administrator privileges') || err.message.includes('requires verification'))
    ) {
      throw err;
    }
    throw mapFirebaseAuthError(err, 'Administrator sign-in failed.');
  }
}

export async function fbSendPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    throw new Error('Enter your email address first to receive a password reset link.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Unable to send password reset email.');
  }
}

export async function fbLogout(): Promise<void> {
  await signOut(auth);
}

// ============================================================================
// CATALOG & PRODUCTS (Firestore)
// ============================================================================

export async function fbGetCatalog(): Promise<{
  categories: Category[];
  coinThemes: CoinTheme[];
  colours: string[];
  sizes: string[];
}> {
  try {
    const [catSnap, coinSnap, prodSnap] = await Promise.all([
      getDocs(query(collection(db, 'categories'), limit(50))),
      getDocs(query(collection(db, 'coin_themes'), limit(50))),
      getDocs(query(collection(db, 'products'), limit(100))),
    ]);

    const nowIso = new Date().toISOString();
    const categories: Category[] = (
      catSnap.empty
        ? DEFAULT_CATEGORIES.map((c) => ({ id: c.id, name: c.name, created_at: nowIso }))
        : catSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: Number(data.id),
              name: String(data.name ?? ''),
              created_at: toIsoString(data.createdAt),
            };
          })
    ).sort((a, b) => a.name.localeCompare(b.name));

    const coinThemes: CoinTheme[] = (
      coinSnap.empty
        ? DEFAULT_COIN_THEMES.map((c) => ({
            id: c.id,
            symbol: c.symbol,
            name: c.name,
            accent_hex: c.accentHex,
            created_at: nowIso,
          }))
        : coinSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: Number(data.id),
              symbol: String(data.symbol ?? ''),
              name: String(data.name ?? ''),
              accent_hex: String(data.accentHex ?? '#2563EB'),
              created_at: toIsoString(data.createdAt),
            };
          })
    ).sort((a, b) => a.id - b.id);

    let products = prodSnap.docs.map((d) => mapProductDoc(d.data()));
    if (products.length === 0 && !(await isDatabaseSeeded())) {
      products = buildDefaultProductsList();
    }
    const colours = Array.from(new Set(products.map((p) => p.colour))).sort((a, b) => a.localeCompare(b));
    const sizeOrder = ['XS', 'S', 'M', 'L', 'XL', 'One Size'];
    const sizes = Array.from(new Set(products.map((p) => p.size))).sort((a, b) => {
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
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export async function fbGetProducts(filters?: {
  q?: string;
  coin?: string;
  category?: string;
  size?: string;
  colour?: string;
  min_price?: string;
  max_price?: string;
  featured?: boolean;
}): Promise<{ products: Product[] }> {
  try {
    const snap = await getDocs(query(collection(db, 'products'), limit(100)));
    let list = snap.docs.map((d) => mapProductDoc(d.data()));
    if (list.length === 0 && !(await isDatabaseSeeded())) {
      list = buildDefaultProductsList();
    }
    list = list.sort((a, b) => b.is_featured - a.is_featured || a.id - b.id);

    const q = filters?.q?.trim().toLowerCase() ?? '';
    const coin = filters?.coin?.trim().toUpperCase() ?? '';
    const category = filters?.category?.trim() ?? '';
    const size = filters?.size?.trim() ?? '';
    const colour = filters?.colour?.trim() ?? '';
    const minPrice = filters?.min_price ? Number(filters.min_price) : null;
    const maxPrice = filters?.max_price ? Number(filters.max_price) : null;
    const featured = Boolean(filters?.featured);

    list = list.filter((p) => {
      if (featured && p.is_featured !== 1) return false;
      if (coin && coin !== 'ALL' && p.coin_symbol.toUpperCase() !== coin) return false;
      if (category && category !== 'ALL' && p.category_name.toLowerCase() !== category.toLowerCase()) return false;
      if (size && size !== 'ALL' && p.size.toLowerCase() !== size.toLowerCase()) return false;
      if (colour && colour !== 'ALL' && p.colour.toLowerCase() !== colour.toLowerCase()) return false;
      if (minPrice !== null && !Number.isNaN(minPrice) && p.price < minPrice) return false;
      if (maxPrice !== null && !Number.isNaN(maxPrice) && p.price > maxPrice) return false;
      if (q) {
        const hay = `${p.name} ${p.description} ${p.coin_symbol} ${p.coin_name} ${p.category_name} ${p.colour}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return { products: list };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}

export async function fbGetProductById(productId: number): Promise<{ product: Product; related: Product[] }> {
  const { products } = await fbGetProducts();
  const product = products.find((p) => p.id === productId);
  if (!product) {
    throw new Error('Product not found.');
  }
  const related = products
    .filter((p) => p.id !== productId && (p.coin_id === product.coin_id || p.category_id === product.category_id))
    .slice(0, 4);
  return { product, related };
}

// ============================================================================
// CART (Firestore /carts/{uid})
// ============================================================================

async function hydrateCartForUser(uid: string): Promise<{ items: CartItem[]; total: number; totalCount: number }> {
  try {
    const [cartSnap, prodRes] = await Promise.all([
      getDoc(doc(db, 'carts', uid)),
      fbGetProducts(),
    ]);

    if (!cartSnap.exists()) {
      return { items: [], total: 0, totalCount: 0 };
    }

    const rawItems = Array.isArray(cartSnap.data().items)
      ? (cartSnap.data().items as Array<{ productId: number; quantity: number }>)
      : [];
    const prodMap = new Map(prodRes.products.map((p) => [p.id, p]));

    const items: CartItem[] = [];
    for (const entry of rawItems) {
      const prod = prodMap.get(Number(entry.productId));
      if (!prod || prod.stock <= 0) continue;
      const qty = Math.min(Number(entry.quantity), prod.stock);
      if (qty <= 0) continue;
      items.push({
        product_id: prod.id,
        quantity: qty,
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
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `carts/${uid}`);
  }
}

export async function fbGetCart(): Promise<{ items: CartItem[]; total: number; totalCount: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return { items: [], total: 0, totalCount: 0 };
  }
  return hydrateCartForUser(uid);
}

export async function fbAddCartItem(productId: number, quantity = 1): Promise<{ items: CartItem[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');
  if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
    throw new Error('Invalid product or quantity.');
  }

  let prodSnap;
  try {
    prodSnap = await getDoc(doc(db, 'products', String(productId)));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `products/${productId}`);
  }
  if (!prodSnap.exists()) throw new Error('Product not found.');

  const stock = Number(prodSnap.data().stock ?? 0);
  if (stock <= 0) throw new Error('This item is currently out of stock.');

  const cartRef = doc(db, 'carts', uid);
  try {
    const cartSnap = await getDoc(cartRef);
    const currentItems: Array<{ productId: number; quantity: number }> = cartSnap.exists() && Array.isArray(cartSnap.data().items)
      ? [...cartSnap.data().items]
      : [];

    const existing = currentItems.find((i) => Number(i.productId) === productId);
    const nextQty = (existing ? Number(existing.quantity) : 0) + quantity;
    if (nextQty > stock) {
      throw new Error(`Only ${stock} units available in stock.`);
    }

    if (existing) {
      existing.quantity = nextQty;
    } else {
      if (currentItems.length >= 20) throw new Error('Cart limit of 20 distinct items reached.');
      currentItems.push({ productId, quantity: nextQty });
    }

    if (cartSnap.exists()) {
      await updateDoc(cartRef, { items: currentItems, updatedAt: serverTimestamp() });
    } else {
      await setDoc(cartRef, { userId: uid, items: currentItems, updatedAt: serverTimestamp() });
    }
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith('Only ') || err.message.startsWith('Cart limit'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `carts/${uid}`);
  }

  const cart = await hydrateCartForUser(uid);
  return { items: cart.items };
}

export async function fbUpdateCartItem(productId: number, quantity: number): Promise<{ items: CartItem[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');

  if (quantity <= 0) {
    return fbRemoveCartItem(productId);
  }

  let prodSnap;
  try {
    prodSnap = await getDoc(doc(db, 'products', String(productId)));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `products/${productId}`);
  }
  if (!prodSnap.exists()) throw new Error('Product not found.');
  const stock = Number(prodSnap.data().stock ?? 0);
  if (quantity > stock) {
    throw new Error(`Only ${stock} units available in stock.`);
  }

  const cartRef = doc(db, 'carts', uid);
  try {
    const cartSnap = await getDoc(cartRef);
    const currentItems: Array<{ productId: number; quantity: number }> = cartSnap.exists() && Array.isArray(cartSnap.data().items)
      ? [...cartSnap.data().items]
      : [];
    const existing = currentItems.find((i) => Number(i.productId) === productId);
    if (existing) {
      existing.quantity = quantity;
    } else {
      currentItems.push({ productId, quantity });
    }

    if (cartSnap.exists()) {
      await updateDoc(cartRef, { items: currentItems, updatedAt: serverTimestamp() });
    } else {
      await setDoc(cartRef, { userId: uid, items: currentItems, updatedAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `carts/${uid}`);
  }

  const cart = await hydrateCartForUser(uid);
  return { items: cart.items };
}

export async function fbRemoveCartItem(productId: number): Promise<{ items: CartItem[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');

  const cartRef = doc(db, 'carts', uid);
  try {
    const cartSnap = await getDoc(cartRef);
    if (cartSnap.exists()) {
      const nextItems = (Array.isArray(cartSnap.data().items) ? cartSnap.data().items : []).filter(
        (i: { productId: number }) => Number(i.productId) !== productId
      );
      await updateDoc(cartRef, { items: nextItems, updatedAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `carts/${uid}`);
  }

  const cart = await hydrateCartForUser(uid);
  return { items: cart.items };
}

export async function fbSyncCart(items: Array<{ product_id: number; quantity: number }>): Promise<{ items: CartItem[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');

  const { products } = await fbGetProducts();
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const cartRef = doc(db, 'carts', uid);

  try {
    const cartSnap = await getDoc(cartRef);
    const currentItems: Array<{ productId: number; quantity: number }> = cartSnap.exists() && Array.isArray(cartSnap.data().items)
      ? [...cartSnap.data().items]
      : [];

    for (const entry of items) {
      const prod = prodMap.get(entry.product_id);
      if (!prod || prod.stock <= 0 || entry.quantity <= 0) continue;
      const existing = currentItems.find((i) => Number(i.productId) === entry.product_id);
      const merged = Math.min(prod.stock, (existing ? Number(existing.quantity) : 0) + entry.quantity);
      if (existing) {
        existing.quantity = merged;
      } else if (currentItems.length < 20) {
        currentItems.push({ productId: entry.product_id, quantity: merged });
      }
    }

    if (cartSnap.exists()) {
      await updateDoc(cartRef, { items: currentItems, updatedAt: serverTimestamp() });
    } else {
      await setDoc(cartRef, { userId: uid, items: currentItems, updatedAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `carts/${uid}`);
  }

  const cart = await hydrateCartForUser(uid);
  return { items: cart.items };
}

// ============================================================================
// CHECKOUT & ORDERS (Atomic Firestore Transaction)
// ============================================================================

export async function fbCheckoutOrder(payload: {
  full_name: string;
  phone: string;
  address: string;
  city: string;
}): Promise<{ order: Order }> {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Sign in required before checkout.');

  const fullName = payload.full_name.trim();
  const phone = payload.phone.trim();
  const address = payload.address.trim();
  const city = payload.city.trim();

  if (fullName.length < 2) throw new Error('Please enter your full name.');
  if (phone.length < 7) throw new Error('Please enter a valid contact phone number.');
  if (address.length < 5) throw new Error('Please enter a complete street delivery address.');
  if (city.length < 2) throw new Error('Please enter your delivery city.');

  const orderId = Date.now();
  const orderDate = isoDateDaysAgo(0);
  const randCode = Math.random().toString(36).slice(2, 7).toUpperCase();
  const orderCode = `CM-${orderDate.replace(/-/g, '').slice(2)}-${randCode}`;

  const createdOrder = await runTransaction(db, async (tx) => {
    const cartRef = doc(db, 'carts', fbUser.uid);
    const cartSnap = await tx.get(cartRef);
    const cartItems: Array<{ productId: number; quantity: number }> =
      cartSnap.exists() && Array.isArray(cartSnap.data().items) ? cartSnap.data().items : [];

    if (cartItems.length === 0) {
      throw new Error('Your cart is empty.');
    }

    const productRefs = cartItems.map((ci) => doc(db, 'products', String(ci.productId)));
    const productSnaps = await Promise.all(productRefs.map((ref) => tx.get(ref)));

    let totalAmount = 0;
    const orderItemsPayload: Array<Record<string, unknown>> = [];
    const metricItemsPayload: Array<Record<string, unknown>> = [];

    for (let idx = 0; idx < cartItems.length; idx++) {
      const ci = cartItems[idx];
      const pSnap = productSnaps[idx];
      if (!pSnap.exists()) {
        throw new Error('A product in your cart is no longer available.');
      }
      const pData = pSnap.data();
      const stock = Number(pData.stock ?? 0);
      const price = Number(pData.price ?? 0);
      if (stock < ci.quantity) {
        throw new Error(`Insufficient stock for "${String(pData.name)}". Available: ${stock}.`);
      }

      const subtotal = price * ci.quantity;
      totalAmount += subtotal;

      orderItemsPayload.push({
        id: idx + 1,
        productId: Number(pData.id),
        quantity: ci.quantity,
        priceAtPurchase: price,
        subtotal,
        productName: String(pData.name),
        size: String(pData.size),
        colour: String(pData.colour),
        imageUrl: String(pData.imageUrl),
        coinSymbol: String(pData.coinSymbol),
        categoryName: String(pData.categoryName),
      });

      metricItemsPayload.push({
        coinSymbol: String(pData.coinSymbol),
        categoryName: String(pData.categoryName),
        size: String(pData.size),
        quantity: ci.quantity,
        subtotal,
      });

      tx.update(productRefs[idx], { stock: stock - ci.quantity });
    }

    const orderDocRef = doc(db, 'orders', String(orderId));
    const metricDocRef = doc(db, 'order_metrics', String(orderId));

    const orderPayload = {
      id: orderId,
      orderCode,
      userId: fbUser.uid,
      fullName: fullName.slice(0, 100),
      phone: phone.slice(0, 30),
      address: address.slice(0, 300),
      city: city.slice(0, 80),
      totalAmount,
      paymentMethod: 'Cash on Delivery (COD)',
      status: 'Pending' as OrderStatus,
      stockRestored: false,
      isDemo: 0,
      orderDate,
      accountUsername: toSafeUsername(fbUser.email ?? '', fbUser.uid),
      accountEmail: (fbUser.email ?? '').toLowerCase(),
      items: orderItemsPayload,
      createdAt: serverTimestamp(),
    };

    tx.set(orderDocRef, orderPayload);
    tx.set(metricDocRef, {
      orderId,
      orderDate,
      status: 'Pending',
      totalAmount,
      isDemo: 0,
      items: metricItemsPayload,
      createdAt: serverTimestamp(),
    });
    tx.set(cartRef, { userId: fbUser.uid, items: [], updatedAt: serverTimestamp() });

    return mapOrderDoc({ ...orderPayload, createdAt: new Date().toISOString() });
  }).catch((err) => {
    if (err instanceof Error && (err.message.includes('cart') || err.message.includes('stock') || err.message.includes('available'))) {
      throw err;
    }
    return handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
  });

  return { order: createdOrder };
}

export async function fbGetMyOrders(): Promise<{ orders: Order[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required to view your orders.');

  try {
    const q = query(collection(db, 'orders'), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const orders = snap.docs
      .map((d) => mapOrderDoc(d.data()))
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
    return { orders };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

// ============================================================================
// ANALYTICS & BULL RUN SIMULATOR (Firestore coin_trends + order_metrics)
// ============================================================================

export async function fbGetAnalytics(params: {
  from_date: string;
  to_date: string;
  coin: string;
}): Promise<AnalyticsPayload> {
  const fromDate =
    params.from_date && /^\d{4}-\d{2}-\d{2}$/.test(params.from_date) ? params.from_date : isoDateDaysAgo(29);
  const toDate =
    params.to_date && /^\d{4}-\d{2}-\d{2}$/.test(params.to_date) ? params.to_date : isoDateDaysAgo(0);
  const coinFilter = params.coin?.trim() ? params.coin.trim().toUpperCase() : 'ALL';

  if (fromDate > toDate) {
    throw new Error('From Date must be on or before To Date.');
  }

  try {
    const [coinSnap, catSnap, trendSnap, metricSnap] = await Promise.all([
      getDocs(query(collection(db, 'coin_themes'), limit(50))),
      getDocs(query(collection(db, 'categories'), limit(50))),
      getDocs(query(collection(db, 'coin_trends'), limit(50))),
      getDocs(query(collection(db, 'order_metrics'), limit(300))),
    ]);

    const coinThemes = (
      coinSnap.empty
        ? DEFAULT_COIN_THEMES.map((c) => ({
            id: c.id,
            symbol: c.symbol,
            name: c.name,
            accentHex: c.accentHex,
          }))
        : coinSnap.docs.map((d) => ({
            id: Number(d.data().id),
            symbol: String(d.data().symbol ?? ''),
            name: String(d.data().name ?? ''),
            accentHex: String(d.data().accentHex ?? '#2563EB'),
          }))
    ).sort((a, b) => a.id - b.id);

    const categories = (
      catSnap.empty
        ? DEFAULT_CATEGORIES.map((c) => c.name)
        : catSnap.docs.map((d) => String(d.data().name ?? ''))
    ).sort((a, b) => a.localeCompare(b));

    const trendsBySymbol = new Map<string, Array<{ date: string; priceChangePercent: number }>>();
    if (trendSnap.empty) {
      for (const c of DEFAULT_COIN_THEMES) {
        trendsBySymbol.set(c.symbol, buildDefaultCoinTrendPoints(c.id, c.symbol));
      }
    } else {
      for (const tDoc of trendSnap.docs) {
        const tData = tDoc.data();
        const sym = String(tData.symbol ?? tDoc.id).toUpperCase();
        const pts = Array.isArray(tData.points)
          ? (tData.points as Array<{ date: string; priceChangePercent: number }>)
          : [];
        trendsBySymbol.set(sym, pts);
      }
    }

    const metricRecords: Array<Record<string, unknown>> = metricSnap.empty
      ? !(await isDatabaseSeeded())
        ? buildDefaultDemoOrderMetrics()
        : []
      : metricSnap.docs.map((d) => d.data());

    const startMs = Date.parse(`${fromDate}T00:00:00Z`);
    const endMs = Date.parse(`${toDate}T23:59:59Z`);
    const midDate = new Date(startMs + Math.floor((endMs - startMs) / 2)).toISOString().slice(0, 10);

    const matchingOrders: Array<{ orderId: number; orderDate: string; status: OrderStatus }> = [];
    const activeItems: Array<{
      orderId: number;
      orderDate: string;
      status: OrderStatus;
      coinSymbol: string;
      categoryName: string;
      size: string;
      quantity: number;
      subtotal: number;
    }> = [];

    for (const m of metricRecords) {
      const orderId = Number(m.orderId);
      const orderDate = String(m.orderDate ?? '');
      const status = (m.status as OrderStatus) ?? 'Pending';
      if (orderDate < fromDate || orderDate > toDate) continue;

      const rawItems = Array.isArray(m.items) ? (m.items as Array<Record<string, unknown>>) : [];
      let orderMatchesCoin = false;

      for (const it of rawItems) {
        const coinSym = String(it.coinSymbol ?? 'BTC').toUpperCase();
        if (coinFilter !== 'ALL' && coinSym !== coinFilter) continue;
        orderMatchesCoin = true;
        activeItems.push({
          orderId,
          orderDate,
          status,
          coinSymbol: coinSym,
          categoryName: String(it.categoryName ?? 'Apparel'),
          size: String(it.size ?? 'M'),
          quantity: Number(it.quantity ?? 1),
          subtotal: Number(it.subtotal ?? 0),
        });
      }

      if (orderMatchesCoin) {
        matchingOrders.push({ orderId, orderDate, status });
      }
    }

    const nonCancelledItems = activeItems.filter((i) => i.status !== 'Cancelled');
    const nonCancelledOrderIds = new Set(nonCancelledItems.map((i) => i.orderId));

    const totalRevenue = nonCancelledItems.reduce((sum, i) => sum + i.subtotal, 0);
    const totalOrders = matchingOrders.length;
    const activeCount = nonCancelledOrderIds.size;
    const averageOrderValue = activeCount > 0 ? Math.round(totalRevenue / activeCount) : 0;

    const targetCoins =
      coinFilter === 'ALL'
        ? coinThemes
        : coinThemes.filter((c) => c.symbol.toUpperCase() === coinFilter);

    const coinComparison = targetCoins.map((coin) => {
      const coinItems = nonCancelledItems.filter((i) => i.coinSymbol === coin.symbol.toUpperCase());
      const revenue = coinItems.reduce((s, i) => s + i.subtotal, 0);
      const unitsSold = coinItems.reduce((s, i) => s + i.quantity, 0);

      const firstHalfRev = coinItems
        .filter((i) => i.orderDate <= midDate)
        .reduce((s, i) => s + i.subtotal, 0);
      const secondHalfRev = coinItems
        .filter((i) => i.orderDate > midDate)
        .reduce((s, i) => s + i.subtotal, 0);

      let productSalesChangePercent = 0;
      if (firstHalfRev > 0) {
        productSalesChangePercent = Number((((secondHalfRev - firstHalfRev) / firstHalfRev) * 100).toFixed(1));
      } else if (secondHalfRev > 0) {
        productSalesChangePercent = 100;
      }

      const pts = trendsBySymbol.get(coin.symbol.toUpperCase()) ?? [];
      const rangePts = pts.filter((p) => p.date >= fromDate && p.date <= toDate);
      const coinPriceChangePercent = Number(
        rangePts.reduce((sum, p) => sum + Number(p.priceChangePercent ?? 0), 0).toFixed(1)
      );

      return {
        symbol: coin.symbol,
        name: coin.name,
        accentHex: coin.accentHex,
        revenue,
        unitsSold,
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

    const categoryRevenue = categories.map((cat) => {
      const catItems = nonCancelledItems.filter((i) => i.categoryName === cat);
      return {
        category: cat,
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
      const entry = dailyMap.get(item.orderDate) ?? { revenue: 0, orderIds: new Set<number>() };
      entry.revenue += item.subtotal;
      entry.orderIds.add(item.orderId);
      dailyMap.set(item.orderDate, entry);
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
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'order_metrics');
  }
}

export async function fbSimulateBullRunOrder(coin: string): Promise<{
  order: {
    id: number;
    order_code: string;
    product_name: string;
    coin_symbol: string;
    quantity: number;
    total_amount: number;
  };
}> {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Administrator sign-in required.');

  const { products } = await fbGetProducts();
  const targetCoin = coin.trim().toUpperCase();
  const candidates = products.filter(
    (p) => p.stock > 0 && (targetCoin === 'ALL' || !targetCoin || p.coin_symbol.toUpperCase() === targetCoin)
  );
  const pool = candidates.length > 0 ? candidates : products.filter((p) => p.stock > 0);
  if (pool.length === 0) {
    throw new Error('No in-stock products available to simulate an order.');
  }

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  const qty = Math.min(chosen.stock, 2);
  const subtotal = chosen.price * qty;
  const orderId = Date.now();
  const orderDate = isoDateDaysAgo(0);
  const orderCode = `CM-BULL-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'products', String(chosen.id)), { stock: chosen.stock - qty });
    batch.set(doc(db, 'orders', String(orderId)), {
      id: orderId,
      orderCode,
      userId: fbUser.uid,
      fullName: 'Bull Run Demo Buyer',
      phone: '+92 300 7778899',
      address: 'Block 4, Clifton Innovation District',
      city: 'Karachi',
      totalAmount: subtotal,
      paymentMethod: 'Cash on Delivery (COD)',
      status: 'Delivered',
      stockRestored: false,
      isDemo: 1,
      orderDate,
      accountUsername: toSafeUsername(fbUser.email ?? '', fbUser.uid),
      accountEmail: (fbUser.email ?? '').toLowerCase(),
      items: [
        {
          id: 1,
          productId: chosen.id,
          quantity: qty,
          priceAtPurchase: chosen.price,
          subtotal,
          productName: chosen.name,
          size: chosen.size,
          colour: chosen.colour,
          imageUrl: chosen.image_url,
          coinSymbol: chosen.coin_symbol,
          categoryName: chosen.category_name,
        },
      ],
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'order_metrics', String(orderId)), {
      orderId,
      orderDate,
      status: 'Delivered',
      totalAmount: subtotal,
      isDemo: 1,
      items: [
        {
          coinSymbol: chosen.coin_symbol,
          categoryName: chosen.category_name,
          size: chosen.size,
          quantity: qty,
          subtotal,
        },
      ],
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
  }

  return {
    order: {
      id: orderId,
      order_code: orderCode,
      product_name: chosen.name,
      coin_symbol: chosen.coin_symbol,
      quantity: qty,
      total_amount: subtotal,
    },
  };
}

// ============================================================================
// ADMIN MANAGEMENT OPERATIONS
// ============================================================================

export async function fbAdminGetOrders(filters: { status?: string; q?: string }): Promise<{ orders: Order[] }> {
  try {
    const snap = await getDocs(query(collection(db, 'orders'), limit(150)));
    const status = filters.status?.trim() ?? '';
    const q = filters.q?.trim().toLowerCase() ?? '';

    const orders = snap.docs
      .map((d) => mapOrderDoc(d.data()))
      .filter((o) => {
        if (status && status !== 'ALL' && o.status !== status) return false;
        if (q && !`${o.order_code} ${o.full_name} ${o.city} ${o.phone}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);

    return { orders };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function fbAdminUpdateOrderStatus(orderId: number, status: OrderStatus): Promise<{ order: Order }> {
  const validStatuses: OrderStatus[] = ['Pending', 'Shipped', 'Delivered', 'Cancelled'];
  if (!validStatuses.includes(status)) {
    throw new Error('Invalid order status.');
  }

  const orderRef = doc(db, 'orders', String(orderId));
  const metricRef = doc(db, 'order_metrics', String(orderId));

  const updated = await runTransaction(db, async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists()) {
      throw new Error('Order not found.');
    }

    const orderData = orderSnap.data();
    let stockRestored = Boolean(orderData.stockRestored);

    if (status === 'Cancelled' && !stockRestored) {
      const items = Array.isArray(orderData.items)
        ? (orderData.items as Array<{ productId?: number; quantity?: number }>)
        : [];
      for (const item of items) {
        if (!item.productId) continue;
        const pRef = doc(db, 'products', String(item.productId));
        const pSnap = await tx.get(pRef);
        if (pSnap.exists()) {
          const curStock = Number(pSnap.data().stock ?? 0);
          tx.update(pRef, { stock: curStock + Number(item.quantity ?? 0) });
        }
      }
      stockRestored = true;
    }

    tx.update(orderRef, { status, stockRestored });
    const metricSnap = await tx.get(metricRef);
    if (metricSnap.exists()) {
      tx.update(metricRef, { status });
    }

    return mapOrderDoc({ ...orderData, status, stockRestored });
  }).catch((err) => {
    if (err instanceof Error && err.message === 'Order not found.') {
      throw err;
    }
    return handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  });

  return { order: updated };
}

export async function fbAdminSaveProduct(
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
): Promise<{ product: Product }> {
  const cleanName = payload.name.trim().slice(0, 120);
  const cleanDesc = payload.description.trim().slice(0, 600);
  const cleanSize = payload.size.trim().slice(0, 20);
  const cleanColour = payload.colour.trim().slice(0, 40);
  const cleanImg = payload.image_url.trim().slice(0, 500);

  if (cleanName.length < 2) throw new Error('Product name must be at least 2 characters.');
  if (!Number.isInteger(payload.coin_id) || !Number.isInteger(payload.category_id)) {
    throw new Error('Select a valid coin theme and category.');
  }
  if (!Number.isFinite(payload.price) || payload.price <= 0) throw new Error('Price must be greater than zero.');
  if (!Number.isInteger(payload.stock) || payload.stock < 0) throw new Error('Stock must be 0 or greater.');
  if (!cleanSize || !cleanColour) throw new Error('Size and colour are required.');
  if (!isValidImageUrl(cleanImg)) throw new Error('Image URL must be an http(s) link, studio image, or svg preset.');

  const catalog = await fbGetCatalog();
  const coin = catalog.coinThemes.find((c) => c.id === payload.coin_id);
  const category = catalog.categories.find((c) => c.id === payload.category_id);
  if (!coin || !category) throw new Error('Selected coin theme or category does not exist.');

  const targetId = productId ?? Date.now();
  const docRef = doc(db, 'products', String(targetId));

  try {
    const existingSnap = productId !== null ? await getDoc(docRef) : null;
    if (productId !== null && (!existingSnap || !existingSnap.exists())) {
      throw new Error('Product not found.');
    }

    const baseData = {
      id: targetId,
      name: cleanName,
      description: cleanDesc,
      coinId: coin.id,
      coinSymbol: coin.symbol,
      coinName: coin.name,
      coinAccent: coin.accent_hex,
      categoryId: category.id,
      categoryName: category.name,
      price: Math.round(payload.price),
      stock: payload.stock,
      size: cleanSize,
      colour: cleanColour,
      imageUrl: cleanImg,
      isFeatured: payload.is_featured ? 1 : 0,
      createdAt: existingSnap?.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    };

    if (existingSnap?.exists()) {
      await updateDoc(docRef, baseData);
    } else {
      await setDoc(docRef, baseData);
    }

    return {
      product: mapProductDoc({
        ...baseData,
        createdAt: existingSnap?.exists() ? existingSnap.data().createdAt : new Date().toISOString(),
      }),
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'Product not found.') throw err;
    handleFirestoreError(err, OperationType.WRITE, `products/${targetId}`);
  }
}

export async function fbAdminDeleteProduct(productId: number): Promise<{ deleted: boolean }> {
  try {
    await deleteDoc(doc(db, 'products', String(productId)));
    return { deleted: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export async function fbAdminAddCategory(name: string): Promise<{ category: Category }> {
  const cleanName = name.trim().slice(0, 60);
  if (cleanName.length < 2) throw new Error('Category name must be at least 2 characters.');

  const catalog = await fbGetCatalog();
  if (catalog.categories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error('This category already exists.');
  }

  const nextId = catalog.categories.reduce((max, c) => Math.max(max, c.id), 0) + 1;
  try {
    await setDoc(doc(db, 'categories', String(nextId)), {
      id: nextId,
      name: cleanName,
      createdAt: serverTimestamp(),
    });
    return {
      category: { id: nextId, name: cleanName, created_at: new Date().toISOString() },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `categories/${nextId}`);
  }
}

export async function fbAdminAddCoinTheme(payload: {
  symbol: string;
  name: string;
  accent_hex: string;
}): Promise<{ coin: CoinTheme }> {
  const cleanSymbol = payload.symbol.trim().toUpperCase();
  const cleanName = payload.name.trim().slice(0, 60);
  const cleanHex = /^#[0-9A-Fa-f]{6}$/.test(payload.accent_hex.trim()) ? payload.accent_hex.trim() : '#2563EB';

  if (!/^[A-Z0-9]{2,10}$/.test(cleanSymbol)) {
    throw new Error('Symbol must be 2–10 uppercase letters or numbers.');
  }
  if (cleanName.length < 2) throw new Error('Coin name is required.');

  const catalog = await fbGetCatalog();
  if (catalog.coinThemes.some((c) => c.symbol.toUpperCase() === cleanSymbol)) {
    throw new Error('This coin symbol already exists.');
  }

  const nextId = catalog.coinThemes.reduce((max, c) => Math.max(max, c.id), 0) + 1;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'coin_themes', String(nextId)), {
      id: nextId,
      symbol: cleanSymbol,
      name: cleanName,
      accentHex: cleanHex,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'coin_trends', cleanSymbol), {
      symbol: cleanSymbol,
      name: cleanName,
      accentHex: cleanHex,
      notes: 'Newly listed merchandise theme',
      points: [
        { date: isoDateDaysAgo(14), priceChangePercent: 0.8 },
        { date: isoDateDaysAgo(0), priceChangePercent: 1.5 },
      ],
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      coin: {
        id: nextId,
        symbol: cleanSymbol,
        name: cleanName,
        accent_hex: cleanHex,
        created_at: new Date().toISOString(),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `coin_themes/${nextId}`);
  }
}
