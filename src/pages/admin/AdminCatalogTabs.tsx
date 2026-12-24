import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { SmartImage } from '../../components/SmartImage';
import { DEFAULT_STORE_SETTINGS } from '../../lib/catalogDefaults';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatINR, isValidUpiId, slugify } from '../../lib/format';
import { prepareUploadImage } from '../../lib/imageUtils';

const CLOTHING_SIZE_PRESETS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'];
const MAX_PRODUCT_PHOTOS = 5;
import type {
  Category,
  Coupon,
  InventoryLog,
  OwnerPaymentMethod,
  Product,
  StoreSettings,
} from '../../types';

interface AdminCatalogTabsProps {
  activeTab: string;
  adminToken: string;
  adminUid: string;
  authEnvConfigured: boolean;
  adminPasscodeClaimed: boolean;
  nextOrderPreview: string;
  products: Product[];
  categories: Category[];
  coupons: Coupon[];
  inventoryLogs: InventoryLog[];
  storeSettings: StoreSettings;
  ownerUpi: OwnerPaymentMethod;
  onTokenRotated: (token: string) => void;
  onRefreshAuthStatus: () => Promise<void>;
  onResetOrderSequence: (startAt?: number) => Promise<void>;
  onOpenSystemResetTab?: () => void;
  onSystemReset: (
    scope:
      | 'order_counter'
      | 'orders_payments'
      | 'payment_method'
      | 'products'
      | 'catalog_inquiries'
      | 'full'
  ) => Promise<void>;
  onReloadAdminData: () => Promise<void>;
  onRefreshStoreCatalog: () => Promise<void>;
  writeAuditLog: (action: string, targetType: string, targetId: string, summary: string) => Promise<void>;
  showToast: (msg: string) => void;
}

export function AdminCatalogTabs({
  activeTab,
  adminToken,
  adminUid,
  authEnvConfigured,
  adminPasscodeClaimed,
  nextOrderPreview,
  products,
  categories,
  coupons,
  inventoryLogs,
  storeSettings,
  ownerUpi,
  onTokenRotated,
  onRefreshAuthStatus,
  onResetOrderSequence,
  onOpenSystemResetTab,
  onSystemReset,
  onReloadAdminData,
  onRefreshStoreCatalog,
  writeAuditLog,
  showToast,
}: AdminCatalogTabsProps) {
  // ---------------- Products State ----------------
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCatId, setProdCatId] = useState(categories[0]?.id || 'cat_home_decor');
  const [prodPrice, setProdPrice] = useState('1999');
  const [prodComparePrice, setProdComparePrice] = useState('');
  const [prodStock, setProdStock] = useState('15');
  const [prodSku, setProdSku] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodHighlights, setProdHighlights] = useState('');
  const [prodVariations, setProdVariations] = useState('Standard');
  const [prodSizes, setProdSizes] = useState<string[]>([]);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [prodImages, setProdImages] = useState<string[]>([]);
  const [prodFeatured, setProdFeatured] = useState(true);
  const [prodTrending, setProdTrending] = useState(false);
  const [prodNewArrival, setProdNewArrival] = useState(true);
  const [prodBestSeller, setProdBestSeller] = useState(false);
  const [prodActive, setProdActive] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [uploadErrorText, setUploadErrorText] = useState<string | null>(null);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [confirmSaveProduct, setConfirmSaveProduct] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // ---------------- Categories State ----------------
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('1');
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);
  const [confirmCreateCategory, setConfirmCreateCategory] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);

  // ---------------- Coupons State ----------------
  const [coupCode, setCoupCode] = useState('');
  const [coupType, setCoupType] = useState<'percentage' | 'fixed'>('percentage');
  const [coupValue, setCoupValue] = useState('10');
  const [coupMinOrder, setCoupMinOrder] = useState('1000');
  const [coupMaxDiscount, setCoupMaxDiscount] = useState('500');
  const [coupLimit, setCoupLimit] = useState('100');

  // ---------------- UPI Payment Method State ----------------
  const [upiId, setUpiId] = useState(ownerUpi.upiId);
  const [payeeName, setPayeeName] = useState(ownerUpi.payeeName);
  const [qrImageUrl, setQrImageUrl] = useState(ownerUpi.qrImageUrl || '');
  const [upiEnabled, setUpiEnabled] = useState(ownerUpi.upiEnabled);
  const [upiNotes, setUpiNotes] = useState(ownerUpi.notes || '');
  const [previewQr, setPreviewQr] = useState('');
  const [confirmUpiSave, setConfirmUpiSave] = useState(false);
  const [upiSaveBusy, setUpiSaveBusy] = useState(false);

  // ---------------- Store Settings State ----------------
  const [sName, setSName] = useState(storeSettings.storeName);
  const [sTagline, setSTagline] = useState(storeSettings.tagline);
  const [sEmail, setSEmail] = useState(storeSettings.supportEmail);
  const [sPhone, setSPhone] = useState(storeSettings.supportPhone);
  const [sDeliveryEst, setSDeliveryEst] = useState(storeSettings.deliveryEstimate);
  const [sReturnPolicy, setSReturnPolicy] = useState(storeSettings.returnPolicy);

  // ---------------- Inventory Adjustment State ----------------
  const [adjDeltaMap, setAdjDeltaMap] = useState<Record<string, string>>({});
  const [adjReasonMap, setAdjReasonMap] = useState<Record<string, string>>({});

  // ---------------- Admin Passcode & System Reset State ----------------
  const [currPasscode, setCurrPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmNewPasscode, setConfirmNewPasscode] = useState('');
  const [showPasscodes, setShowPasscodes] = useState(false);
  const [passcodeErr, setPasscodeErr] = useState<string | null>(null);
  const [passcodeMsg, setPasscodeMsg] = useState<string | null>(null);
  const [changingPasscode, setChangingPasscode] = useState(false);

  const [registeredCustomers, setRegisteredCustomers] = useState<
    Array<{
      id: string;
      customerRef: string;
      fullName: string;
      email: string;
      mobile: string;
      createdAt: string;
    }>
  >([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetUserPwd, setResetUserPwd] = useState('');
  const [showCustPwd, setShowCustPwd] = useState(false);
  const [custPwdBusy, setCustPwdBusy] = useState(false);

  const [resetBusyScope, setResetBusyScope] = useState<
    | 'order_counter'
    | 'orders_payments'
    | 'payment_method'
    | 'products'
    | 'catalog_inquiries'
    | 'full'
    | null
  >(null);
  const [orderSeqStartInput, setOrderSeqStartInput] = useState('1');
  const [confirmUpiReset, setConfirmUpiReset] = useState(false);
  const [upiResetBusy, setUpiResetBusy] = useState(false);

  useEffect(() => {
    if (activeTab !== 'settings' || !adminToken) return;
    setLoadingCustomers(true);
    fetch('/api/admin/customers/accounts', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((res) => (res.ok ? res.json() : { accounts: [] }))
      .then((data: { accounts?: typeof registeredCustomers }) => {
        setRegisteredCustomers(Array.isArray(data.accounts) ? data.accounts : []);
      })
      .catch(() => {
        setRegisteredCustomers([]);
      })
      .finally(() => {
        setLoadingCustomers(false);
      });
  }, [activeTab, adminToken]);

  useEffect(() => {
    setUpiId(ownerUpi.upiId);
    setPayeeName(ownerUpi.payeeName);
    setQrImageUrl(ownerUpi.qrImageUrl || '');
    setUpiEnabled(ownerUpi.upiEnabled);
    setUpiNotes(ownerUpi.notes || '');
  }, [ownerUpi]);

  useEffect(() => {
    setSName(storeSettings.storeName);
    setSTagline(storeSettings.tagline);
    setSEmail(storeSettings.supportEmail);
    setSPhone(storeSettings.supportPhone);
    setSDeliveryEst(storeSettings.deliveryEstimate);
    setSReturnPolicy(storeSettings.returnPolicy);
  }, [storeSettings]);

  const uploadAdminImage = async (file: File, maxDimension = 1200): Promise<string> => {
    const prepared = await prepareUploadImage(file, maxDimension);
    const formData = new FormData();
    formData.append('image', prepared.blob, prepared.fileName);
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Image upload failed.');
    let finalUrl = data.url as string;

    if (prepared.dataUrl) {
      const mediaId = `med_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      try {
        await setDoc(doc(db, 'media', mediaId), {
          dataUrl: prepared.dataUrl,
          mimeType: prepared.mimeType,
          createdAt: serverTimestamp(),
        });
        finalUrl = `${finalUrl}?m=${mediaId}`;
      } catch {
        // Keep primary /uploads URL even if Firestore media backup could not be written
      }
    }

    return finalUrl;
  };

  const handleProductFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    setUploadErrorText(null);
    const remaining = MAX_PRODUCT_PHOTOS - prodImages.length;
    if (remaining <= 0) {
      showToast(`Maximum ${MAX_PRODUCT_PHOTOS} photos allowed per product.`);
      return;
    }

    const filesToUpload = selectedFiles.slice(0, remaining);
    if (selectedFiles.length > remaining) {
      showToast(`Only ${remaining} more photo${remaining === 1 ? '' : 's'} can be added (max ${MAX_PRODUCT_PHOTOS}).`);
    }

    setUploadingImage(true);
    let uploadedCount = 0;
    try {
      for (let i = 0; i < filesToUpload.length; i += 1) {
        setUploadProgressText(`Optimizing & uploading ${i + 1}/${filesToUpload.length}...`);
        const url = await uploadAdminImage(filesToUpload[i], 1200);
        setProdImages((prev) => (prev.length >= MAX_PRODUCT_PHOTOS ? prev : [...prev, url]));
        uploadedCount += 1;
      }
      if (uploadedCount > 0) {
        showToast(
          uploadedCount === 1
            ? 'Product photo uploaded.'
            : `${uploadedCount} product photos uploaded.`
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed.';
      setUploadErrorText(message);
      showToast(message);
    } finally {
      setUploadingImage(false);
      setUploadProgressText('');
    }
  };

  const moveProductImage = (fromIndex: number, toIndex: number) => {
    setProdImages((prev) => {
      if (toIndex < 0 || toIndex >= prev.length || fromIndex === toIndex) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const toggleProdSize = (size: string) => {
    setProdSizes((prev) =>
      prev.includes(size)
        ? prev.filter((s) => s !== size)
        : prev.length >= 16
          ? prev
          : [...prev, size]
    );
  };

  const addCustomProdSize = () => {
    const cleaned = customSizeInput.trim();
    if (!cleaned) return;
    if (prodSizes.includes(cleaned)) {
      setCustomSizeInput('');
      return;
    }
    if (prodSizes.length >= 16) {
      showToast('Maximum 16 sizes allowed per product.');
      return;
    }
    setProdSizes((prev) => [...prev, cleaned]);
    setCustomSizeInput('');
  };

  const handleQrFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const url = await uploadAdminImage(file, 800);
      setQrImageUrl(url);
      showToast('UPI QR image uploaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const executeSaveProduct = async () => {
    if (!prodName.trim() || !prodDesc.trim()) {
      showToast('Please enter product name and description.');
      setConfirmSaveProduct(false);
      return;
    }
    const id = editingProductId || `prod_${Date.now()}`;
    const cat = categories.find((c) => c.id === prodCatId) || categories[0];
    const highlights = prodHighlights
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    const variations = prodVariations
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    const rawProdSlug = slugify(prodName);
    const payload = {
      name: prodName.trim(),
      slug: rawProdSlug.length >= 1 ? rawProdSlug : id.replace(/_/g, '-'),
      categoryId: cat?.id || 'cat_home_decor',
      categoryName: cat?.name || 'Home & Rituals',
      price: Number(prodPrice) || 0,
      ...(Number(prodComparePrice) > 0 ? { compareAtPrice: Number(prodComparePrice) } : {}),
      description: prodDesc.trim(),
      highlights,
      variations: variations.length > 0 ? variations : ['Standard'],
      sizes: prodSizes.slice(0, 16),
      images: prodImages.slice(0, MAX_PRODUCT_PHOTOS),
      stock: Math.max(0, Math.floor(Number(prodStock) || 0)),
      sku: prodSku.trim() || `SRN-${Date.now().toString().slice(-4)}`,
      featured: prodFeatured,
      trending: prodTrending,
      newArrival: prodNewArrival,
      bestSeller: prodBestSeller,
      active: prodActive,
      createdAt: editingProductId
        ? products.find((p) => p.id === editingProductId)?.createdAt || serverTimestamp()
        : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    setSavingProduct(true);
    try {
      await setDoc(doc(db, 'products', id), payload);
      await writeAuditLog(
        editingProductId ? 'product.update' : 'product.create',
        'product',
        id,
        `${editingProductId ? 'Updated' : 'Created'} product "${payload.name}"`
      );
      setEditingProductId(null);
      setConfirmSaveProduct(false);
      setProdName('');
      setProdDesc('');
      setProdHighlights('');
      setProdSizes([]);
      setCustomSizeInput('');
      setProdImages([]);
      setProdSku('');
      await onReloadAdminData();
      await onRefreshStoreCatalog();
      showToast('Product saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save product.');
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodDesc.trim()) {
      showToast('Please enter product name and description.');
      return;
    }
    if (!confirmSaveProduct) {
      setConfirmSaveProduct(true);
      return;
    }
    await executeSaveProduct();
  };

  const handleEditProduct = (p: Product) => {
    setConfirmSaveProduct(false);
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdCatId(p.categoryId);
    setProdPrice(String(p.price));
    setProdComparePrice(p.compareAtPrice ? String(p.compareAtPrice) : '');
    setProdStock(String(p.stock));
    setProdSku(p.sku);
    setProdDesc(p.description);
    setProdHighlights((p.highlights || []).join('\n'));
    setProdVariations((p.variations || []).join(', '));
    setProdSizes(p.sizes || []);
    setCustomSizeInput('');
    setProdImages((p.images || []).slice(0, MAX_PRODUCT_PHOTOS));
    setProdFeatured(p.featured);
    setProdTrending(p.trending);
    setProdNewArrival(p.newArrival);
    setProdBestSeller(p.bestSeller);
    setProdActive(p.active);
  };

  const handleDeleteProduct = async (productId: string, name: string) => {
    setDeletingProductId(productId);
    try {
      await deleteDoc(doc(db, 'products', productId));
      await writeAuditLog('product.delete', 'product', productId, `Deleted product "${name}"`);
      setConfirmDeleteProductId(null);
      await onReloadAdminData();
      await onRefreshStoreCatalog();
      showToast('Product deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    } finally {
      setDeletingProductId(null);
    }
  };

  // ---------------- My Payment Method (UPI Only) ----------------
  if (activeTab === 'payment-method') {
    const generateQrPreview = async () => {
      if (!isValidUpiId(upiId)) {
        showToast('Enter a valid UPI ID (e.g. name@bank) first.');
        return;
      }
      const res = await fetch('/api/upi/qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upiId: upiId.trim(),
          payeeName: payeeName.trim() || 'Shop with Rajatraj Naik',
          amount: 100,
          orderNumber: 'PREVIEW',
          paymentReference: 'UPI-PREVIEW',
        }),
      });
      const data = await res.json();
      if (data.qrDataUrl) setPreviewQr(data.qrDataUrl);
    };

    const executeSaveUpi = async () => {
      if (!isValidUpiId(upiId)) {
        showToast('Please enter a valid UPI ID (e.g. merchant@upi).');
        setConfirmUpiSave(false);
        return;
      }
      setUpiSaveBusy(true);
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'ownerPaymentMethods', 'upi'), {
          upiId: upiId.trim(),
          payeeName: payeeName.trim(),
          qrImageUrl: qrImageUrl.trim(),
          upiEnabled,
          notes: upiNotes.trim(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'publicPaymentOptions', 'upi'), {
          upiId: upiId.trim(),
          payeeName: payeeName.trim(),
          qrImageUrl: qrImageUrl.trim(),
          upiEnabled,
          gatewayEnabled: false,
          gatewayProvider: '',
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        await writeAuditLog('upi.update', 'ownerPaymentMethods', 'upi', `Updated merchant UPI ID to ${upiId.trim()}`);
        await onReloadAdminData();
        await onRefreshStoreCatalog();
        setConfirmUpiSave(false);
        showToast('UPI payment settings saved.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'ownerPaymentMethods/upi');
      } finally {
        setUpiSaveBusy(false);
      }
    };

    const handleSaveUpi = async (e: FormEvent) => {
      e.preventDefault();
      if (!isValidUpiId(upiId)) {
        showToast('Please enter a valid UPI ID (e.g. merchant@upi).');
        return;
      }
      if (!confirmUpiSave) {
        setConfirmUpiReset(false);
        setConfirmUpiSave(true);
        return;
      }
      await executeSaveUpi();
    };

    return (
      <div className="max-w-3xl space-y-6">
        <div className="border border-slate-200 rounded-xl p-6 bg-white">
          <h2 className="font-display text-xl font-semibold text-slate-900 mb-1">
            My Payment Method (Prepaid UPI Only)
          </h2>
          <p className="text-xs text-slate-600 mb-6">
            Configure your merchant UPI ID and optional uploaded QR image. If no QR image is uploaded, checkout automatically generates a dynamic UPI QR code with the exact order amount. Bank account numbers and IFSC details are strictly disabled.
          </p>

          <form onSubmit={handleSaveUpi} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Merchant UPI ID *
                </label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okaxis"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[#14365D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Payee Display Name *
                </label>
                <input
                  type="text"
                  required
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Custom Uploaded QR Image (Optional)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImage ? 'Uploading...' : 'Upload QR Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleQrFileUpload(e)}
                    className="hidden"
                  />
                </label>
                {qrImageUrl && (
                  <button
                    type="button"
                    onClick={() => setQrImageUrl('')}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Clear Custom QR (Use Dynamic Auto-QR)
                  </button>
                )}
              </div>
              {(qrImageUrl || previewQr) && (
                <div className="mt-3 w-40 h-40 border border-slate-200 rounded-lg p-2 bg-[#F7F8FA]">
                  <SmartImage
                    src={qrImageUrl || previewQr}
                    alt="Merchant UPI QR preview"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Internal Admin Notes (Private)
              </label>
              <input
                type="text"
                value={upiNotes}
                onChange={(e) => setUpiNotes(e.target.value)}
                placeholder="Primary business UPI handle"
                className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={upiEnabled}
                onChange={(e) => setUpiEnabled(e.target.checked)}
                className="rounded border-slate-300 text-[#14365D]"
              />
              <span>Enable Prepaid UPI Checkout</span>
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={upiSaveBusy}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:opacity-60 rounded-lg transition-colors"
              >
                {upiSaveBusy
                  ? 'Saving...'
                  : confirmUpiSave
                    ? 'Confirm Save UPI Settings'
                    : 'Save UPI Settings'}
              </button>
              <button
                type="button"
                onClick={() => void generateQrPreview()}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg"
              >
                Preview Dynamic QR
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmUpiSave(false);
                  setConfirmUpiReset((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Payment Method</span>
              </button>
            </div>

            {confirmUpiSave && (
              <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#14365D]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-800">
                  Save merchant UPI ID <strong className="font-mono">{upiId.trim()}</strong> ({payeeName.trim()})? Click Confirm Save to apply changes.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={upiSaveBusy}
                    onClick={() => void executeSaveUpi()}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-md disabled:opacity-60"
                  >
                    {upiSaveBusy ? 'Saving...' : 'Confirm Save'}
                  </button>
                  <button
                    type="button"
                    disabled={upiSaveBusy}
                    onClick={() => setConfirmUpiSave(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {confirmUpiReset && (
              <div className="p-4 rounded-lg bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-red-800">
                  Reset UPI ID, payee name, uploaded QR code, and notes back to store defaults?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={upiResetBusy}
                    onClick={async () => {
                      setUpiResetBusy(true);
                      try {
                        await onSystemReset('payment_method');
                        setConfirmUpiReset(false);
                      } finally {
                        setUpiResetBusy(false);
                      }
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md disabled:opacity-60"
                  >
                    {upiResetBusy ? 'Resetting...' : 'Confirm Reset'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUpiReset(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  // ---------------- Products Tab ----------------
  if (activeTab === 'products') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSaveProduct}
          className="lg:col-span-5 border border-slate-200 rounded-xl p-6 bg-white space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {editingProductId ? 'Edit Product' : 'Add Product'}
            </h2>
            {editingProductId && (
              <button
                type="button"
                onClick={() => {
                  setEditingProductId(null);
                  setConfirmSaveProduct(false);
                  setProdName('');
                  setProdDesc('');
                  setProdSizes([]);
                  setCustomSizeInput('');
                  setProdImages([]);
                }}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <input
            type="text"
            required
            value={prodName}
            onChange={(e) => setProdName(e.target.value)}
            placeholder="Product Name *"
            className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
          />

          <div className="grid grid-cols-2 gap-3">
            <select
              value={prodCatId}
              onChange={(e) => setProdCatId(e.target.value)}
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={prodSku}
              onChange={(e) => setProdSku(e.target.value)}
              placeholder="SKU (e.g. SRN-101)"
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <input
              type="number"
              required
              min={0}
              value={prodPrice}
              onChange={(e) => setProdPrice(e.target.value)}
              placeholder="Price (₹) *"
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
            />
            <input
              type="number"
              min={0}
              value={prodComparePrice}
              onChange={(e) => setProdComparePrice(e.target.value)}
              placeholder="MRP (₹)"
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
            />
            <input
              type="number"
              required
              min={0}
              value={prodStock}
              onChange={(e) => setProdStock(e.target.value)}
              placeholder="Stock *"
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <textarea
            rows={3}
            required
            value={prodDesc}
            onChange={(e) => setProdDesc(e.target.value)}
            placeholder="Product description *"
            className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
          />

          {/* Sizes Section for Clothes & Apparel */}
          <div className="space-y-2.5 p-3.5 bg-[#F7F8FA] border border-slate-200 rounded-lg">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-800">
                Sizes (Clothes / Apparel / Footwear)
              </label>
              <span className="text-[11px] text-slate-500">
                {prodSizes.length > 0 ? `${prodSizes.length} selected` : 'Optional'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CLOTHING_SIZE_PRESETS.map((size) => {
                const active = prodSizes.includes(size);
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => toggleProdSize(size)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                      active
                        ? 'bg-[#14365D] border-[#14365D] text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-[#14365D]'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customSizeInput}
                onChange={(e) => setCustomSizeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomProdSize();
                  }
                }}
                placeholder="Custom size (e.g. 28, 30, UK 8)"
                className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-[#14365D]"
              />
              <button
                type="button"
                onClick={addCustomProdSize}
                className="px-3 py-1.5 text-xs font-medium text-[#14365D] bg-white border border-slate-200 hover:border-[#14365D] rounded-lg"
              >
                Add
              </button>
            </div>
            {prodSizes.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {prodSizes.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-white border border-slate-200 rounded text-slate-700"
                  >
                    <span>{s}</span>
                    <button
                      type="button"
                      onClick={() => toggleProdSize(s)}
                      aria-label={`Remove size ${s}`}
                      className="text-slate-400 hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <input
            type="text"
            value={prodVariations}
            onChange={(e) => setProdVariations(e.target.value)}
            placeholder="Other Options (comma-separated, e.g. Ivory, Indigo, Standard)"
            className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
          />

          <textarea
            rows={2}
            value={prodHighlights}
            onChange={(e) => setProdHighlights(e.target.value)}
            placeholder="Highlights (one per line)"
            className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
          />

          <div className="space-y-2.5 p-3.5 bg-[#F7F8FA] border border-slate-200 rounded-lg">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-800">
                Product Photos (Up to {MAX_PRODUCT_PHOTOS})
              </label>
              <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                {prodImages.length} / {MAX_PRODUCT_PHOTOS}
              </span>
            </div>

            <label
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border rounded-lg transition-colors ${
                prodImages.length >= MAX_PRODUCT_PHOTOS || uploadingImage
                  ? 'text-slate-400 bg-slate-100 border-slate-200 cursor-not-allowed'
                  : 'text-slate-700 bg-white border-slate-200 hover:border-[#14365D] cursor-pointer'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {uploadingImage
                  ? uploadProgressText || 'Uploading...'
                  : prodImages.length >= MAX_PRODUCT_PHOTOS
                    ? `Limit Reached (${MAX_PRODUCT_PHOTOS}/${MAX_PRODUCT_PHOTOS})`
                    : prodImages.length === 0
                      ? 'Upload Photos (1–5)'
                      : `Add More Photos (${MAX_PRODUCT_PHOTOS - prodImages.length} left)`}
              </span>
              <input
                type="file"
                multiple
                disabled={prodImages.length >= MAX_PRODUCT_PHOTOS || uploadingImage}
                accept="image/*"
                onChange={(e) => void handleProductFileUpload(e)}
                className="hidden"
              />
            </label>

            {uploadErrorText && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
                {uploadErrorText}
              </p>
            )}

            {prodImages.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-1">
                {prodImages.map((img, i) => (
                  <div
                    key={`${img}-${i}`}
                    className="relative group aspect-square rounded-lg border border-slate-200 bg-white overflow-hidden"
                  >
                    <SmartImage
                      src={img}
                      alt={`Product ${i + 1}`}
                      className="w-full h-full object-cover"
                      fallback={
                        <div className="w-full h-full flex items-center justify-center bg-slate-100 text-[10px] text-slate-500 p-1 text-center">
                          Photo {i + 1}
                        </div>
                      }
                    />
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium tabular-nums">
                      {i === 0 ? 'Cover' : i + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setProdImages((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label={`Remove photo ${i + 1}`}
                      className="absolute top-1 right-1 w-5 h-5 flex items-center justify-center rounded bg-black/75 text-white text-xs hover:bg-red-600"
                    >
                      ×
                    </button>
                    {prodImages.length > 1 && (
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 px-1 py-0.5">
                        <button
                          type="button"
                          disabled={i === 0}
                          onClick={() => moveProductImage(i, i - 1)}
                          aria-label="Move photo left"
                          className="text-white disabled:opacity-30"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={i === prodImages.length - 1}
                          onClick={() => moveProductImage(i, i + 1)}
                          aria-label="Move photo right"
                          className="text-white disabled:opacity-30"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-slate-700">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={prodFeatured} onChange={(e) => setProdFeatured(e.target.checked)} />
              Featured
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={prodTrending} onChange={(e) => setProdTrending(e.target.checked)} />
              Trending
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={prodNewArrival} onChange={(e) => setProdNewArrival(e.target.checked)} />
              New Arrival
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={prodBestSeller} onChange={(e) => setProdBestSeller(e.target.checked)} />
              Best Seller
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={prodActive} onChange={(e) => setProdActive(e.target.checked)} />
              Active
            </label>
          </div>

          <button
            type="submit"
            disabled={savingProduct}
            className="w-full px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:opacity-60 rounded-lg"
          >
            {savingProduct
              ? 'Saving...'
              : confirmSaveProduct
                ? editingProductId
                  ? 'Confirm Update Product'
                  : 'Confirm Create Product'
                : editingProductId
                  ? 'Update Product'
                  : 'Create Product'}
          </button>

          {confirmSaveProduct && (
            <div className="p-3.5 rounded-lg bg-[#F7F8FA] border border-[#14365D]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-slate-800">
                {editingProductId ? 'Update' : 'Add'} product <strong>{prodName.trim()}</strong>? Click Confirm to save.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingProduct}
                  onClick={() => void executeSaveProduct()}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-md disabled:opacity-60"
                >
                  {savingProduct ? 'Saving...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={savingProduct}
                  onClick={() => setConfirmSaveProduct(false)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </form>

        <div className="lg:col-span-7 space-y-3">
          {products.length === 0 ? (
            <div className="border border-slate-200 rounded-xl p-10 bg-white text-center text-sm text-slate-500">
              No products added yet. Use the form on the left to add your first product.
            </div>
          ) : (
            products.map((p) => {
              const isConfirming = confirmDeleteProductId === p.id;
              const isDeleting = deletingProductId === p.id;
              return (
                <div
                  key={p.id}
                  className="border border-slate-200 rounded-xl p-4 bg-white flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <SmartImage
                      src={p.images[0] || ''}
                      alt={p.name}
                      className="w-16 h-12 rounded-lg object-cover bg-[#F7F8FA] shrink-0"
                      fallback={<div className="w-16 h-12 rounded-lg bg-[#F7F8FA] shrink-0" />}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{p.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {p.categoryName} · {formatINR(p.price)} · Stock {p.stock} · {p.active ? 'Active' : 'Hidden'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditProduct(p)}
                      className="px-3 py-1.5 text-xs font-medium text-[#14365D] border border-slate-200 rounded-lg hover:bg-[#F7F8FA]"
                    >
                      Edit
                    </button>
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDeleteProduct(p.id, p.name)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-60"
                        >
                          {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteProductId(null)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-[#F7F8FA]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete ${p.name}`}
                        title="Click to delete (requires confirmation)"
                        onClick={() => setConfirmDeleteProductId(p.id)}
                        className="p-2 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ---------------- Categories Tab ----------------
  if (activeTab === 'categories') {
    const executeCreateCategory = async () => {
      if (!catName.trim()) {
        showToast('Please enter a category name.');
        setConfirmCreateCategory(false);
        return;
      }
      const rawCatSlug = slugify(catName);
      const id = `cat_${rawCatSlug || Date.now()}`;
      setSavingCategory(true);
      try {
        await setDoc(doc(db, 'categories', id), {
          name: catName.trim(),
          slug: rawCatSlug.length >= 1 ? rawCatSlug : id.replace(/_/g, '-'),
          description: catDesc.trim(),
          displayOrder: Math.max(0, Number(catOrder) || 1),
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog('category.create', 'category', id, `Created category "${catName.trim()}"`);
        setConfirmCreateCategory(false);
        setCatName('');
        setCatDesc('');
        await onReloadAdminData();
        await onRefreshStoreCatalog();
        showToast('Category saved.');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `categories/${id}`);
      } finally {
        setSavingCategory(false);
      }
    };

    const handleCreateCategory = async (e: FormEvent) => {
      e.preventDefault();
      if (!catName.trim()) {
        showToast('Please enter a category name.');
        return;
      }
      if (!confirmCreateCategory) {
        setConfirmCreateCategory(true);
        return;
      }
      await executeCreateCategory();
    };

    const handleDeleteCategory = async (id: string, name: string) => {
      setDeletingCategoryId(id);
      try {
        const existingCatSnap = await getDocs(collection(db, 'categories'));
        if (existingCatSnap.empty) {
          // Persist remaining categories & mark storeSettings initialized so deleted default categories stay deleted
          const batch = writeBatch(db);
          for (const rem of categories.filter((c) => c.id !== id)) {
            batch.set(doc(db, 'categories', rem.id), {
              name: rem.name,
              slug: rem.slug,
              description: rem.description,
              displayOrder: rem.displayOrder,
              active: rem.active,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          batch.set(doc(db, 'storeSettings', 'public'), {
            ...DEFAULT_STORE_SETTINGS,
            ...storeSettings,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } else {
          await deleteDoc(doc(db, 'categories', id));
          if (existingCatSnap.size <= 1) {
            await setDoc(doc(db, 'storeSettings', 'public'), {
              ...DEFAULT_STORE_SETTINGS,
              ...storeSettings,
              updatedAt: serverTimestamp(),
            });
          }
        }
        await writeAuditLog('category.delete', 'category', id, `Deleted category "${name}"`);
        setConfirmDeleteCategoryId(null);
        await onReloadAdminData();
        await onRefreshStoreCatalog();
        showToast('Category removed.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
      } finally {
        setDeletingCategoryId(null);
      }
    };

    return (
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleCreateCategory}
          className="md:col-span-5 border border-slate-200 rounded-xl p-6 bg-white space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-slate-900">Add Category</h2>
          <input
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Category Name *"
            className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
          />
          <textarea
            rows={3}
            value={catDesc}
            onChange={(e) => setCatDesc(e.target.value)}
            placeholder="Editorial description"
            className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            value={catOrder}
            onChange={(e) => setCatOrder(e.target.value)}
            placeholder="Display Order"
            className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm tabular-nums"
          />
          <button
            type="submit"
            disabled={savingCategory}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:opacity-60 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>
              {savingCategory
                ? 'Saving...'
                : confirmCreateCategory
                  ? 'Confirm Add Category'
                  : 'Add Category'}
            </span>
          </button>

          {confirmCreateCategory && (
            <div className="p-3.5 rounded-lg bg-[#F7F8FA] border border-[#14365D]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-slate-800">
                Add category <strong>{catName.trim()}</strong>? Click Confirm to save.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingCategory}
                  onClick={() => void executeCreateCategory()}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-md disabled:opacity-60"
                >
                  {savingCategory ? 'Saving...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={savingCategory}
                  onClick={() => setConfirmCreateCategory(false)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </form>

        <div className="md:col-span-7 space-y-3">
          {categories.length === 0 ? (
            <div className="border border-slate-200 rounded-xl p-10 bg-white text-center text-sm text-slate-500">
              No categories listed. Use the form on the left to add a category.
            </div>
          ) : (
            categories.map((cat) => {
              const isConfirming = confirmDeleteCategoryId === cat.id;
              const isDeleting = deletingCategoryId === cat.id;
              return (
                <div
                  key={cat.id}
                  className="border border-slate-200 rounded-xl p-4 bg-white flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {cat.name} <span className="text-xs font-mono text-slate-400">#{cat.displayOrder}</span>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{cat.description}</p>
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDeleteCategory(cat.id, cat.name)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-60"
                      >
                        {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteCategoryId(null)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-[#F7F8FA]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete ${cat.name}`}
                      title="Click to delete (requires confirmation)"
                      onClick={() => setConfirmDeleteCategoryId(cat.id)}
                      className="p-2 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ---------------- Inventory Tab ----------------
  if (activeTab === 'inventory') {
    const adjustStock = async (p: Product) => {
      const delta = Math.trunc(Number(adjDeltaMap[p.id] || 0));
      const reason = (adjReasonMap[p.id] || 'Manual stock adjustment').trim();
      if (!delta) {
        showToast('Enter a non-zero stock delta (e.g. 5 or -2).');
        return;
      }
      const nextStock = Math.max(0, p.stock + delta);
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'products', p.id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });
        const logId = `inv_${Date.now()}`;
        batch.set(doc(db, 'inventoryLogs', logId), {
          productId: p.id,
          productName: p.name,
          delta,
          previousStock: p.stock,
          newStock: nextStock,
          reason,
          actorUid: adminUid,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        await writeAuditLog('inventory.adjust', 'product', p.id, `${p.name}: ${p.stock} -> ${nextStock} (${reason})`);
        setAdjDeltaMap((prev) => ({ ...prev, [p.id]: '' }));
        await onReloadAdminData();
        await onRefreshStoreCatalog();
        showToast('Inventory updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `products/${p.id}`);
      }
    };

    return (
      <div className="space-y-8">
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F8FA] border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">SKU</th>
                <th className="px-4 py-3 font-semibold">Current Stock</th>
                <th className="px-4 py-3 font-semibold">Adjustment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.sku}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{p.stock}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        value={adjDeltaMap[p.id] || ''}
                        onChange={(e) => setAdjDeltaMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        placeholder="+5 or -2"
                        className="w-24 border border-slate-200 rounded px-2.5 py-1.5 text-xs tabular-nums"
                      />
                      <input
                        type="text"
                        value={adjReasonMap[p.id] || ''}
                        onChange={(e) => setAdjReasonMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        placeholder="Reason"
                        className="w-40 border border-slate-200 rounded px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void adjustStock(p)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#14365D] rounded"
                      >
                        Apply
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border border-slate-200 rounded-xl p-6 bg-white">
          <h3 className="font-display text-lg font-semibold text-slate-900 mb-4">
            Recent Inventory Logs
          </h3>
          {inventoryLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No stock adjustments logged yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {inventoryLogs.map((log) => (
                <li key={log.id} className="py-2.5 flex justify-between gap-4">
                  <span>
                    <strong>{log.productName}</strong>: {log.previousStock} → {log.newStock} ({log.reason})
                  </span>
                  <span className="font-mono tabular-nums">
                    {log.delta > 0 ? `+${log.delta}` : log.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  // ---------------- Coupons Tab ----------------
  if (activeTab === 'coupons') {
    const handleCreateCoupon = async (e: FormEvent) => {
      e.preventDefault();
      const code = coupCode.trim().toUpperCase();
      if (!/^[A-Z0-9_\-]+$/.test(code)) {
        showToast('Coupon code may only contain uppercase letters, numbers, and hyphens.');
        return;
      }
      const id = `coup_${code.toLowerCase()}`;
      try {
        await setDoc(doc(db, 'coupons', id), {
          code,
          type: coupType,
          value: Number(coupValue) || 10,
          minOrder: Number(coupMinOrder) || 0,
          maxDiscount: Number(coupMaxDiscount) || 500,
          usageLimit: Math.max(1, Number(coupLimit) || 100),
          usedCount: 0,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog('coupon.create', 'coupon', id, `Created coupon ${code}`);
        setCoupCode('');
        await onReloadAdminData();
        await onRefreshStoreCatalog();
        showToast('Coupon created.');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `coupons/${id}`);
      }
    };

    const toggleCoupon = async (c: Coupon) => {
      try {
        await setDoc(
          doc(db, 'coupons', c.id),
          {
            code: c.code,
            type: c.type,
            value: c.value,
            minOrder: c.minOrder,
            maxDiscount: c.maxDiscount,
            usageLimit: c.usageLimit,
            usedCount: c.usedCount,
            active: !c.active,
            createdAt: c.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          }
        );
        await onReloadAdminData();
        await onRefreshStoreCatalog();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `coupons/${c.id}`);
      }
    };

    return (
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleCreateCoupon}
          className="md:col-span-5 border border-slate-200 rounded-xl p-6 bg-white space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-slate-900">Create Coupon</h2>
          <input
            type="text"
            required
            value={coupCode}
            onChange={(e) => setCoupCode(e.target.value.toUpperCase())}
            placeholder="Code (e.g. FESTIVE15)"
            className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm font-mono uppercase"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={coupType}
              onChange={(e) => setCoupType(e.target.value as 'percentage' | 'fixed')}
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed (₹)</option>
            </select>
            <input
              type="number"
              required
              min={1}
              value={coupValue}
              onChange={(e) => setCoupValue(e.target.value)}
              placeholder="Value"
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input
              type="number"
              min={0}
              value={coupMinOrder}
              onChange={(e) => setCoupMinOrder(e.target.value)}
              placeholder="Min Order ₹"
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
            />
            <input
              type="number"
              min={0}
              value={coupMaxDiscount}
              onChange={(e) => setCoupMaxDiscount(e.target.value)}
              placeholder="Max Disc ₹"
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
            />
            <input
              type="number"
              min={1}
              value={coupLimit}
              onChange={(e) => setCoupLimit(e.target.value)}
              placeholder="Usage Limit"
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="w-full px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg"
          >
            Save Coupon
          </button>
        </form>

        <div className="md:col-span-7 space-y-3">
          {coupons.map((c) => (
            <div
              key={c.id}
              className="border border-slate-200 rounded-xl p-4 bg-white flex items-center justify-between gap-4"
            >
              <div>
                <p className="font-mono text-sm font-semibold text-slate-900">{c.code}</p>
                <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                  {c.type === 'percentage' ? `${c.value}% off` : `${formatINR(c.value)} off`} · Min{' '}
                  {formatINR(c.minOrder)} · Max {formatINR(c.maxDiscount)} · Used {c.usedCount}/
                  {c.usageLimit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void toggleCoupon(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  c.active
                    ? 'border-[#14365D] text-[#14365D]'
                    : 'border-slate-200 text-slate-500'
                }`}
              >
                {c.active ? 'Active' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- Settings Tab ----------------
  if (activeTab === 'settings') {
    const handleSaveSettings = async (e: FormEvent) => {
      e.preventDefault();
      try {
        await setDoc(doc(db, 'storeSettings', 'public'), {
          storeName: sName.trim(),
          tagline: sTagline.trim(),
          supportEmail: sEmail.trim(),
          supportPhone: sPhone.trim(),
          flatShipping: 0,
          freeShippingThreshold: 0,
          gstRate: 0,
          deliveryEstimate: sDeliveryEst.trim(),
          returnPolicy: sReturnPolicy.trim(),
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog('settings.update', 'storeSettings', 'public', 'Updated public store settings');
        await onReloadAdminData();
        await onRefreshStoreCatalog();
        showToast('Store settings updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'storeSettings/public');
      }
    };

    const handleChangeAdminPasscode = async (e: FormEvent) => {
      e.preventDefault();
      setPasscodeErr(null);
      setPasscodeMsg(null);
      if (newPasscode.trim().length < 8) {
        setPasscodeErr('New admin passcode must be at least 8 characters.');
        return;
      }
      if (newPasscode.trim() !== confirmNewPasscode.trim()) {
        setPasscodeErr('New passcodes do not match.');
        return;
      }
      setChangingPasscode(true);
      try {
        const res = await fetch('/api/admin/auth/change-passcode', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            currentPasscode: currPasscode.trim(),
            newPasscode: newPasscode.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPasscodeErr(data.error || 'Could not update admin passcode.');
          return;
        }
        if (data.token) {
          onTokenRotated(data.token);
        }
        await onRefreshAuthStatus();
        setCurrPasscode('');
        setNewPasscode('');
        setConfirmNewPasscode('');
        setPasscodeMsg('Admin passcode updated. Use your new passcode next time you unlock the Admin Portal.');
        await writeAuditLog('security.passcode_change', 'admin', adminUid, 'Updated admin portal passcode');
        showToast('Admin passcode updated.');
      } catch {
        setPasscodeErr('Unable to connect to server.');
      } finally {
        setChangingPasscode(false);
      }
    };

    const handleRevertDefaultPasscode = async () => {
      setPasscodeErr(null);
      setPasscodeMsg(null);
      setChangingPasscode(true);
      try {
        const res = await fetch('/api/admin/auth/reset-passcode-default', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const data = await res.json();
        if (!res.ok) {
          setPasscodeErr(data.error || 'Could not revert passcode.');
          return;
        }
        await onRefreshAuthStatus();
        setPasscodeMsg('Reverted to the server default ADMIN_PASSCODE secret.');
        await writeAuditLog('security.passcode_revert', 'admin', adminUid, 'Reverted admin passcode to server default');
        showToast('Reverted to default passcode.');
      } catch {
        setPasscodeErr('Unable to connect to server.');
      } finally {
        setChangingPasscode(false);
      }
    };

    const handleResetCustomerPassword = async (userId: string, customerEmail: string) => {
      if (resetUserPwd.length < 8) {
        showToast('New customer password must be at least 8 characters.');
        return;
      }
      setCustPwdBusy(true);
      try {
        const res = await fetch('/api/admin/customers/reset-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ userId, newPassword: resetUserPwd }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'Could not update customer password.');
          return;
        }
        await writeAuditLog('customer.password_reset', 'customer', userId, `Reset password for ${customerEmail}`);
        setResetUserId(null);
        setResetUserPwd('');
        showToast(`Password updated for ${customerEmail}.`);
      } catch {
        showToast('Unable to connect to server.');
      } finally {
        setCustPwdBusy(false);
      }
    };

    return (
      <div className="max-w-3xl space-y-8">
        {/* Admin Portal Password Management (Always Top of Settings) */}
        <section className="border border-slate-200 rounded-xl p-6 bg-white space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-[#14365D]" />
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  Admin Portal Password Settings
                </h2>
                <p className="text-xs text-slate-500">
                  {adminPasscodeClaimed
                    ? 'Custom admin passcode is active.'
                    : authEnvConfigured
                      ? 'Currently using initial server secret passcode. Set a custom passcode below anytime.'
                      : 'Manage the passcode used to unlock the Admin Portal.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPasscodes((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg"
            >
              {showPasscodes ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showPasscodes ? 'Hide' : 'Show'}</span>
            </button>
          </div>

          <form onSubmit={handleChangeAdminPasscode} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Passcode
                </label>
                <input
                  type={showPasscodes ? 'text' : 'password'}
                  required
                  value={currPasscode}
                  onChange={(e) => setCurrPasscode(e.target.value)}
                  placeholder="Current passcode"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Passcode (min 8 chars)
                </label>
                <input
                  type={showPasscodes ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm New Passcode
                </label>
                <input
                  type={showPasscodes ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmNewPasscode}
                  onChange={(e) => setConfirmNewPasscode(e.target.value)}
                  placeholder="Repeat new passcode"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            {passcodeErr && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {passcodeErr}
              </div>
            )}
            {passcodeMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {passcodeMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={changingPasscode}
                className="px-6 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg disabled:opacity-60"
              >
                {changingPasscode ? 'Updating Passcode...' : 'Save New Admin Passcode'}
              </button>

              {authEnvConfigured && adminPasscodeClaimed && (
                <button
                  type="button"
                  disabled={changingPasscode}
                  onClick={() => void handleRevertDefaultPasscode()}
                  className="px-4 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg"
                >
                  Revert to Default Secret
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Customer Account Password Management */}
        <section className="border border-slate-200 rounded-xl p-6 bg-white space-y-4">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#14365D]" />
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Customer Account Passwords
              </h2>
              <p className="text-xs text-slate-500">
                Reset passwords for registered customer email accounts if a customer requests help.
              </p>
            </div>
          </div>

          {loadingCustomers ? (
            <p className="text-xs text-slate-500">Loading registered accounts...</p>
          ) : registeredCustomers.length === 0 ? (
            <p className="text-xs text-slate-500">
              No email/password customer accounts registered yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {registeredCustomers.map((acc) => (
                <div key={acc.id} className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{acc.fullName}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {acc.email} · +91 {acc.mobile}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResetUserId(resetUserId === acc.id ? null : acc.id);
                        setResetUserPwd('');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-[#14365D] border border-slate-200 hover:bg-[#F7F8FA] rounded-lg self-start sm:self-center"
                    >
                      {resetUserId === acc.id ? 'Cancel' : 'Set New Password'}
                    </button>
                  </div>

                  {resetUserId === acc.id && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <input
                        type={showCustPwd ? 'text' : 'password'}
                        minLength={8}
                        maxLength={128}
                        value={resetUserPwd}
                        onChange={(e) => setResetUserPwd(e.target.value)}
                        placeholder="New password (min 8 chars)"
                        className="flex-1 min-w-[200px] border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCustPwd((v) => !v)}
                        className="px-2.5 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-lg"
                      >
                        {showCustPwd ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        disabled={custPwdBusy}
                        onClick={() => void handleResetCustomerPassword(acc.id, acc.email)}
                        className="px-4 py-1.5 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg disabled:opacity-60"
                      >
                        {custPwdBusy ? 'Saving...' : 'Update Password'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* General Store Settings */}
        <form
          onSubmit={handleSaveSettings}
          className="border border-slate-200 rounded-xl p-6 bg-white space-y-4"
        >
          <h2 className="font-display text-xl font-semibold text-slate-900">Store Settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Store Name</label>
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Support Email</label>
              <input
                type="email"
                required
                value={sEmail}
                onChange={(e) => setSEmail(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Support Phone</label>
              <input
                type="text"
                required
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Delivery Estimate</label>
              <input
                type="text"
                required
                value={sDeliveryEst}
                onChange={(e) => setSDeliveryEst(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 bg-[#F7F8FA] border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-600">
              <strong className="text-slate-900">No Extra Fee Policy:</strong> Free pan-India shipping and ₹0 processing/tax surcharges are automatically enforced on all customer checkouts.
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tagline</label>
            <input
              type="text"
              value={sTagline}
              onChange={(e) => setSTagline(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Return Policy</label>
            <input
              type="text"
              value={sReturnPolicy}
              onChange={(e) => setSReturnPolicy(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3.5 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg"
          >
            Save Store Settings
          </button>
        </form>

        {onOpenSystemResetTab && (
          <section className="border border-red-200 rounded-xl p-6 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  System Reset &amp; Order Counter Options
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Reset order numbers, clear orders/payments, reset My Payment Method, or wipe products.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSystemResetTab}
              className="px-4 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg shrink-0"
            >
              Open System Reset
            </button>
          </section>
        )}
      </div>
    );
  }

  // ---------------- Dedicated System Reset Tab ----------------
  if (activeTab === 'system-reset') {
    const triggerReset = async (
      scope:
        | 'order_counter'
        | 'orders_payments'
        | 'payment_method'
        | 'products'
        | 'catalog_inquiries'
        | 'full'
    ) => {
      setResetBusyScope(scope);
      try {
        await onSystemReset(scope);
      } finally {
        setResetBusyScope(null);
      }
    };

    const handleSetCustomOrderNumber = async (e: FormEvent) => {
      e.preventDefault();
      const parsed = Number(orderSeqStartInput);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 999999) {
        showToast('Enter a valid starting number between 1 and 999999.');
        return;
      }
      setResetBusyScope('order_counter');
      try {
        await onResetOrderSequence(parsed);
      } finally {
        setResetBusyScope(null);
      }
    };

    const canReset = resetBusyScope === null;

    return (
      <div className="max-w-4xl space-y-6">
        {/* Order Number Sequence Reset Card */}
        <section className="border border-slate-200 rounded-xl p-6 bg-white space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Order Number Counter
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Every new order automatically uses the next sequential order number below.
              </p>
            </div>
            <div className="px-4 py-2 bg-[#F7F8FA] border border-slate-200 rounded-lg text-right">
              <span className="text-[11px] text-slate-500 block">Next Order No.</span>
              <span className="font-mono text-base font-semibold text-[#14365D]">
                {nextOrderPreview}
              </span>
            </div>
          </div>

          <form
            onSubmit={handleSetCustomOrderNumber}
            className="flex flex-wrap items-end gap-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reset / Set Starting Number
              </label>
              <input
                type="number"
                min={1}
                max={999999}
                value={orderSeqStartInput}
                onChange={(e) => setOrderSeqStartInput(e.target.value)}
                className="w-40 border border-slate-200 rounded-lg px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={resetBusyScope !== null}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Set Next Order Number</span>
            </button>
            <button
              type="button"
              disabled={resetBusyScope !== null}
              onClick={() => void onResetOrderSequence(1)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg disabled:opacity-60"
            >
              Reset Counter to SRN-0001
            </button>
          </form>
        </section>

        {/* System Reset Matrix */}
        <section className="border border-red-200 rounded-xl p-6 bg-white space-y-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">
                System Reset Options
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Select any individual reset option below or run a Full Store Reset.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!canReset}
              onClick={() => void triggerReset('order_counter')}
              className="flex items-center justify-between gap-3 px-4 py-3.5 text-left border border-slate-200 hover:border-red-300 hover:bg-red-50/40 rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900">Reset Order Numbers Only</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Resets the next order number sequence back to SRN-0001 without deleting past orders.
                </p>
              </div>
              <RotateCcw className={`w-4 h-4 text-red-600 shrink-0 ${resetBusyScope === 'order_counter' ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              disabled={!canReset}
              onClick={() => void triggerReset('orders_payments')}
              className="flex items-center justify-between gap-3 px-4 py-3.5 text-left border border-slate-200 hover:border-red-300 hover:bg-red-50/40 rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900">Reset Orders &amp; Payments</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Deletes all orders, resets order numbers to SRN-0001, and clears payments, customers &amp; logs.
                </p>
              </div>
              <RotateCcw className={`w-4 h-4 text-red-600 shrink-0 ${resetBusyScope === 'orders_payments' ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              disabled={!canReset}
              onClick={() => void triggerReset('payment_method')}
              className="flex items-center justify-between gap-3 px-4 py-3.5 text-left border border-slate-200 hover:border-red-300 hover:bg-red-50/40 rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900">Reset My Payment Method</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Resets merchant UPI ID, QR image, payee display name &amp; notes back to default.
                </p>
              </div>
              <RotateCcw className={`w-4 h-4 text-red-600 shrink-0 ${resetBusyScope === 'payment_method' ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              disabled={!canReset}
              onClick={() => void triggerReset('products')}
              className="flex items-center justify-between gap-3 px-4 py-3.5 text-left border border-slate-200 hover:border-red-300 hover:bg-red-50/40 rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900">Reset / Remove All Products</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Deletes every product currently listed in the storefront catalog.
                </p>
              </div>
              <Trash2 className="w-4 h-4 text-red-600 shrink-0" />
            </button>

            <button
              type="button"
              disabled={!canReset}
              onClick={() => void triggerReset('catalog_inquiries')}
              className="flex items-center justify-between gap-3 px-4 py-3.5 text-left border border-slate-200 hover:border-red-300 hover:bg-red-50/40 rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900">Reset Coupons &amp; Inquiries</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Clears all discount coupons and customer contact inquiries.
                </p>
              </div>
              <RotateCcw className={`w-4 h-4 text-red-600 shrink-0 ${resetBusyScope === 'catalog_inquiries' ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              disabled={!canReset}
              onClick={() => void triggerReset('full')}
              className="flex items-center justify-between gap-3 px-4 py-3.5 text-left border border-red-300 bg-red-50 hover:bg-red-100 rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none"
            >
              <div>
                <p className="text-xs font-semibold text-red-800">Full Store System Reset</p>
                <p className="text-[11px] text-red-700 mt-0.5">
                  Resets order numbers, orders, payments, UPI method, products, coupons, inquiries &amp; settings.
                </p>
              </div>
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  return null;
}
