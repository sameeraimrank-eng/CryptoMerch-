import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = path.resolve(process.cwd(), 'db.sqlite3');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    initSchema(dbInstance);
  }
  return dbInstance;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coin_themes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      symbol TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      accent_hex TEXT NOT NULL DEFAULT '#2563EB',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      coin_id INTEGER NOT NULL REFERENCES coin_themes(id) ON DELETE RESTRICT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      price INTEGER NOT NULL CHECK(price >= 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      size TEXT NOT NULL,
      colour TEXT NOT NULL,
      image_url TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coin_market_trends (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      coin_id INTEGER NOT NULL REFERENCES coin_themes(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      price_change_percent REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      total_amount INTEGER NOT NULL CHECK(total_amount >= 0),
      payment_method TEXT NOT NULL DEFAULT 'COD',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Shipped', 'Delivered', 'Cancelled')),
      stock_restored INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      price_at_purchase INTEGER NOT NULL CHECK(price_at_purchase >= 0),
      subtotal INTEGER NOT NULL CHECK(subtotal >= 0)
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, product_id)
    );
  `);
}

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

export function seedDatabase(force = false): { seeded: boolean; message: string } {
  const db = getDb();

  const existingProducts = db.prepare('SELECT COUNT(*) AS count FROM products').get() as { count: number };
  if (existingProducts.count > 0 && !force) {
    return { seeded: false, message: 'Database already contains data.' };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    if (force) {
      db.exec(`
        DELETE FROM cart_items;
        DELETE FROM order_items;
        DELETE FROM orders;
        DELETE FROM coin_market_trends;
        DELETE FROM products;
        DELETE FROM coin_themes;
        DELETE FROM categories;
      `);
    }

    // 1. Seed Categories (3)
    const insertCategory = db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)');
    const categoryNames = ['Hoodie', 'T-Shirt', 'Mug'];
    for (const name of categoryNames) {
      insertCategory.run(name);
    }

    const catMap = new Map<string, number>();
    const catRows = db.prepare('SELECT id, name FROM categories').all() as Array<{ id: number; name: string }>;
    for (const row of catRows) {
      catMap.set(row.name, row.id);
    }

    // 2. Seed Coin Themes (5)
    const insertCoin = db.prepare(
      'INSERT OR IGNORE INTO coin_themes (symbol, name, accent_hex) VALUES (?, ?, ?)'
    );
    const coins: Array<[string, string, string]> = [
      ['BTC', 'Bitcoin', '#F7931A'],
      ['ETH', 'Ethereum', '#3B82F6'],
      ['SOL', 'Solana', '#0D9488'],
      ['DOGE', 'Dogecoin', '#D97706'],
      ['WEB3', 'Web3', '#2563EB'],
    ];
    for (const [symbol, name, accentHex] of coins) {
      insertCoin.run(symbol, name, accentHex);
    }

    const coinMap = new Map<string, number>();
    const coinRows = db.prepare('SELECT id, symbol FROM coin_themes').all() as Array<{ id: number; symbol: string }>;
    for (const row of coinRows) {
      coinMap.set(row.symbol, row.id);
    }

    // 3. Seed Products (12)
    const insertProduct = db.prepare(`
      INSERT INTO products (name, description, coin_id, category_id, price, stock, size, colour, image_url, is_featured)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedProducts: Array<{
      name: string;
      description: string;
      coin: string;
      category: string;
      price: number;
      stock: number;
      size: string;
      colour: string;
      image_url: string;
      is_featured: number;
    }> = [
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

    const productIdsByCoin = new Map<string, number[]>();
    const productPriceMap = new Map<number, number>();

    for (const p of seedProducts) {
      const coinId = coinMap.get(p.coin)!;
      const catId = catMap.get(p.category)!;
      const info = insertProduct.run(
        p.name,
        p.description,
        coinId,
        catId,
        p.price,
        p.stock,
        p.size,
        p.colour,
        p.image_url,
        p.is_featured
      );
      const pid = Number(info.lastInsertRowid);
      const list = productIdsByCoin.get(p.coin) ?? [];
      list.push(pid);
      productIdsByCoin.set(p.coin, list);
      productPriceMap.set(pid, p.price);
    }

    // 4. Seed Demo Buyer Accounts (non-login historical accounts for demo orders)
    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (full_name, username, email, password_hash, role)
      VALUES (?, ?, ?, ?, ?)
    `);
    const demoCustomers = [
      ['Ahsan Raza', 'ahsan_demo', 'ahsan.demo@cryptomerch.local'],
      ['Zoya Tariq', 'zoya_demo', 'zoya.demo@cryptomerch.local'],
      ['Hamza Siddiqui', 'hamza_demo', 'hamza.demo@cryptomerch.local'],
      ['Sana Farooq', 'sana_demo', 'sana.demo@cryptomerch.local'],
    ];
    for (const [fullName, username, email] of demoCustomers) {
      insertUser.run(fullName, username, email, '!DEMO_RECORD_ONLY', 'customer');
    }
    const demoUserRows = db
      .prepare("SELECT id, full_name FROM users WHERE password_hash = '!DEMO_RECORD_ONLY'")
      .all() as Array<{ id: number; full_name: string }>;

    // 5. Seed CoinMarketTrend (30 days across 5 coins = 150 rows)
    const insertTrend = db.prepare(`
      INSERT INTO coin_market_trends (coin_id, date, price_change_percent, notes)
      VALUES (?, ?, ?, ?)
    `);

    // Baseline vs bull-run curves across days 29 -> 0
    const marketProfiles: Record<string, { base: number; rally: number; note: string }> = {
      BTC: { base: 0.35, rally: 1.65, note: 'Spot ETF inflows & halving cycle momentum' },
      ETH: { base: 0.2, rally: 0.95, note: 'Layer-2 blob fee growth & staking demand' },
      SOL: { base: 0.4, rally: 2.35, note: 'DEX volume breakout & ecosystem rally' },
      DOGE: { base: 0.15, rally: 1.25, note: 'Social sentiment spike & retail volume' },
      WEB3: { base: 0.1, rally: 0.65, note: 'Developer tooling & infrastructure adoption' },
    };

    for (let day = 29; day >= 0; day--) {
      const dateStr = isoDateDaysAgo(day);
      const isSecondHalf = day < 15;
      for (const [symbol] of coins) {
        const coinId = coinMap.get(symbol)!;
        const prof = marketProfiles[symbol];
        const wave = Math.sin((29 - day) * 0.45 + coinId) * 0.45;
        const pct = Number(((isSecondHalf ? prof.rally : prof.base) + wave).toFixed(2));
        insertTrend.run(
          coinId,
          dateStr,
          pct,
          isSecondHalf ? `${prof.note} (Bull Run)` : 'Consolidation range'
        );
      }
    }

    // 6. Seed Demo Orders (42 realistic orders over the last 30 days)
    // Earlier period (days 29..15): moderate order volume
    // Recent period (days 14..0): surge in SOL, BTC, DOGE orders mirroring coin bull run!
    const insertOrder = db.prepare(`
      INSERT INTO orders (order_code, user_id, full_name, phone, address, city, total_amount, payment_method, status, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'COD', ?, 1, ?)
    `);
    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, quantity, price_at_purchase, subtotal)
      VALUES (?, ?, ?, ?, ?)
    `);

    const cities = ['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad'];
    const statuses: Array<'Pending' | 'Shipped' | 'Delivered' | 'Cancelled'> = [
      'Delivered',
      'Delivered',
      'Delivered',
      'Shipped',
      'Pending',
      'Cancelled',
    ];

    interface DemoOrderPlan {
      daysAgo: number;
      coin: string;
      qty: number;
      status: 'Pending' | 'Shipped' | 'Delivered' | 'Cancelled';
      productIndexOffset: number;
    }

    const orderPlans: DemoOrderPlan[] = [
      // First half (days 28..15) - 14 orders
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

      // Second half (days 14..0) - 28 orders (strong bull-run surge in SOL, BTC, DOGE)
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

    orderPlans.forEach((plan, idx) => {
      const buyer = demoUserRows[idx % demoUserRows.length];
      const city = cities[idx % cities.length];
      const coinProducts = productIdsByCoin.get(plan.coin) ?? [];
      const pid = coinProducts[plan.productIndexOffset % coinProducts.length];
      const unitPrice = productPriceMap.get(pid) ?? 3000;
      const subtotal = unitPrice * plan.qty;
      const orderCode = `CM-${1001 + idx}`;
      const createdAt = isoTimestampDaysAgo(plan.daysAgo, idx + 1);
      const status = statuses.includes(plan.status) ? plan.status : 'Pending';

      const orderRes = insertOrder.run(
        orderCode,
        buyer.id,
        buyer.full_name,
        `+92-300-${String(1000000 + idx * 7193).slice(0, 7)}`,
        `House ${12 + idx}, Block ${String.fromCharCode(65 + (idx % 6))}, Tech Avenue`,
        city,
        subtotal,
        status,
        createdAt
      );
      const orderId = Number(orderRes.lastInsertRowid);
      insertOrderItem.run(orderId, pid, plan.qty, unitPrice, subtotal);
    });

    db.exec('COMMIT');
    return {
      seeded: true,
      message: 'Seeded 3 categories, 5 coin themes, 12 products, 150 market trend entries, and 42 demo orders.',
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
