export type CategoryTabId = 'bakery' | 'drinks'

export interface CategoryTab {
  id: CategoryTabId
  label: string
}

export interface MenuItemVariant {
  id: string
  title: string
  description?: string
  price: number
  weight?: string
  stock?: number
  image?: string
}

export interface MenuItemAddon {
  id: string
  name: string
  price: number
}

export type ServingTable = { headers: string[]; rows: string[][] }

export interface MenuItem {
  id: string
  title: string
  description: string
  price: number
  images: string[]
  category?: string
  weight?: string
  ingredients?: string
  servingSize?: string
  /** Admin-defined table; when present the modal shows a button that opens it instead of the plain servingSize text. */
  servingTable?: ServingTable
  discountPercent?: number
  /** Replaces discountPercent when this item is preordered. Undefined means preorders get the regular discount. */
  preorderDiscountPercent?: number
  stock?: number
  /** Shared by a parent product and the dependents drawing on its stock — together they can't exceed that one pool. Absent when standalone. */
  stockGroupId?: string
  isAvailable: boolean
  allowPreorder: boolean
  /** Weekdays (0=Sunday … 6=Saturday) this item can be preordered for. Empty means every day. */
  preorderWeekdays: number[]
  pickupOnly: boolean
  variants?: MenuItemVariant[]
  /** Optional extras the customer may tick when adding this item to their cart. */
  addons?: MenuItemAddon[]
  /** Combo items only, when the admin opted in — days left until the combo expires. */
  comboDaysLeft?: number
}

export interface Category {
  id: string
  title: string
  image: string
  note?: string
  items: MenuItem[]
}

export type NewItem = MenuItem

export function getDiscountedPrice(price: number, discountPercent?: number) {
  if (!discountPercent) return price
  return Math.round((price * (1 - discountPercent / 100)) / 1000) * 1000
}

/** Mirrors the server: a preorderable item's preorder discount (when set) replaces its regular discount on preorders. */
export function getEffectiveDiscountPercent(
  item: Pick<MenuItem, 'discountPercent' | 'preorderDiscountPercent' | 'allowPreorder'>,
  orderType: 'instant' | 'preorder',
): number | undefined {
  if (orderType === 'preorder' && item.allowPreorder && item.preorderDiscountPercent !== undefined) {
    return item.preorderDiscountPercent
  }
  return item.discountPercent
}

export const siteConfig = {
  contact: {
    phone: '09960080286',
    whatsapp: '989960080286',
    email: 'flourishbakery2025@gmail.com',
    address: 'مازندران، نوشهر، بلوار کریمی، صد متر بعد از پاساژ لنگر',
    postalCode: '4651674469',
    mapUrl:'https://maps.app.goo.gl/Q8UY1Cci1fnvFiHs8',
    mapEmbedUrl: 'https://maps.google.com/maps?q=36.6549149,51.4902702&z=17&output=embed',
    lat: 36.6549149,
    lng: 51.4902702,
    hours: 'شنبه تا جمعه، ۹:۰۰ الی ۲۲:۳۰',
    instagram: 'https://www.instagram.com/flourishbakery.ir',
  },
}
