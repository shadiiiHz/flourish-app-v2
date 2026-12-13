import type { LoyaltyStatus } from "@/lib/api";
import type { Order } from "./order";

export type {
  OrderStatus,
  OrderItem as AdminOrderItem,
  OrderType,
  OrderSource,
  PaymentStatus,
} from "./order";
export { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, ORDER_SOURCE_LABELS } from "./order";

export type CategoryTabId = "bakery" | "drinks";

export interface AdminCategory {
  id: string;
  slug: string;
  tab: CategoryTabId;
  title: string;
  image?: string | null;
  note?: string | null;
  sortOrder: number;
  _count?: { products: number };
}

export interface AdminHeroSlide {
  id: string;
  image: string;
  sortOrder: number;
}

export interface AdminVariant {
  id?: string;
  title: string;
  description?: string | null;
  price: number;
  weight?: string | null;
  stock?: number | null;
  image?: string | null;
}

export interface AdminAddon {
  id: string;
  name: string;
  price: number;
  createdAt: string;
}

export interface AdminProduct {
  id: string;
  categoryId: string;
  category?: AdminCategory;
  title: string;
  description: string;
  price: number;
  images: string[];
  weight?: string | null;
  ingredients?: string | null;
  servingSize?: string | null;
  servingTable?: { headers: string[]; rows: string[][] } | null;
  discountPercent?: number | null;
  /** For a dependent product (stockSourceId set) this is a read-only mirror of the parent's stock. */
  stock?: number | null;
  /** When set, this product has no inventory of its own and draws 1:1 from this parent product's stock. */
  stockSourceId?: string | null;
  isNew: boolean;
  isSeasonal: boolean;
  /** Position inside the homepage seasonal section (ascending). */
  seasonalOrder: number;
  isAvailable: boolean;
  /** Off hides the product from the storefront entirely. */
  isVisible: boolean;
  allowPreorder: boolean;
  /** Weekdays (0=Sunday … 6=Saturday) this product can be preordered for. Empty means every day. */
  preorderWeekdays: number[];
  /** Replaces discountPercent for preorders. Null means preorders get the regular discount. */
  preorderDiscountPercent?: number | null;
  /** When set, this product can only be ordered for in-person pickup — delivery is rejected for it at checkout. */
  pickupOnly: boolean;
  sortOrder: number;
  variants: AdminVariant[];
  /** Addons offered to customers on this product. */
  addons?: { addonId: string }[];
}

export interface AdminComboProduct {
  id: string;
  title: string;
  description: string;
  price: number;
  discountPercent?: number | null;
  images: string[];
  isAvailable: boolean;
  /** Null/undefined means unlimited. When set and the combo has variants, each variant's stock must be set and sum to this. */
  stock?: number | null;
  /** When set, this combo can only be ordered for in-person pickup — delivery is rejected for it at checkout. */
  pickupOnly: boolean;
  sortOrder: number;
  /** Null means it stays until manually deleted. */
  comboExpiresAt?: string | null;
  /** Shows a "N days left" ribbon on the card — only meaningful when comboExpiresAt is set. */
  comboShowExpiryBadge?: boolean;
  variants: AdminVariant[];
}

export interface AdminOrder extends Order {
  customerId?: string | null;
  /** The customer's own profile — distinct from customerName, which is whatever name was typed for this specific order. */
  customer?: {
    id: string;
    phone: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  /** The saved address this order was delivered to, if any — its coordinates let the admin see the exact pin the customer placed on the map. */
  address?: {
    lat: number | null;
    lng: number | null;
  } | null;
}

export type DiscountCodeSource = "manual" | "birthday";

export interface AdminDiscountCode {
  id: string;
  code: string;
  percent: number;
  isActive: boolean;
  source: DiscountCodeSource;
  customerId?: string | null;
  customer?: {
    id: string;
    phone: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  expiresAt?: string | null;
  usedAt?: string | null;
  createdAt: string;
}

export interface AdminAddress {
  id: string;
  title?: string | null;
  address: string;
  details?: string | null;
  phone?: string | null;
  lat?: number | null;
  lng?: number | null;
  isDefault?: boolean;
}

export type CustomerSource = "website" | "admin";

export const CUSTOMER_SOURCE_LABELS: Record<CustomerSource, string> = {
  website: "ثبت‌نام از سایت",
  admin: "ثبت دستی توسط ادمین",
};

export interface AdminCustomer {
  id: string;
  phone: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  birthDate?: string | null;
  source: CustomerSource;
  walletBalance: number;
  /** Only on the wallet customers list. */
  loyalty?: LoyaltyStatus;
  createdAt: string;
  lastOrderAt?: string | null;
  _count?: { orders: number };
  orders?: AdminOrder[];
  addresses?: AdminAddress[];
}

export type { WalletTransactionType, WalletTransaction as AdminWalletTransaction } from "./order";
export { WALLET_TRANSACTION_TYPE_LABELS } from "./order";

export type AdminMessageType = "birthday" | "cashback_expiry" | "new_order";

export interface AdminMessage {
  id: string;
  type: AdminMessageType;
  customerId?: string | null;
  customer?: {
    id: string;
    phone: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  title: string;
  body: string;
  isRead: boolean;
  actionedAt?: string | null;
  createdAt: string;
}
