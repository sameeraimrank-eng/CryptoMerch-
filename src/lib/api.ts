import type { AnalyticsPayload, CartItem, Category, CoinTheme, Order, OrderStatus, Product, User } from '../types';
import {
  storeAddCartItem,
  storeAdminAddCategory,
  storeAdminAddCoinTheme,
  storeAdminDeleteProduct,
  storeAdminGetOrders,
  storeAdminSaveProduct,
  storeAdminSimulateOrder,
  storeAdminUpdateOrderStatus,
  storeCheckoutOrder,
  storeClaimAdmin,
  storeGetAnalytics,
  storeGetAuthMe,
  storeGetCart,
  storeGetCatalog,
  storeGetMyOrders,
  storeGetProductById,
  storeGetProducts,
  storeLogin,
  storeLogout,
  storeRegisterCustomer,
  storeRemoveCartItem,
  storeSyncCart,
  storeUpdateCartItem,
} from './store';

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

export async function getAuthMe(): Promise<{ user: User | null; adminConfigured: boolean }> {
  return storeGetAuthMe();
}

export async function loginAccount(payload: { identifier: string; password: string }): Promise<{ user: User }> {
  return storeLogin(payload);
}

export async function registerCustomer(payload: {
  full_name: string;
  username: string;
  email: string;
  password: string;
  confirm_password: string;
}): Promise<{ user: User }> {
  return storeRegisterCustomer(payload);
}

export async function claimAdminAccount(payload: {
  full_name: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ user: User }> {
  return storeClaimAdmin(payload);
}

export function logoutAccount(): void {
  storeLogout();
}

export async function getCatalog(): Promise<{
  categories: Category[];
  coinThemes: CoinTheme[];
  colours: string[];
  sizes: string[];
}> {
  return storeGetCatalog();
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
  return storeGetProducts(filters);
}

export async function getProductById(productId: number): Promise<{ product: Product; related: Product[] }> {
  return storeGetProductById(productId);
}

export async function getCart(): Promise<{ items: CartItem[]; total: number; totalCount: number }> {
  return storeGetCart();
}

export async function addCartItem(productId: number, quantity = 1): Promise<{ items: CartItem[] }> {
  return storeAddCartItem(productId, quantity);
}

export async function updateCartItem(productId: number, quantity: number): Promise<{ items: CartItem[] }> {
  return storeUpdateCartItem(productId, quantity);
}

export async function removeCartItem(productId: number): Promise<{ items: CartItem[] }> {
  return storeRemoveCartItem(productId);
}

export async function syncCart(items: Array<{ product_id: number; quantity: number }>): Promise<{ items: CartItem[] }> {
  return storeSyncCart(items);
}

export async function checkoutOrder(payload: {
  full_name: string;
  phone: string;
  address: string;
  city: string;
}): Promise<{ order: Order }> {
  return storeCheckoutOrder(payload);
}

export async function getMyOrders(): Promise<{ orders: Order[] }> {
  return storeGetMyOrders();
}

export async function getAnalytics(params: {
  from_date: string;
  to_date: string;
  coin: string;
}): Promise<AnalyticsPayload> {
  return storeGetAnalytics(params);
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
  return storeAdminSimulateOrder(coin);
}

export async function adminGetOrders(filters: { status?: string; q?: string }): Promise<{ orders: Order[] }> {
  return storeAdminGetOrders(filters);
}

export async function adminUpdateOrderStatus(orderId: number, status: OrderStatus): Promise<{ order: Order }> {
  return storeAdminUpdateOrderStatus(orderId, status);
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
  return storeAdminSaveProduct(productId, payload);
}

export async function adminDeleteProduct(productId: number): Promise<{ deleted: boolean }> {
  return storeAdminDeleteProduct(productId);
}

export async function adminAddCategory(name: string): Promise<{ category: Category }> {
  return storeAdminAddCategory(name);
}

export async function adminAddCoinTheme(payload: {
  symbol: string;
  name: string;
  accent_hex: string;
}): Promise<{ coin: CoinTheme }> {
  return storeAdminAddCoinTheme(payload);
}
