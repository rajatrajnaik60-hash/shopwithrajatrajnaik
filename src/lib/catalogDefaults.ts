import type { Category, Coupon, Product, PublicPaymentOption, StoreSettings } from '../types';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'Shop with Rajatraj Naik',
  tagline: 'Thoughtfully crafted Indian objects for home, wardrobe, and everyday rituals.',
  supportEmail: 'support@shoprajatrajnaik.in',
  supportPhone: '+91 98200 00108',
  flatShipping: 0,
  freeShippingThreshold: 0,
  gstRate: 0,
  deliveryEstimate: '5–10 working days across India',
  returnPolicy: 'Strict No Return & No Exchange policy on all fulfilled prepaid UPI orders.',
};

export const DEFAULT_PUBLIC_UPI: PublicPaymentOption = {
  upiId: 'rajatrajnaik@upi',
  payeeName: 'Shop with Rajatraj Naik',
  qrImageUrl: '',
  upiEnabled: true,
  gatewayEnabled: false,
  gatewayProvider: '',
};

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'cat_home_decor',
    name: 'Home & Rituals',
    slug: 'home-rituals',
    description: 'Solid Moradabad brassware and calm architectural accents crafted for Indian homes.',
    displayOrder: 1,
    active: true,
  },
  {
    id: 'cat_apparel',
    name: 'Handloom Apparel',
    slug: 'handloom-apparel',
    description: 'Breathable khadi linen and natural-dyed garments woven by master artisans.',
    displayOrder: 2,
    active: true,
  },
  {
    id: 'cat_carry',
    name: 'Everyday Carry',
    slug: 'everyday-carry',
    description: 'Vegetable-tanned full-grain leather folios built to age with character.',
    displayOrder: 3,
    active: true,
  },
  {
    id: 'cat_tableware',
    name: 'Kitchen & Table',
    slug: 'kitchen-table',
    description: 'Studio stoneware chai sets and pure hammered copper hydration vessels.',
    displayOrder: 4,
    active: true,
  },
];

export const DEFAULT_PRODUCTS: Product[] = [];

export const DEFAULT_COUPONS: Coupon[] = [
  {
    id: 'coup_welcome10',
    code: 'WELCOME10',
    type: 'percentage',
    value: 10,
    minOrder: 1500,
    maxDiscount: 500,
    usageLimit: 500,
    usedCount: 0,
    active: true,
  },
];
