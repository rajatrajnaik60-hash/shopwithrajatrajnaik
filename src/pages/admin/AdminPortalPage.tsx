import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Download, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_COUPONS,
  DEFAULT_PRODUCTS,
  DEFAULT_PUBLIC_UPI,
  DEFAULT_STORE_SETTINGS,
} from '../../lib/catalogDefaults';
import { auth, db, handleFirestoreError, OperationType, signInWithGoogleSafely } from '../../lib/firebase';
import { downloadOrderInvoicePdf, formatINR } from '../../lib/format';
import type {
  AuditLog,
  Category,
  ContactMessage,
  Coupon,
  InventoryLog,
  OrderItem,
  OrderRecord,
  OrderStatus,
  OwnerPaymentMethod,
  PaymentRecord,
  Product,
  StoreSettings,
} from '../../types';
import { AdminCatalogTabs } from './AdminCatalogTabs';

type AdminTabKey =
  | 'dashboard'
  | 'payment-method'
  | 'orders'
  | 'payments'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'customers'
  | 'coupons'
  | 'shipping'
  | 'invoices'
  | 'inquiries'
  | 'settings'
  | 'system-reset'
  | 'security-logs';

const ADMIN_TABS: { key: AdminTabKey; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'payment-method', label: 'My Payment Method' },
  { key: 'orders', label: 'Orders' },
  { key: 'payments', label: 'Payments' },
  { key: 'products', label: 'Products' },
  { key: 'categories', label: 'Categories' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'customers', label: 'Customers' },
  { key: 'coupons', label: 'Coupons' },
  { key: 'shipping', label: 'Shipping' },
  { key: 'invoices', label: 'Invoices' },
  { key: 'inquiries', label: 'Inquiries' },
  { key: 'settings', label: 'Settings' },
  { key: 'system-reset', label: 'System Reset' },
  { key: 'security-logs', label: 'Security Logs' },
];

const ORDER_STATUSES: OrderStatus[] = [
  'Payment Pending',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Refunded',
];

export function AdminPortalPage() {
  const { googleUser, refreshCatalog, showToast, clearLocalOrders } = useStore();

  // In-memory only admin session token (never stored in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{
    configured: boolean;
    claimed: boolean;
    requiresSetup: boolean;
    lockedUntil: number | null;
    remainingAttempts: number;
  } | null>(null);

  const [passcodeInput, setPasscodeInput] = useState('');
  const [setupPasscode, setSetupPasscode] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabKey>('dashboard');
  const [isOwnerVerifiedInFirestore, setIsOwnerVerifiedInFirestore] = useState(false);
  const [firestoreCheckError, setFirestoreCheckError] = useState<string | null>(null);
  const [googleAuthBusy, setGoogleAuthBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  // Admin datasets
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [coupons, setCoupons] = useState<Coupon[]>(DEFAULT_COUPONS);
  const [inquiries, setInquiries] = useState<ContactMessage[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [ownerUpi, setOwnerUpi] = useState<OwnerPaymentMethod>({
    upiId: DEFAULT_PUBLIC_UPI.upiId,
    payeeName: DEFAULT_PUBLIC_UPI.payeeName,
    qrImageUrl: '',
    upiEnabled: true,
    notes: '',
  });
  const [firestoreHasProducts, setFirestoreHasProducts] = useState(true);
  const [nextOrderPreview, setNextOrderPreview] = useState('SRN-0001');

  // Shipping tab inline edits
  const [courierDraft, setCourierDraft] = useState<Record<string, string>>({});
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [estimateDraft, setEstimateDraft] = useState<Record<string, string>>({});

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth/status');
      const data = await res.json();
      setAuthStatus(data);
    } catch {
      setAuthError('Unable to reach authentication server.');
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (setupPasscode.trim().length < 8) {
      setAuthError('Choose a passcode of at least 8 characters.');
      return;
    }
    if (setupPasscode !== setupConfirm) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: setupPasscode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Setup failed.');
        return;
      }
      setAdminToken(data.token);
      setSetupPasscode('');
      setSetupConfirm('');
      showToast('Admin passcode claimed and session unlocked.');
    } catch {
      setAuthError('Failed to complete passcode setup.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid passcode.');
        const statusRes = await fetch('/api/admin/auth/status');
        setAuthStatus(await statusRes.json());
        return;
      }
      setAdminToken(data.token);
      setPasscodeInput('');
    } catch {
      setAuthError('Unable to verify passcode.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const loadAdminData = useCallback(async () => {
    if (!adminToken || !googleUser || !googleUser.emailVerified) return;
    setLoadingData(true);
    setFirestoreCheckError(null);
    try {
      // Probe admin access cleanly via ownerPaymentMethods or orders
      const [
        ordSnap,
        paySnap,
        prodSnap,
        catSnap,
        coupSnap,
        msgSnap,
        invSnap,
        auditSnap,
        settingsSnap,
        upiSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'products'), limit(100))),
        getDocs(query(collection(db, 'categories'), orderBy('displayOrder', 'asc'), limit(50))),
        getDocs(query(collection(db, 'coupons'), limit(50))),
        getDocs(query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'inventoryLogs'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100))),
        getDoc(doc(db, 'storeSettings', 'public')),
        getDoc(doc(db, 'ownerPaymentMethods', 'upi')),
      ]);

      setIsOwnerVerifiedInFirestore(true);

      const loadedOrders: OrderRecord[] = [];
      for (const d of ordSnap.docs) {
        const itemsSnap = await getDocs(query(collection(db, 'orders', d.id, 'items'), limit(50)));
        const items = itemsSnap.docs.map((itemDoc) => ({
          id: itemDoc.id,
          ...(itemDoc.data() as Omit<OrderItem, 'id'>),
        }));
        loadedOrders.push({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>), items });
      }
      setOrders(loadedOrders);
      setPayments(paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })));
      setFirestoreHasProducts(!prodSnap.empty);
      setProducts(
        prodSnap.empty
          ? []
          : prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      );
      if (!catSnap.empty) {
        setCategories(catSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })));
      } else {
        setCategories(settingsSnap.exists() ? [] : DEFAULT_CATEGORIES);
      }
      if (!coupSnap.empty) {
        setCoupons(coupSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) })));
      } else {
        setCoupons([]);
      }
      setInquiries(msgSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactMessage, 'id'>) })));
      setInventoryLogs(invSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryLog, 'id'>) })));
      setAuditLogs(auditSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
      if (settingsSnap.exists()) {
        setStoreSettings(settingsSnap.data() as StoreSettings);
      } else {
        setStoreSettings(DEFAULT_STORE_SETTINGS);
      }
      if (upiSnap.exists()) {
        setOwnerUpi(upiSnap.data() as OwnerPaymentMethod);
      } else {
        setOwnerUpi({
          upiId: DEFAULT_PUBLIC_UPI.upiId,
          payeeName: DEFAULT_PUBLIC_UPI.payeeName,
          qrImageUrl: '',
          upiEnabled: true,
          notes: '',
        });
      }

      try {
        const seqRes = await fetch('/api/admin/order-sequence', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (seqRes.ok) {
          const seqData = (await seqRes.json()) as { nextOrderNumber?: string };
          if (seqData.nextOrderNumber) {
            setNextOrderPreview(seqData.nextOrderNumber);
          }
        }
      } catch {
        // Ignore transient sequence read failure
      }
    } catch (err) {
      setIsOwnerVerifiedInFirestore(false);
      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        errMsg.includes('offline') ||
        errMsg.includes('unavailable') ||
        errMsg.includes('Failed to fetch')
      ) {
        setFirestoreCheckError(
          'Unable to reach Cloud Firestore right now. Please check your internet connection and click Refresh.'
        );
      } else {
        setFirestoreCheckError(
          'Signed-in Google account does not have store admin permission in Firestore.'
        );
      }
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, googleUser]);

  useEffect(() => {
    if (adminToken && googleUser?.emailVerified) {
      void loadAdminData();
    }
  }, [adminToken, googleUser, loadAdminData]);

  const writeAuditLog = async (
    action: string,
    targetType: string,
    targetId: string,
    summary: string
  ) => {
    if (!googleUser) return;
    const logId = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'auditLogs', logId), {
        action,
        targetType,
        targetId,
        summary,
        actorUid: googleUser.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `auditLogs/${logId}`);
    }
  };

  const handleSeedInitialCatalog = async () => {
    if (!googleUser) return;
    try {
      const batch = writeBatch(db);
      for (const cat of DEFAULT_CATEGORIES) {
        batch.set(doc(db, 'categories', cat.id), {
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          displayOrder: cat.displayOrder,
          active: cat.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const prod of DEFAULT_PRODUCTS) {
        batch.set(doc(db, 'products', prod.id), {
          name: prod.name,
          slug: prod.slug,
          categoryId: prod.categoryId,
          categoryName: prod.categoryName,
          price: prod.price,
          compareAtPrice: prod.compareAtPrice || 0,
          description: prod.description,
          highlights: prod.highlights,
          variations: prod.variations,
          images: prod.images,
          stock: prod.stock,
          sku: prod.sku,
          featured: prod.featured,
          trending: prod.trending,
          newArrival: prod.newArrival,
          bestSeller: prod.bestSeller,
          active: prod.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const coup of DEFAULT_COUPONS) {
        batch.set(doc(db, 'coupons', coup.id), {
          code: coup.code,
          type: coup.type,
          value: coup.value,
          minOrder: coup.minOrder,
          maxDiscount: coup.maxDiscount,
          usageLimit: coup.usageLimit,
          usedCount: coup.usedCount,
          active: coup.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'storeSettings', 'public'), {
        ...DEFAULT_STORE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'ownerPaymentMethods', 'upi'), {
        upiId: DEFAULT_PUBLIC_UPI.upiId,
        payeeName: DEFAULT_PUBLIC_UPI.payeeName,
        qrImageUrl: '',
        upiEnabled: true,
        notes: 'Initial store UPI configuration',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'publicPaymentOptions', 'upi'), {
        ...DEFAULT_PUBLIC_UPI,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      await writeAuditLog('catalog.seed', 'store', 'initial', 'Initialized store defaults in Firestore');
      await loadAdminData();
      await refreshCatalog();
      showToast('Store settings, categories, and UPI defaults initialized.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  };

  const commitRefDeletes = async (refs: Array<ReturnType<typeof doc>>) => {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const slice = refs.slice(i, i + CHUNK_SIZE);
      for (const ref of slice) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  };

  const deleteAllInCollection = async (collectionName: string) => {
    const snap = await getDocs(collection(db, collectionName));
    if (snap.empty) return;
    await commitRefDeletes(snap.docs.map((d) => d.ref));
  };

  const handleResetOrderSequence = async (startAt = 1) => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/order-sequence/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ startAt }),
      });
      const data = (await res.json()) as { ok?: boolean; nextOrderNumber?: string; error?: string };
      if (!res.ok) {
        showToast(data.error || 'Could not reset order number sequence.');
        return;
      }
      if (data.nextOrderNumber) {
        setNextOrderPreview(data.nextOrderNumber);
      }
      await writeAuditLog(
        'order_sequence.reset',
        'orders',
        'sequence',
        `Reset next order number to ${data.nextOrderNumber || 'SRN-0001'}`
      );
      await loadAdminData();
      showToast(`Next order number set to ${data.nextOrderNumber || 'SRN-0001'}.`);
    } catch {
      showToast('Unable to reset order number counter.');
    }
  };

  const handleSystemReset = async (
    scope:
      | 'order_counter'
      | 'orders_payments'
      | 'payment_method'
      | 'products'
      | 'catalog_inquiries'
      | 'full'
  ) => {
    if (!googleUser) return;
    try {
      if (scope === 'order_counter' || scope === 'orders_payments' || scope === 'full') {
        const res = await fetch('/api/admin/order-sequence/reset', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ startAt: 1 }),
        });
        if (res.ok) {
          const data = (await res.json()) as { nextOrderNumber?: string };
          if (data.nextOrderNumber) {
            setNextOrderPreview(data.nextOrderNumber);
          }
        }
      }

      if (scope === 'orders_payments' || scope === 'full') {
        const ordersSnap = await getDocs(collection(db, 'orders'));
        const itemRefs: Array<ReturnType<typeof doc>> = [];
        for (const orderDoc of ordersSnap.docs) {
          const itemsSnap = await getDocs(collection(db, 'orders', orderDoc.id, 'items'));
          itemsSnap.docs.forEach((itemDoc) => itemRefs.push(itemDoc.ref));
        }
        await commitRefDeletes(itemRefs);
        await commitRefDeletes(ordersSnap.docs.map((d) => d.ref));
        await deleteAllInCollection('payments');
        await deleteAllInCollection('paymentStatuses');
        await deleteAllInCollection('paymentEvents');
        await deleteAllInCollection('customers');
        await deleteAllInCollection('inventoryLogs');
        await deleteAllInCollection('auditLogs');
        clearLocalOrders();
      }

      if (scope === 'payment_method' || scope === 'full') {
        const batch = writeBatch(db);
        batch.set(doc(db, 'ownerPaymentMethods', 'upi'), {
          upiId: DEFAULT_PUBLIC_UPI.upiId,
          payeeName: DEFAULT_PUBLIC_UPI.payeeName,
          qrImageUrl: '',
          upiEnabled: true,
          notes: '',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'publicPaymentOptions', 'upi'), {
          ...DEFAULT_PUBLIC_UPI,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }

      if (scope === 'products' || scope === 'full') {
        await deleteAllInCollection('products');
      }

      if (scope === 'catalog_inquiries' || scope === 'full') {
        await deleteAllInCollection('coupons');
        await deleteAllInCollection('contactMessages');
      }

      if (scope === 'full') {
        await setDoc(doc(db, 'storeSettings', 'public'), {
          ...DEFAULT_STORE_SETTINGS,
          updatedAt: serverTimestamp(),
        });
      }

      await writeAuditLog(
        'system.reset',
        'store',
        scope,
        `Executed system reset (${scope})`
      );
      await loadAdminData();
      await refreshCatalog();

      const labels: Record<typeof scope, string> = {
        order_counter: 'Order number counter reset to SRN-0001.',
        orders_payments: 'All orders, order numbers, payments, and logs cleared.',
        payment_method: 'My Payment Method (UPI) reset to defaults.',
        products: 'All storefront products removed.',
        catalog_inquiries: 'All coupons and contact inquiries cleared.',
        full: 'Full store system reset completed.',
      };
      showToast(labels[scope]);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `systemReset/${scope}`);
    }
  };

  const handleConfirmOrRejectPayment = async (
    order: OrderRecord,
    decision: 'confirm' | 'reject'
  ) => {
    if (!googleUser) return;
    const relatedPayment = payments.find((p) => p.orderId === order.id);

    const nextOrderStatus: OrderStatus =
      decision === 'confirm' ? 'Processing' : 'Cancelled';
    const nextPaymentStatus = decision === 'confirm' ? 'paid' : 'failed';
    const nextVerificationStatus = decision === 'confirm' ? 'verified' : 'rejected';

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        orderStatus: nextOrderStatus,
        paymentStatus: nextPaymentStatus,
        verificationStatus: nextVerificationStatus,
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'paymentStatuses', order.id), {
        orderNumber: order.orderNumber,
        orderStatus: nextOrderStatus,
        paymentStatus: nextPaymentStatus,
        verificationStatus: nextVerificationStatus,
        courierName: order.courierName || '',
        trackingNumber: order.trackingNumber || '',
        deliveryEstimate: order.deliveryEstimate || storeSettings.deliveryEstimate,
        updatedAt: serverTimestamp(),
      });

      if (relatedPayment) {
        batch.update(doc(db, 'payments', relatedPayment.id), {
          status: nextPaymentStatus,
          verificationStatus: nextVerificationStatus,
          verifiedBy: googleUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      const eventId = `pe_${Date.now()}`;
      batch.set(doc(db, 'paymentEvents', eventId), {
        orderId: order.id,
        paymentId: relatedPayment?.id || `pay_${order.id}`,
        eventType: decision === 'confirm' ? 'admin_confirmed_upi' : 'admin_rejected_upi',
        note: `Order ${order.orderNumber} ${decision === 'confirm' ? 'confirmed' : 'rejected'} by admin`,
        actorUid: googleUser.uid,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      await writeAuditLog(
        `payment.${decision}`,
        'order',
        order.id,
        `${decision === 'confirm' ? 'Confirmed' : 'Rejected'} UPI payment for ${order.orderNumber}`
      );
      await loadAdminData();
      showToast(
        decision === 'confirm'
          ? `Payment confirmed for ${order.orderNumber}.`
          : `Payment rejected for ${order.orderNumber}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleUpdateOrderStatus = async (order: OrderRecord, status: OrderStatus) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        orderStatus: status,
        ...(status === 'Refunded' ? { paymentStatus: 'refunded' } : {}),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'paymentStatuses', order.id), {
        orderNumber: order.orderNumber,
        orderStatus: status,
        paymentStatus: status === 'Refunded' ? 'refunded' : order.paymentStatus,
        verificationStatus: order.verificationStatus,
        courierName: order.courierName || '',
        trackingNumber: order.trackingNumber || '',
        deliveryEstimate: order.deliveryEstimate || storeSettings.deliveryEstimate,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await writeAuditLog('order.status', 'order', order.id, `${order.orderNumber} -> ${status}`);
      await loadAdminData();
      showToast(`Order ${order.orderNumber} updated to ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleSaveShipping = async (order: OrderRecord) => {
    const courierName = (courierDraft[order.id] ?? order.courierName ?? '').trim();
    const trackingNumber = (trackingDraft[order.id] ?? order.trackingNumber ?? '').trim();
    const deliveryEstimate = (
      estimateDraft[order.id] ??
      order.deliveryEstimate ??
      storeSettings.deliveryEstimate
    ).trim();

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        courierName,
        trackingNumber,
        deliveryEstimate,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'paymentStatuses', order.id), {
        orderNumber: order.orderNumber,
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        verificationStatus: order.verificationStatus,
        courierName,
        trackingNumber,
        deliveryEstimate,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await writeAuditLog(
        'shipping.update',
        'order',
        order.id,
        `Updated shipping for ${order.orderNumber}: ${courierName} (${trackingNumber})`
      );
      await loadAdminData();
      showToast('Shipping tracking updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleUpdateInquiryStatus = async (
    msg: ContactMessage,
    status: ContactMessage['status']
  ) => {
    try {
      await updateDoc(doc(db, 'contactMessages', msg.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      await loadAdminData();
      showToast('Inquiry status updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `contactMessages/${msg.id}`);
    }
  };

  // KPIs
  const kpis = useMemo(() => {
    const verifiedRevenue = orders
      .filter((o) => o.paymentStatus === 'paid' && o.verificationStatus === 'verified')
      .reduce((sum, o) => sum + o.totalAmount, 0);
    const successfulPayments = orders.filter((o) => o.paymentStatus === 'paid').length;
    const pendingPayments = orders.filter((o) => o.paymentStatus === 'pending').length;
    const failedPayments = orders.filter((o) => o.paymentStatus === 'failed').length;
    const awaitingProcessing = orders.filter((o) => o.orderStatus === 'Payment Pending').length;
    const awaitingShipping = orders.filter((o) => o.orderStatus === 'Processing').length;
    const delivered = orders.filter((o) => o.orderStatus === 'Delivered').length;
    const cancelled = orders.filter((o) => o.orderStatus === 'Cancelled').length;

    const uniqueCustomers = new Set(orders.map((o) => o.customerMobile || o.customerRef)).size;

    return {
      verifiedRevenue,
      totalOrders: orders.length,
      totalCustomers: uniqueCustomers,
      totalProducts: products.length,
      successfulPayments,
      pendingPayments,
      failedPayments,
      awaitingProcessing,
      awaitingShipping,
      delivered,
      cancelled,
    };
  }, [orders, products.length]);

  const customersList = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; mobile: string; email: string; orders: number; spent: number }
    >();
    for (const o of orders) {
      const key = o.customerMobile || o.customerRef;
      const existing = map.get(key) || {
        key,
        name: o.customerName,
        mobile: o.customerMobile,
        email: o.customerEmail || '',
        orders: 0,
        spent: 0,
      };
      existing.orders += 1;
      existing.spent += o.totalAmount;
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [orders]);

  // ---------------------------------------------------------------------------
  // Gate 1: Server-Side Admin Passcode Login / First-Run Setup
  // ---------------------------------------------------------------------------
  if (!adminToken) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center justify-between mb-6">
            <span className="font-display text-lg font-semibold text-slate-900">
              Admin Portal
            </span>
            <Link to="/" className="text-xs text-[#14365D] hover:underline">
              Back to Store
            </Link>
          </div>

          {!authStatus ? (
            <p className="text-sm text-slate-500">Checking security status...</p>
          ) : authStatus.requiresSetup ? (
            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <div className="p-3.5 bg-[#F7F8FA] border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
                <strong>First-Run Admin Setup:</strong> No server passcode environment variable is set yet. Claim your store admin passcode below (stored hashed with scrypt on the server).
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Create Admin Passcode (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={setupPasscode}
                  onChange={(e) => setSetupPasscode(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Confirm Passcode
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>
              {authError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full px-5 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg"
              >
                {authSubmitting ? 'Saving...' : 'Claim Admin Passcode'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-slate-600 mb-1">
                <Lock className="w-4 h-4 text-[#14365D]" />
                <span>Protected by server-side scrypt verification &amp; 5-attempt lockout</span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Admin Passcode
                </label>
                <input
                  type="password"
                  required
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter admin passcode"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>

              {authError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full px-5 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg"
              >
                {authSubmitting ? 'Verifying...' : 'Unlock Admin Portal'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Gate 2: Owner Google Sign-In for Firestore Admin Writes
  // ---------------------------------------------------------------------------
  if (!googleUser || !isOwnerVerifiedInFirestore) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Owner Database Verification
            </h1>
            <button
              type="button"
              onClick={() => setAdminToken(null)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Lock Portal
            </button>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            Your server passcode session is active. Sign in with the store owner&apos;s Google account to authorize Firestore administrative reads and writes.
          </p>

          {firestoreCheckError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {firestoreCheckError}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={googleAuthBusy}
              onClick={async () => {
                setFirestoreCheckError(null);
                setGoogleAuthBusy(true);
                try {
                  const res = await signInWithGoogleSafely();
                  if (res.cancelled) {
                    showToast('Google sign-in popup was closed before completing.');
                  } else if (!res.ok && res.errorMessage) {
                    setFirestoreCheckError(res.errorMessage);
                  }
                } finally {
                  setGoogleAuthBusy(false);
                }
              }}
              className="w-full px-5 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:opacity-60 rounded-lg transition-colors"
            >
              {googleAuthBusy
                ? 'Opening Google Sign-In...'
                : googleUser
                  ? 'Switch Owner Google Account'
                  : 'Sign In with Owner Google Account'}
            </button>

            {googleUser && (
              <button
                type="button"
                onClick={() => void loadAdminData()}
                className="w-full px-5 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg"
              >
                Retry Verification
              </button>
            )}

            <Link
              to="/"
              className="text-center text-xs text-slate-500 hover:text-[#14365D] pt-2"
            >
              Return to Public Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Authenticated Admin Workspace
  // ---------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900">
      {/* Top Admin Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#14365D]" />
            <span className="font-display text-lg font-semibold text-slate-900 whitespace-nowrap">
              Shop with Rajatraj Naik · Admin
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
            <Link
              to="/"
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg whitespace-nowrap"
            >
              View Storefront
            </Link>
            <button
              type="button"
              onClick={() => {
                setAdminToken(null);
                void signOut(auth);
              }}
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* 14-Tab Navigation Strip */}
        <div className="border-t border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto py-2">
            {ADMIN_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.key
                    ? 'bg-[#14365D] text-white'
                    : 'text-slate-600 hover:bg-[#F7F8FA] hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* 1. Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div className="space-y-8">
            {!firestoreHasProducts && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Storefront Catalog Ready
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    No products are currently listed. Add products anytime in the Products tab, or initialize default categories, coupons, and UPI defaults here.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleSeedInitialCatalog()}
                    className="px-4 py-2.5 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg"
                  >
                    Initialize Store Defaults
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('system-reset')}
                    className="px-4 py-2.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                  >
                    System Reset
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
              {[
                { label: 'Verified Revenue', value: formatINR(kpis.verifiedRevenue) },
                { label: 'Total Orders', value: kpis.totalOrders },
                { label: 'Next Order No.', value: nextOrderPreview },
                { label: 'Total Customers', value: kpis.totalCustomers },
                { label: 'Total Products', value: kpis.totalProducts },
                { label: 'Successful Payments', value: kpis.successfulPayments },
                { label: 'Pending Payments', value: kpis.pendingPayments },
                { label: 'Failed Payments', value: kpis.failedPayments },
                { label: 'Awaiting Processing', value: kpis.awaitingProcessing },
                { label: 'Awaiting Shipping', value: kpis.awaitingShipping },
                { label: 'Delivered Orders', value: kpis.delivered },
                { label: 'Cancelled Orders', value: kpis.cancelled },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white border border-slate-200 rounded-xl p-5"
                >
                  <span className="text-xs text-slate-500 block mb-1">{stat.label}</span>
                  <span className="text-2xl font-semibold text-slate-900">{stat.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Catalog, UPI, Inventory, Coupons, Settings, System Reset Tabs */}
        {[
          'payment-method',
          'products',
          'categories',
          'inventory',
          'coupons',
          'settings',
          'system-reset',
        ].includes(activeTab) && (
          <AdminCatalogTabs
            activeTab={activeTab}
            adminToken={adminToken}
            adminUid={googleUser.uid}
            authEnvConfigured={Boolean(authStatus?.configured)}
            adminPasscodeClaimed={Boolean(authStatus?.claimed)}
            nextOrderPreview={nextOrderPreview}
            products={products}
            categories={categories}
            coupons={coupons}
            inventoryLogs={inventoryLogs}
            storeSettings={storeSettings}
            ownerUpi={ownerUpi}
            onTokenRotated={setAdminToken}
            onRefreshAuthStatus={refreshAuthStatus}
            onResetOrderSequence={handleResetOrderSequence}
            onOpenSystemResetTab={() => setActiveTab('system-reset')}
            onSystemReset={handleSystemReset}
            onReloadAdminData={loadAdminData}
            onRefreshStoreCatalog={refreshCatalog}
            writeAuditLog={writeAuditLog}
            showToast={showToast}
          />
        )}

        {/* 3. Orders Tab */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                Total Orders: <strong className="text-slate-900 tabular-nums">{orders.length}</strong> · Next Order Number:{' '}
                <strong className="font-mono text-[#14365D]">{nextOrderPreview}</strong>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('system-reset')}
                className="px-3.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
              >
                Reset Orders &amp; Order Numbers
              </button>
            </div>
            {orders.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                No customer orders placed yet.
              </div>
            ) : (
              orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">
                          {order.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Ref: {order.paymentReference}</span>
                        <span aria-hidden="true">·</span>
                        <span>{order.userId ? 'Linked User' : 'Guest / Email Checkout'}</span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 mt-1">
                        {order.customerName} · +91 {order.customerMobile}
                      </p>
                      <p className="text-xs text-slate-600">
                        {order.shippingAddress.houseFlat}, {order.shippingAddress.areaStreet},{' '}
                        {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
                        {order.shippingAddress.pincode}
                      </p>
                    </div>

                    <div className="md:text-right tabular-nums">
                      <p className="text-lg font-semibold text-[#14365D]">
                        {formatINR(order.totalAmount)}
                      </p>
                      <p className="text-xs text-slate-500 capitalize">
                        Payment: {order.paymentStatus} ({order.verificationStatus})
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {order.verificationStatus !== 'verified' && (
                        <button
                          type="button"
                          onClick={() => void handleConfirmOrRejectPayment(order, 'confirm')}
                          className="px-3.5 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg"
                        >
                          Confirm UPI Payment
                        </button>
                      )}
                      {order.verificationStatus === 'unverified' && (
                        <button
                          type="button"
                          onClick={() => void handleConfirmOrRejectPayment(order, 'reject')}
                          className="px-3.5 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                        >
                          Reject Payment
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-xs text-slate-500">Order Status:</label>
                      <select
                        value={order.orderStatus}
                        onChange={(e) =>
                          void handleUpdateOrderStatus(order, e.target.value as OrderStatus)
                        }
                        className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs bg-white"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* 4. Payments Tab */}
        {activeTab === 'payments' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F8FA] border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order #</th>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => {
                  const ord = orders.find((o) => o.id === p.orderId);
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono text-xs">{p.orderNumber}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {p.paymentReference}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {formatINR(p.amount)}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize">
                        {p.status} · {p.verificationStatus}
                      </td>
                      <td className="px-4 py-3">
                        {ord && p.verificationStatus === 'unverified' ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleConfirmOrRejectPayment(ord, 'confirm')}
                              className="px-3 py-1 text-xs font-medium text-white bg-[#14365D] rounded"
                            >
                              Verify Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleConfirmOrRejectPayment(ord, 'reject')}
                              className="px-3 py-1 text-xs font-medium text-red-700 border border-red-200 rounded"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Reviewed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 8. Customers Tab */}
        {activeTab === 'customers' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F8FA] border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Customer Name</th>
                  <th className="px-4 py-3 font-semibold">Mobile</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Orders</th>
                  <th className="px-4 py-3 font-semibold">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {customersList.map((c) => (
                  <tr key={c.key}>
                    <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                    <td className="px-4 py-3 text-xs">+91 {c.mobile}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{c.email || '—'}</td>
                    <td className="px-4 py-3 text-xs">{c.orders}</td>
                    <td className="px-4 py-3 font-semibold">{formatINR(c.spent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 10. Shipping Tab */}
        {activeTab === 'shipping' && (
          <div className="space-y-4">
            {orders.map((order) => (
              <div
                key={order.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div>
                  <p className="font-mono text-sm font-semibold text-slate-900">
                    {order.orderNumber}
                  </p>
                  <p className="text-xs text-slate-600">
                    {order.customerName} · {order.shippingAddress.city},{' '}
                    {order.shippingAddress.state} ({order.shippingAddress.pincode})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={courierDraft[order.id] ?? order.courierName ?? ''}
                    onChange={(e) =>
                      setCourierDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder="Courier (e.g. Blue Dart)"
                    className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={trackingDraft[order.id] ?? order.trackingNumber ?? ''}
                    onChange={(e) =>
                      setTrackingDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder="Tracking Number"
                    className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={
                      estimateDraft[order.id] ??
                      order.deliveryEstimate ??
                      storeSettings.deliveryEstimate
                    }
                    onChange={(e) =>
                      setEstimateDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder="Delivery Estimate"
                    className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveShipping(order)}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#14365D] rounded-lg"
                  >
                    Save
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 11. Invoices Tab */}
        {activeTab === 'invoices' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F8FA] border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice / Order #</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3 font-mono text-xs">{order.orderNumber}</td>
                    <td className="px-4 py-3 text-xs">{order.customerName}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatINR(order.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-xs">{order.orderStatus}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void downloadOrderInvoicePdf(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#14365D] border border-slate-200 hover:bg-[#F7F8FA] rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 12. Inquiries Tab */}
        {activeTab === 'inquiries' && (
          <div className="space-y-4">
            {inquiries.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                No contact inquiries received yet.
              </div>
            ) : (
              inquiries.map((msg) => (
                <div
                  key={msg.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{msg.subject}</h3>
                      <p className="text-xs text-slate-500">
                        From {msg.name} ({msg.email}) {msg.mobile ? `· ${msg.mobile}` : ''}
                      </p>
                    </div>
                    <select
                      value={msg.status}
                      onChange={(e) =>
                        void handleUpdateInquiryStatus(
                          msg,
                          e.target.value as ContactMessage['status']
                        )
                      }
                      className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs bg-white self-start"
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{msg.message}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* 14. Security Logs Tab */}
        {activeTab === 'security-logs' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-xl font-semibold text-slate-900 mb-4">
              Security &amp; Administrative Audit Logs
            </h2>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No audit events recorded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {auditLogs.map((log) => (
                  <li key={log.id} className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <div>
                      <span className="font-mono font-semibold text-[#14365D] mr-2">
                        {log.action}
                      </span>
                      <span className="text-slate-700">{log.summary}</span>
                    </div>
                    <span className="font-mono text-slate-400">{log.targetType}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
