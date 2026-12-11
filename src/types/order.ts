export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready"
  | "delivered"
  | "cancelled";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "در انتظار تایید",
  confirmed: "تایید شده",
  preparing: "در حال آماده‌سازی",
  ready: "آماده تحویل",
  delivered: "تحویل داده شده",
  cancelled: "لغو شده",
};

export type PaymentStatus = "pending" | "paid" | "failed";

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "در انتظار پرداخت",
  paid: "پرداخت شده",
  failed: "پرداخت ناموفق",
};

export type OrderType = "instant" | "preorder";

export type OrderSource = "website" | "admin";

export const ORDER_SOURCE_LABELS: Record<OrderSource, string> = {
  website: "ثبت شده در سایت",
  admin: "ثبت دستی توسط ادمین",
};

export type DeliveryMethod = "delivery" | "pickup";

export interface OrderItem {
  id: string;
  title: string;
  productId?: string | null;
  variantId?: string | null;
  variantTitle?: string | null;
  /** Addons chosen for this line; `price` already includes their cost. */
  addons?: { name: string; price: number }[] | null;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: number;
  customerPhone: string;
  customerName?: string | null;
  status: OrderStatus;
  orderType: OrderType;
  source: OrderSource;
  deliveryMethod: DeliveryMethod;
  addressId?: string | null;
  scheduledDate?: string | null;
  scheduledTimeSlot?: string | null;
  addressText?: string | null;
  distanceKm?: number | null;
  subtotal: number;
  discountCode?: string | null;
  discountAmount: number;
  tax: number;
  shippingCost: number;
  total: number;
  note?: string | null;
  paymentStatus: PaymentStatus;
  paymentRefId?: string | null;
  walletAmountUsed: number;
  /** Admin order GET only: this order's own cashback still unspent in the wallet. */
  walletCashbackRemaining?: number;
  walletCashbackAmount: number;
  /** Toman per loyalty point in effect when the order was placed. */
  loyaltyTomanPerPoint?: number;
  items: OrderItem[];
  createdAt: string;
}

export type WalletTransactionType =
  | "cashback"
  | "redeem"
  | "refund"
  | "cashback_reversal"
  | "cashback_expired"
  | "admin_deduction"
  | "admin_credit";

export const WALLET_TRANSACTION_TYPE_LABELS: Record<WalletTransactionType, string> = {
  admin_credit: "افزایش دستی توسط ادمین",
  admin_deduction: "کسر بابت اصلاح خطای سیستمی",
  cashback: "پاداش خرید",
  redeem: "استفاده در سفارش",
  refund: "بازگشت وجه",
  cashback_reversal: "کسر بابت لغو سفارش",
  cashback_expired: "کسر بابت انقضای پاداش",
};

export interface WalletTransaction {
  id: string;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  orderId?: string | null;
  note?: string | null;
  createdAt: string;
}
