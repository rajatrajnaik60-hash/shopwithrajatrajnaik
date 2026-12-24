import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_COUPONS,
  DEFAULT_PRODUCTS,
  DEFAULT_PUBLIC_UPI,
  DEFAULT_STORE_SETTINGS,
} from '../lib/catalogDefaults';
import { auth, db, handleFirestoreError, OperationType, signInWithGoogleSafely } from '../lib/firebase';
import type {
  CartItem,
  Category,
  Coupon,
  CustomerAccount,
  OrderItem,
  OrderRecord,
  PaymentStatusPublic,
  Product,
  PublicPaymentOption,
  ShippingAddress,
  StoreSettings,
} from '../types';

interface CheckoutPayload {
  address: ShippingAddress;
  couponCode?: string;
  policyAccepted: boolean;
}

interface StoreContextValue {
  authReady: boolean;
  googleUser: FirebaseUser | null;
  customerAccount: CustomerAccount | null;
  customerToken: string | null;
  products: Product[];
  categories: Category[];
  coupons: Coupon[];
  storeSettings: StoreSettings;
  publicUpi: PublicPaymentOption;
  catalogLoading: boolean;
  cart: CartItem[];
  appliedCoupon: Coupon | null;
  wishlistIds: string[];
  savedAddresses: ShippingAddress[];
  localOrders: OrderRecord[];
  syncedOrders: OrderRecord[];
  allMyOrders: OrderRecord[];
  toastMessage: string | null;
  showToast: (msg: string) => void;
  refreshCatalog: () => Promise<void>;
  addToCart: (product: Product, variation: string, quantity?: number) => void;
  updateCartQty: (productId: string, variation: string, quantity: number) => void;
  removeFromCart: (productId: string, variation: string) => void;
  clearCart: () => void;
  applyCouponCode: (code: string) => { ok: boolean; message: string };
  removeCoupon: () => void;
  toggleWishlist: (productId: string) => Promise<void>;
  saveAddress: (address: ShippingAddress) => Promise<void>;
  deleteAddress: (addressId: string) => Promise<void>;
  placeOrder: (payload: CheckoutPayload) => Promise<OrderRecord>;
  checkVerifiedPaymentStatus: (orderId: string) => Promise<PaymentStatusPublic | null>;
  lookupOrderForTracking: (queryText: string) => Promise<OrderRecord | PaymentStatusPublic | null>;
  loginCustomer: (email: string, password: string) => Promise<void>;
  registerCustomer: (data: {
    fullName: string;
    email: string;
    mobile: string;
    password: string;
  }) => Promise<void>;
  logoutCustomer: () => void;
  changeCustomerPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  clearLocalOrders: () => void;
  linkGoogleAccount: () => Promise<void>;
  unlinkGoogleAccount: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const LS_KEYS = {
  CART: 'srn_cart_v1',
  WISHLIST: 'srn_wishlist_v1',
  ADDRESSES: 'srn_addresses_v1',
  ORDERS: 'srn_orders_v1',
  GUEST_REF: 'srn_guest_ref_v1',
};

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function getOrCreateGuestRef(): string {
  try {
    const existing = localStorage.getItem(LS_KEYS.GUEST_REF);
    if (existing && /^guest_[a-zA-Z0-9_\-]+$/.test(existing)) {
      return existing;
    }
    const generated = `guest_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    localStorage.setItem(LS_KEYS.GUEST_REF, generated);
    return generated;
  } catch {
    return `guest_${Date.now()}`;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);

  // In-memory only Bearer token for email/password customer sessions
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customerAccount, setCustomerAccount] = useState<CustomerAccount | null>(null);

  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [coupons, setCoupons] = useState<Coupon[]>(DEFAULT_COUPONS);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [publicUpi, setPublicUpi] = useState<PublicPaymentOption>(DEFAULT_PUBLIC_UPI);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => readLocalJson<CartItem[]>(LS_KEYS.CART, []));
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readLocalJson<string[]>(LS_KEYS.WISHLIST, [])
  );
  const [savedAddresses, setSavedAddresses] = useState<ShippingAddress[]>(() =>
    readLocalJson<ShippingAddress[]>(LS_KEYS.ADDRESSES, [])
  );
  const [localOrders, setLocalOrders] = useState<OrderRecord[]>(() =>
    readLocalJson<OrderRecord[]>(LS_KEYS.ORDERS, [])
  );
  const [syncedOrders, setSyncedOrders] = useState<OrderRecord[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    writeLocalJson(LS_KEYS.CART, cart);
  }, [cart]);

  useEffect(() => {
    writeLocalJson(LS_KEYS.WISHLIST, wishlistIds);
  }, [wishlistIds]);

  useEffect(() => {
    writeLocalJson(LS_KEYS.ADDRESSES, savedAddresses);
  }, [savedAddresses]);

  useEffect(() => {
    writeLocalJson(LS_KEYS.ORDERS, localOrders);
  }, [localOrders]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setGoogleUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [prodSnap, catSnap, coupSnap, settingsSnap, upiSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), limit(100))),
        getDocs(query(collection(db, 'categories'), orderBy('displayOrder', 'asc'), limit(50))),
        getDocs(query(collection(db, 'coupons'), where('active', '==', true), limit(30))),
        getDoc(doc(db, 'storeSettings', 'public')),
        getDoc(doc(db, 'publicPaymentOptions', 'upi')),
      ]);

      if (!prodSnap.empty) {
        const list = prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
        setProducts(list.filter((p) => p.active));
      } else {
        setProducts([]);
      }

      if (!catSnap.empty) {
        const catList = catSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Category, 'id'>),
        }));
        setCategories(catList.filter((c) => c.active));
      } else {
        setCategories(settingsSnap.exists() ? [] : DEFAULT_CATEGORIES);
      }

      if (!coupSnap.empty) {
        setCoupons(
          coupSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) }))
        );
      } else {
        setCoupons(DEFAULT_COUPONS);
      }

      if (settingsSnap.exists()) {
        setStoreSettings(settingsSnap.data() as StoreSettings);
      }

      if (upiSnap.exists()) {
        setPublicUpi(upiSnap.data() as PublicPaymentOption);
      }
    } catch {
      // Fall back silently to default curated catalog if Firestore is not yet seeded
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  // Sync optional Google-linked profile, addresses, and orders
  useEffect(() => {
    if (!authReady || !googleUser || !googleUser.emailVerified) {
      setSyncedOrders([]);
      return;
    }

    const uid = googleUser.uid;
    let active = true;

    const syncGoogleAccountData = async () => {
      try {
        // Ensure user profile doc exists
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid,
            displayName: googleUser.displayName || 'Customer',
            email: googleUser.email || '',
            wishlistIds: wishlistIds.slice(0, 50),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = userSnap.data() as { wishlistIds?: string[] };
          if (Array.isArray(data.wishlistIds) && data.wishlistIds.length > 0) {
            setWishlistIds((prev) => Array.from(new Set([...prev, ...data.wishlistIds!])));
          }
        }

        // Load synced addresses
        const addrSnap = await getDocs(query(collection(db, 'users', uid, 'addresses'), limit(20)));
        if (active && !addrSnap.empty) {
          const cloudAddresses = addrSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ShippingAddress, 'id'>),
          }));
          setSavedAddresses((prev) => {
            const merged: ShippingAddress[] = [...cloudAddresses];
            for (const local of prev) {
              if (
                !merged.some(
                  (m) =>
                    m.pincode === local.pincode &&
                    m.houseFlat.toLowerCase() === local.houseFlat.toLowerCase()
                )
              ) {
                merged.push(local);
              }
            }
            return merged;
          });
        }

        // Load synced orders
        const ordersSnap = await getDocs(
          query(collection(db, 'orders'), where('userId', '==', uid), limit(50))
        );
        if (active) {
          const fetched: OrderRecord[] = [];
          for (const d of ordersSnap.docs) {
            const orderData = d.data() as Omit<OrderRecord, 'id'>;
            const itemsSnap = await getDocs(
              query(collection(db, 'orders', d.id, 'items'), limit(50))
            );
            const items = itemsSnap.docs.map((itemDoc) => ({
              id: itemDoc.id,
              ...(itemDoc.data() as Omit<OrderItem, 'id'>),
            }));
            fetched.push({ id: d.id, ...orderData, items });
          }
          setSyncedOrders(fetched);
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }
      }
    };

    void syncGoogleAccountData();

    return () => {
      active = false;
    };
  }, [authReady, googleUser]);

  const allMyOrders = useMemo(() => {
    const map = new Map<string, OrderRecord>();
    for (const o of localOrders) {
      map.set(o.id, o);
    }
    for (const o of syncedOrders) {
      map.set(o.id, { ...(map.get(o.id) || {}), ...o });
    }
    return Array.from(map.values()).sort((a, b) => {
      const timeA = a.createdAtIso ? new Date(a.createdAtIso).getTime() : 0;
      const timeB = b.createdAtIso ? new Date(b.createdAtIso).getTime() : 0;
      return timeB - timeA;
    });
  }, [localOrders, syncedOrders]);

  const addToCart = useCallback(
    (product: Product, variation: string, quantity = 1) => {
      if (product.stock <= 0) {
        showToast('This item is currently out of stock.');
        return;
      }
      setCart((prev) => {
        const idx = prev.findIndex(
          (item) => item.productId === product.id && item.variation === variation
        );
        if (idx >= 0) {
          const next = [...prev];
          const updatedQty = Math.min(product.stock, next[idx].quantity + quantity);
          next[idx] = { ...next[idx], quantity: updatedQty };
          return next;
        }
        return [
          ...prev,
          {
            productId: product.id,
            productName: product.name,
            variation,
            quantity: Math.min(product.stock, quantity),
            unitPrice: product.price,
            imageUrl: product.images[0] || '',
            maxStock: product.stock,
          },
        ];
      });
      showToast(`Added "${product.name}" to your bag.`);
    },
    [showToast]
  );

  const updateCartQty = useCallback((productId: string, variation: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) =>
        prev.filter((i) => !(i.productId === productId && i.variation === variation))
      );
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId && item.variation === variation
          ? { ...item, quantity: Math.min(item.maxStock, quantity) }
          : item
      )
    );
  }, []);

  const removeFromCart = useCallback((productId: string, variation: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variation === variation))
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCoupon(null);
  }, []);

  const applyCouponCode = useCallback(
    (code: string) => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) {
        return { ok: false, message: 'Enter a coupon code.' };
      }
      const match = coupons.find((c) => c.code.toUpperCase() === normalized && c.active);
      if (!match) {
        return { ok: false, message: 'Invalid or expired coupon code.' };
      }
      if (match.usedCount >= match.usageLimit) {
        return { ok: false, message: 'This coupon has reached its usage limit.' };
      }
      const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
      if (subtotal < match.minOrder) {
        return {
          ok: false,
          message: `Minimum order of ₹${match.minOrder.toLocaleString('en-IN')} required for ${match.code}.`,
        };
      }
      setAppliedCoupon(match);
      return { ok: true, message: `Coupon ${match.code} applied.` };
    },
    [cart, coupons]
  );

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
  }, []);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlistIds.includes(productId);
      const next = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [...wishlistIds, productId].slice(0, 50);
      setWishlistIds(next);
      showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.');

      if (googleUser && googleUser.emailVerified) {
        try {
          const userRef = doc(db, 'users', googleUser.uid);
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            await setDoc(
              userRef,
              {
                ...snap.data(),
                wishlistIds: next,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${googleUser.uid}`);
        }
      }
    },
    [googleUser, showToast, wishlistIds]
  );

  const saveAddress = useCallback(
    async (address: ShippingAddress) => {
      const addrId = address.id || `addr_${Date.now()}`;
      const normalized: ShippingAddress = {
        ...address,
        id: addrId,
        isDefault: savedAddresses.length === 0 ? true : Boolean(address.isDefault),
      };

      setSavedAddresses((prev) => {
        const filtered = prev.filter((a) => a.id !== addrId);
        const mapped = normalized.isDefault
          ? filtered.map((a) => ({ ...a, isDefault: false }))
          : filtered;
        return [normalized, ...mapped];
      });

      if (googleUser && googleUser.emailVerified) {
        const path = `users/${googleUser.uid}/addresses/${addrId}`;
        try {
          await setDoc(doc(db, 'users', googleUser.uid, 'addresses', addrId), {
            fullName: normalized.fullName,
            mobile: normalized.mobile,
            email: normalized.email || '',
            houseFlat: normalized.houseFlat,
            areaStreet: normalized.areaStreet,
            city: normalized.city,
            state: normalized.state,
            pincode: normalized.pincode,
            isDefault: Boolean(normalized.isDefault),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
      showToast('Delivery address saved.');
    },
    [googleUser, savedAddresses.length, showToast]
  );

  const deleteAddress = useCallback(
    async (addressId: string) => {
      setSavedAddresses((prev) => prev.filter((a) => a.id !== addressId));
      if (googleUser && googleUser.emailVerified) {
        try {
          await deleteDoc(doc(db, 'users', googleUser.uid, 'addresses', addressId));
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `users/${googleUser.uid}/addresses/${addressId}`
          );
        }
      }
      showToast('Address removed.');
    },
    [googleUser, showToast]
  );

  const placeOrder = useCallback(
    async (payload: CheckoutPayload): Promise<OrderRecord> => {
      if (cart.length === 0) {
        throw new Error('Your shopping bag is empty.');
      }

      const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      let discount = 0;
      const couponToUse = appliedCoupon;
      if (couponToUse && subtotal >= couponToUse.minOrder) {
        if (couponToUse.type === 'percentage') {
          discount = Math.min(
            couponToUse.maxDiscount || Infinity,
            Math.round((subtotal * couponToUse.value) / 100)
          );
        } else {
          discount = Math.min(subtotal, couponToUse.value);
        }
      }

      const discountedSubtotal = Math.max(0, subtotal - discount);
      const gstAmount = 0;
      const shippingCharge = 0;
      const totalAmount = Math.round(discountedSubtotal);
      const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

      const randomSuffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      const timestampPart = Date.now().toString().slice(-6);
      const orderId = `ord_${timestampPart}_${randomSuffix.toLowerCase()}`;
      let orderNumber = `SRN-${timestampPart}-${randomSuffix}`;
      try {
        const seqRes = await fetch('/api/orders/next-number', { method: 'POST' });
        if (seqRes.ok) {
          const seqData = (await seqRes.json()) as { orderNumber?: string };
          if (seqData.orderNumber && /^[A-Z0-9\-]+$/.test(seqData.orderNumber)) {
            orderNumber = seqData.orderNumber;
          }
        }
      } catch {
        // Keep timestamp fallback if sequence endpoint is temporarily unavailable
      }
      const paymentId = `pay_${timestampPart}_${randomSuffix.toLowerCase()}`;
      const paymentReference = `UPI-${timestampPart}-${randomSuffix}`;

      const isVerifiedGoogle = Boolean(googleUser && googleUser.emailVerified);
      const userId = isVerifiedGoogle ? googleUser!.uid : null;
      const customerRef = isVerifiedGoogle
        ? googleUser!.uid
        : customerAccount?.customerRef || getOrCreateGuestRef();

      const cleanAddress: ShippingAddress = {
        fullName: payload.address.fullName.trim(),
        mobile: payload.address.mobile.trim(),
        email: payload.address.email?.trim() || customerAccount?.email || '',
        houseFlat: payload.address.houseFlat.trim(),
        areaStreet: payload.address.areaStreet.trim(),
        city: payload.address.city.trim(),
        state: payload.address.state.trim(),
        pincode: payload.address.pincode.trim(),
      };

      const orderDocData = {
        orderNumber,
        userId,
        customerRef,
        customerName: cleanAddress.fullName,
        customerMobile: cleanAddress.mobile,
        customerEmail: cleanAddress.email || '',
        shippingAddress: {
          fullName: cleanAddress.fullName,
          mobile: cleanAddress.mobile,
          email: cleanAddress.email || '',
          houseFlat: cleanAddress.houseFlat,
          areaStreet: cleanAddress.areaStreet,
          city: cleanAddress.city,
          state: cleanAddress.state,
          pincode: cleanAddress.pincode,
        },
        subtotal,
        discount,
        couponCode: couponToUse?.code || '',
        gstAmount,
        shippingCharge,
        totalAmount,
        itemCount,
        paymentMethod: 'upi' as const,
        paymentReference,
        orderStatus: 'Payment Pending' as const,
        paymentStatus: 'pending' as const,
        verificationStatus: 'unverified' as const,
        policyAccepted: true,
        deliveryEstimate: storeSettings.deliveryEstimate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const orderItems: OrderItem[] = cart.map((item, idx) => ({
        id: `item_${idx + 1}_${item.productId.slice(0, 12)}`,
        orderId,
        productId: item.productId,
        productName: item.productName,
        variation: item.variation,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.unitPrice * item.quantity,
        imageUrl: item.imageUrl,
      }));

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'orders', orderId), orderDocData);

        for (const item of orderItems) {
          batch.set(doc(db, 'orders', orderId, 'items', item.id!), {
            orderId: item.orderId,
            productId: item.productId,
            productName: item.productName,
            variation: item.variation || '',
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
            imageUrl: item.imageUrl || '',
            createdAt: serverTimestamp(),
          });
        }

        batch.set(doc(db, 'payments', paymentId), {
          orderId,
          orderNumber,
          userId,
          customerRef,
          amount: totalAmount,
          method: 'upi',
          upiId: publicUpi.upiId,
          paymentReference,
          status: 'pending',
          verificationStatus: 'unverified',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'paymentStatuses', orderId), {
          orderNumber,
          orderStatus: 'Payment Pending',
          paymentStatus: 'pending',
          verificationStatus: 'unverified',
          deliveryEstimate: storeSettings.deliveryEstimate,
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      }

      const localCopy: OrderRecord = {
        id: orderId,
        orderNumber,
        userId,
        customerRef,
        customerName: cleanAddress.fullName,
        customerMobile: cleanAddress.mobile,
        customerEmail: cleanAddress.email,
        shippingAddress: cleanAddress,
        subtotal,
        discount,
        couponCode: couponToUse?.code || '',
        gstAmount,
        shippingCharge,
        totalAmount,
        itemCount,
        paymentMethod: 'upi',
        paymentReference,
        orderStatus: 'Payment Pending',
        paymentStatus: 'pending',
        verificationStatus: 'unverified',
        policyAccepted: true,
        deliveryEstimate: storeSettings.deliveryEstimate,
        items: orderItems,
        createdAtIso: new Date().toISOString(),
      };

      setLocalOrders((prev) => [localCopy, ...prev]);
      clearCart();
      return localCopy;
    },
    [appliedCoupon, cart, clearCart, customerAccount, googleUser, publicUpi.upiId, storeSettings]
  );

  const checkVerifiedPaymentStatus = useCallback(
    async (orderId: string): Promise<PaymentStatusPublic | null> => {
      try {
        const snap = await getDoc(doc(db, 'paymentStatuses', orderId));
        if (!snap.exists()) return null;
        const data = snap.data() as Omit<PaymentStatusPublic, 'orderId'>;
        const statusObj: PaymentStatusPublic = {
          orderId: snap.id,
          ...data,
        };
        setLocalOrders((prev) =>
          prev.map((ord) =>
            ord.id === orderId
              ? {
                  ...ord,
                  orderStatus: statusObj.orderStatus,
                  paymentStatus: statusObj.paymentStatus,
                  verificationStatus: statusObj.verificationStatus,
                  courierName: statusObj.courierName ?? ord.courierName,
                  trackingNumber: statusObj.trackingNumber ?? ord.trackingNumber,
                  deliveryEstimate: statusObj.deliveryEstimate ?? ord.deliveryEstimate,
                }
              : ord
          )
        );
        return statusObj;
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `paymentStatuses/${orderId}`);
      }
    },
    []
  );

  const lookupOrderForTracking = useCallback(
    async (queryText: string): Promise<OrderRecord | PaymentStatusPublic | null> => {
      const cleaned = queryText.trim();
      if (!cleaned) return null;

      // 1. Check localOrders and syncedOrders by orderId or orderNumber
      const localMatch = allMyOrders.find(
        (o) =>
          o.id.toLowerCase() === cleaned.toLowerCase() ||
          o.orderNumber.toLowerCase() === cleaned.toLowerCase()
      );
      if (localMatch) {
        // Also refresh status from Firestore paymentStatuses/{orderId}
        try {
          const fresh = await checkVerifiedPaymentStatus(localMatch.id);
          if (fresh) {
            return {
              ...localMatch,
              orderStatus: fresh.orderStatus,
              paymentStatus: fresh.paymentStatus,
              verificationStatus: fresh.verificationStatus,
              courierName: fresh.courierName ?? localMatch.courierName,
              trackingNumber: fresh.trackingNumber ?? localMatch.trackingNumber,
              deliveryEstimate: fresh.deliveryEstimate ?? localMatch.deliveryEstimate,
            };
          }
        } catch {
          // Return local match if offline
        }
        return localMatch;
      }

      // 2. If user entered a direct orderId, try non-PII paymentStatuses/{orderId}
      if (/^[a-zA-Z0-9_\-]+$/.test(cleaned)) {
        try {
          const statusSnap = await getDoc(doc(db, 'paymentStatuses', cleaned));
          if (statusSnap.exists()) {
            return {
              orderId: statusSnap.id,
              ...(statusSnap.data() as Omit<PaymentStatusPublic, 'orderId'>),
            };
          }
        } catch {
          return null;
        }
      }

      return null;
    },
    [allMyOrders, checkVerifiedPaymentStatus]
  );

  const loginCustomer = useCallback(async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Sign in failed.');
    }
    setCustomerToken(data.token);
    setCustomerAccount(data.user);
  }, []);

  const registerCustomer = useCallback(
    async (payload: { fullName: string; email: string; mobile: string; password: string }) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Registration failed.');
      }
      setCustomerToken(data.token);
      setCustomerAccount(data.user);
    },
    []
  );

  const logoutCustomer = useCallback(() => {
    setCustomerToken(null);
    setCustomerAccount(null);
    showToast('Signed out.');
  }, [showToast]);

  const changeCustomerPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!customerToken) {
        throw new Error('Please sign in with your email and password first.');
      }
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to update password.');
      }
      showToast('Account password updated.');
    },
    [customerToken, showToast]
  );

  const clearLocalOrders = useCallback(() => {
    setLocalOrders([]);
    try {
      localStorage.removeItem(LS_KEYS.ORDERS);
    } catch {
      // ignore
    }
  }, []);

  const linkGoogleAccount = useCallback(async () => {
    const res = await signInWithGoogleSafely();
    if (res.ok) {
      showToast('Google account linked for cross-device sync.');
    } else if (res.cancelled) {
      showToast('Google sign-in was cancelled.');
    } else if (res.errorMessage) {
      showToast(res.errorMessage);
    }
  }, [showToast]);

  const unlinkGoogleAccount = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
      showToast('Google account disconnected.');
    } catch {
      showToast('Unable to disconnect Google account right now.');
    }
  }, [showToast]);

  const value: StoreContextValue = {
    authReady,
    googleUser,
    customerAccount,
    customerToken,
    products,
    categories,
    coupons,
    storeSettings,
    publicUpi,
    catalogLoading,
    cart,
    appliedCoupon,
    wishlistIds,
    savedAddresses,
    localOrders,
    syncedOrders,
    allMyOrders,
    toastMessage,
    showToast,
    refreshCatalog,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    applyCouponCode,
    removeCoupon,
    toggleWishlist,
    saveAddress,
    deleteAddress,
    placeOrder,
    checkVerifiedPaymentStatus,
    lookupOrderForTracking,
    loginCustomer,
    registerCustomer,
    logoutCustomer,
    changeCustomerPassword,
    clearLocalOrders,
    linkGoogleAccount,
    unlinkGoogleAccount,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
