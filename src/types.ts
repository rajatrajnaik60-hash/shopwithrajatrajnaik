export const INDIAN_STATES_AND_UTS = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const;

export type OrderStatus =
  | 'Payment Pending'
  | 'Processing'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type VerificationStatus = 'unverified' | 'verified' | 'rejected';

export interface Product {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  price: number;
  compareAtPrice?: number;
  description: string;
  highlights: string[];
  variations: string[];
  sizes?: string[];
  images: string[];
  stock: number;
  sku: string;
  featured: boolean;
  trending: boolean;
  newArrival: boolean;
  bestSeller: boolean;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrder: number;
  maxDiscount: number;
  usageLimit: number;
  usedCount: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  flatShipping: number;
  freeShippingThreshold: number;
  gstRate: number;
  deliveryEstimate: string;
  returnPolicy: string;
  updatedAt?: unknown;
}

export interface PublicPaymentOption {
  upiId: string;
  payeeName: string;
  qrImageUrl?: string;
  upiEnabled: boolean;
  gatewayEnabled?: boolean;
  gatewayProvider?: string;
  updatedAt?: unknown;
}

export interface OwnerPaymentMethod {
  upiId: string;
  payeeName: string;
  qrImageUrl?: string;
  upiEnabled: boolean;
  notes?: string;
  updatedAt?: unknown;
}

export interface ShippingAddress {
  id?: string;
  fullName: string;
  mobile: string;
  email?: string;
  houseFlat: string;
  areaStreet: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface CartItem {
  productId: string;
  productName: string;
  variation: string;
  quantity: number;
  unitPrice: number;
  imageUrl: string;
  maxStock: number;
}

export interface OrderItem {
  id?: string;
  orderId: string;
  productId: string;
  productName: string;
  variation?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl?: string;
  createdAt?: unknown;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string | null;
  customerRef: string;
  customerName: string;
  customerMobile: string;
  customerEmail?: string;
  shippingAddress: ShippingAddress;
  subtotal: number;
  discount: number;
  couponCode?: string;
  gstAmount: number;
  shippingCharge: number;
  totalAmount: number;
  itemCount: number;
  paymentMethod: 'upi';
  paymentReference: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  verificationStatus: VerificationStatus;
  policyAccepted: boolean;
  courierName?: string;
  trackingNumber?: string;
  deliveryEstimate?: string;
  items?: OrderItem[];
  createdAtIso?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  userId: string | null;
  customerRef: string;
  amount: number;
  method: 'upi';
  upiId?: string;
  paymentReference: string;
  status: PaymentStatus;
  verificationStatus: VerificationStatus;
  verifiedBy?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentStatusPublic {
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  verificationStatus: VerificationStatus;
  courierName?: string;
  trackingNumber?: string;
  deliveryEstimate?: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  subject: string;
  message: string;
  status: 'new' | 'in_progress' | 'resolved';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  customerRef: string;
  name: string;
  email?: string;
  mobile?: string;
  totalOrders?: number;
  totalSpent?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryLog {
  id: string;
  productId: string;
  productName: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  action: string;
  targetType: string;
  targetId?: string;
  summary: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface CustomerAccount {
  id: string;
  customerRef: string;
  fullName: string;
  email: string;
  mobile: string;
  createdAt: string;
}
