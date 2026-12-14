import type { AnalyticsPayload, CartItem, Category, CoinTheme, Order, OrderStatus, Product, User } from '../types';
import {
  fbAddCartItem,
  fbAdminAddCategory,
  fbAdminAddCoinTheme,
  fbAdminDeleteProduct,
  fbAdminGetOrders,
  fbAdminLoginWithEmail,
  fbAdminSaveProduct,
  fbAdminUpdateOrderStatus,
  fbCheckoutOrder,
  fbGetAnalytics,
  fbGetAuthMe,
  fbGetCart,
  fbGetCatalog,
  fbGetMyOrders,
  fbGetProductById,
  fbGetProducts,
  fbLoginWithEmail,
  fbLogout,
  fbRegisterWithEmail,
  fbRemoveCartItem,
  fbSendPasswordReset,
  fbSignInWithGoogle,
  fbSimulateBullRunOrder,
  fbSyncCart,
  fbUpdateCartItem,
  subscribeToFirebaseAuth,
} from './firebaseStore';

export function formatPkr(amount: number): string {
  return `PKR ${Number(amount || 0).toLocaleString('en-PK')}`;
}

export function formatOrderDate(raw: string): string {
  if (!raw) return '';
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return subscribeToFirebaseAuth(callback);
}

export async function getAuthMe(): Promise<{ user: User | null; adminConfigured: boolean }> {
  return fbGetAuthMe();
}

export async function signInWithGoogleAccount(options?: { requireAdmin?: boolean }): Promise<{ user: User }> {
  return fbSignInWithGoogle(options);
}

export async function loginWithEmail(email: string, password: string): Promise<{ user: User }> {
  return fbLoginWithEmail(email, password);
}

export async function registerWithEmail(payload: {
  full_name: string;
  username?: string;
  email: string;
  password: string;
}): Promise<{ user: User }> {
  return fbRegisterWithEmail(payload);
}

export async function adminLoginWithEmail(email: string, password: string): Promise<{ user: User }> {
  return fbAdminLoginWithEmail(email, password);
}

export async function sendPasswordReset(email: string): Promise<void> {
  await fbSendPasswordReset(email);
}

export async function logoutAccount(): Promise<void> {
  await fbLogout();
}

export async function getCatalog(): Promise<{
  categories: Category[];
  coinThemes: CoinTheme[];
  colours: string[];
  sizes: string[];
}> {
  return fbGetCatalog();
}

export async function getProducts(filters?: {
  q?: string;
  coin?: string;
  category?: string;
  size?: string;
  colour?: string;
  min_price?: string;
  max_price?: string;
  featured?: boolean;
}): Promise<{ products: Product[] }> {
  return fbGetProducts(filters);
}

export async function getProductById(productId: number): Promise<{ product: Product; related: Product[] }> {
  return fbGetProductById(productId);
}

export async function getCart(): Promise<{ items: CartItem[]; total: number; totalCount: number }> {
  return fbGetCart();
}

export async function addCartItem(productId: number, quantity = 1): Promise<{ items: CartItem[] }> {
  return fbAddCartItem(productId, quantity);
}

export async function updateCartItem(productId: number, quantity: number): Promise<{ items: CartItem[] }> {
  return fbUpdateCartItem(productId, quantity);
}

export async function removeCartItem(productId: number): Promise<{ items: CartItem[] }> {
  return fbRemoveCartItem(productId);
}

export async function syncCart(items: Array<{ product_id: number; quantity: number }>): Promise<{ items: CartItem[] }> {
  return fbSyncCart(items);
}

export async function checkoutOrder(payload: {
  full_name: string;
  phone: string;
  address: string;
  city: string;
}): Promise<{ order: Order }> {
  return fbCheckoutOrder(payload);
}

export async function getMyOrders(): Promise<{ orders: Order[] }> {
  return fbGetMyOrders();
}

export async function getAnalytics(params: {
  from_date: string;
  to_date: string;
  coin: string;
}): Promise<AnalyticsPayload> {
  return fbGetAnalytics(params);
}

export async function simulateBullRunOrder(coin: string): Promise<{
  order: {
    id: number;
    order_code: string;
    product_name: string;
    coin_symbol: string;
    quantity: number;
    total_amount: number;
  };
}> {
  return fbSimulateBullRunOrder(coin);
}

export async function adminGetOrders(filters: { status?: string; q?: string }): Promise<{ orders: Order[] }> {
  return fbAdminGetOrders(filters);
}

export async function adminUpdateOrderStatus(orderId: number, status: OrderStatus): Promise<{ order: Order }> {
  return fbAdminUpdateOrderStatus(orderId, status);
}

export async function adminSaveProduct(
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
  return fbAdminSaveProduct(productId, payload);
}

export async function adminDeleteProduct(productId: number): Promise<{ deleted: boolean }> {
  return fbAdminDeleteProduct(productId);
}

export async function adminAddCategory(name: string): Promise<{ category: Category }> {
  return fbAdminAddCategory(name);
}

export async function adminAddCoinTheme(payload: {
  symbol: string;
  name: string;
  accent_hex: string;
}): Promise<{ coin: CoinTheme }> {
  return fbAdminAddCoinTheme(payload);
}
