export interface User {
  id: string | number;
  full_name: string;
  username: string;
  email: string;
  role: 'customer' | 'admin';
}

export interface Category {
  id: number;
  name: string;
  created_at?: string;
}

export interface CoinTheme {
  id: number;
  symbol: string;
  name: string;
  accent_hex: string;
  created_at?: string;
}

export interface Product {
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
  coin_symbol: string;
  coin_name: string;
  coin_accent: string;
  category_name: string;
}

export interface CartItem {
  product_id: number;
  quantity: number;
  name: string;
  price: number;
  stock: number;
  size: string;
  colour: string;
  image_url: string;
  coin_symbol: string;
  coin_name: string;
  coin_accent: string;
  category_name: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  quantity: number;
  price_at_purchase: number;
  subtotal: number;
  product_name: string;
  size: string;
  colour: string;
  image_url?: string;
  coin_symbol: string;
}

export type OrderStatus = 'Pending' | 'Shipped' | 'Delivered' | 'Cancelled';

export interface Order {
  id: number;
  order_code: string;
  user_id: string | number | null;
  full_name: string;
  phone: string;
  address: string;
  city: string;
  total_amount: number;
  payment_method: string;
  status: OrderStatus;
  is_demo: number;
  created_at: string;
  account_username?: string;
  account_email?: string;
  items: OrderItem[];
}

export interface AnalyticsPayload {
  disclaimer: string;
  filters: {
    from_date: string;
    to_date: string;
    coin: string;
  };
  kpis: {
    totalRevenue: number;
    totalOrders: number;
    averageOrderValue: number;
    topCoin: {
      symbol: string;
      name: string;
      revenue: number;
      unitsSold: number;
    };
  };
  charts: {
    coinVsSales: Array<{
      symbol: string;
      name: string;
      accentHex: string;
      revenue: number;
      unitsSold: number;
      coinPriceChangePercent: number;
      productSalesChangePercent: number;
    }>;
    topPerformingCoins: Array<{
      symbol: string;
      name: string;
      accentHex: string;
      revenue: number;
      unitsSold: number;
    }>;
    categoryRevenue: Array<{
      category: string;
      revenue: number;
      unitsSold: number;
    }>;
    revenuePerDay: Array<{
      date: string;
      revenue: number;
      orders: number;
    }>;
    salesBySize: Array<{
      size: string;
      units: number;
      revenue: number;
    }>;
    orderStatusBreakdown: Array<{
      status: OrderStatus;
      count: number;
    }>;
  };
}
