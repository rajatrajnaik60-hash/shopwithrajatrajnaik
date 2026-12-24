import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Smartphone } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR, isValidIndianMobile, isValidIndianPincode } from '../lib/format';
import { INDIAN_STATES_AND_UTS, type ShippingAddress } from '../types';

export function CheckoutPage() {
  const {
    cart,
    storeSettings,
    appliedCoupon,
    savedAddresses,
    customerAccount,
    googleUser,
    saveAddress,
    placeOrder,
  } = useStore();
  const navigate = useNavigate();

  const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];

  const [fullName, setFullName] = useState(
    defaultAddr?.fullName || customerAccount?.fullName || googleUser?.displayName || ''
  );
  const [mobile, setMobile] = useState(defaultAddr?.mobile || customerAccount?.mobile || '');
  const [email, setEmail] = useState(
    defaultAddr?.email || customerAccount?.email || googleUser?.email || ''
  );
  const [houseFlat, setHouseFlat] = useState(defaultAddr?.houseFlat || '');
  const [areaStreet, setAreaStreet] = useState(defaultAddr?.areaStreet || '');
  const [city, setCity] = useState(defaultAddr?.city || '');
  const [stateName, setStateName] = useState(defaultAddr?.state || 'Maharashtra');
  const [pincode, setPincode] = useState(defaultAddr?.pincode || '');
  const [saveForFuture, setSaveForFuture] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (defaultAddr && !houseFlat) {
      setFullName(defaultAddr.fullName);
      setMobile(defaultAddr.mobile);
      setEmail(defaultAddr.email || '');
      setHouseFlat(defaultAddr.houseFlat);
      setAreaStreet(defaultAddr.areaStreet);
      setCity(defaultAddr.city);
      setStateName(defaultAddr.state);
      setPincode(defaultAddr.pincode);
    }
  }, [defaultAddr, houseFlat]);

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-slate-900 mb-3">
          Your Bag is Empty
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Add items to your shopping bag before proceeding to checkout.
        </p>
        <Link
          to="/shop"
          className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
        >
          Browse Products
        </Link>
      </div>
    );
  }

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  let discount = 0;
  if (appliedCoupon && subtotal >= appliedCoupon.minOrder) {
    discount =
      appliedCoupon.type === 'percentage'
        ? Math.min(appliedCoupon.maxDiscount || Infinity, Math.round((subtotal * appliedCoupon.value) / 100))
        : Math.min(subtotal, appliedCoupon.value);
  }
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const totalAmount = Math.round(discountedSubtotal);

  const applySavedAddress = (addr: ShippingAddress) => {
    setFullName(addr.fullName);
    setMobile(addr.mobile);
    setEmail(addr.email || '');
    setHouseFlat(addr.houseFlat);
    setAreaStreet(addr.areaStreet);
    setCity(addr.city);
    setStateName(addr.state);
    setPincode(addr.pincode);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidIndianMobile(mobile)) {
      setError('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    if (houseFlat.trim().length < 2 || areaStreet.trim().length < 2 || city.trim().length < 2) {
      setError('Please complete your full Indian delivery address.');
      return;
    }
    if (!isValidIndianPincode(pincode)) {
      setError('Please enter a valid 6-digit Indian PIN code.');
      return;
    }

    setSubmitting(true);
    try {
      const address: ShippingAddress = {
        fullName: fullName.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        houseFlat: houseFlat.trim(),
        areaStreet: areaStreet.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
      };

      if (saveForFuture) {
        await saveAddress(address);
      }

      const order = await placeOrder({
        address,
        couponCode: appliedCoupon?.code,
        policyAccepted: true,
      });

      navigate(`/payment/${order.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-6">
        <Link
          to="/cart"
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-[#14365D]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Bag</span>
        </Link>
      </div>

      <div className="border-b border-slate-200 pb-6 mb-8">
        <p className="text-xs font-medium text-[#14365D] mb-1">Checkout</p>
        <h1 className="font-display text-3xl font-semibold text-slate-900">
          India Delivery &amp; Prepaid UPI Checkout
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Column: Address & Payment Selector */}
        <div className="lg:col-span-7 space-y-8">
          {savedAddresses.length > 0 && (
            <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">Saved Delivery Addresses</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddresses.map((addr, idx) => (
                  <button
                    key={addr.id || idx}
                    type="button"
                    onClick={() => applySavedAddress(addr)}
                    className="text-left p-3.5 bg-white border border-slate-200 hover:border-[#14365D] rounded-lg transition-colors"
                  >
                    <p className="text-xs font-semibold text-slate-900">{addr.fullName}</p>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                      {addr.houseFlat}, {addr.areaStreet}, {addr.city}, {addr.state} - {addr.pincode}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">+91 {addr.mobile}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Shipping Form */}
          <div className="border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Delivery Address (India Only)
              </h2>
              <span className="text-xs text-slate-500">{storeSettings.deliveryEstimate}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Recipient full name"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  10-Digit Indian Mobile Number *
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 bg-[#F7F8FA] border border-r-0 border-slate-200 rounded-l-lg text-xs text-slate-600 tabular-nums">
                    +91
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="98XXXXXXXX"
                    className="w-full border border-slate-200 rounded-r-lg px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#14365D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email (Optional, for order receipt)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  House / Flat / Building *
                </label>
                <input
                  type="text"
                  required
                  value={houseFlat}
                  onChange={(e) => setHouseFlat(e.target.value)}
                  placeholder="Flat No., Building Name, Floor"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Area / Street / Landmark *
                </label>
                <input
                  type="text"
                  required
                  value={areaStreet}
                  onChange={(e) => setAreaStreet(e.target.value)}
                  placeholder="Road, Colony, Locality, Landmark"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  City / Town *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Mumbai, Bengaluru, Pune..."
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  State / Union Territory *
                </label>
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#14365D]"
                >
                  {INDIAN_STATES_AND_UTS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  6-Digit PIN Code *
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="400001"
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#14365D]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={saveForFuture}
                onChange={(e) => setSaveForFuture(e.target.checked)}
                className="rounded border-slate-300 text-[#14365D] focus:ring-[#14365D]"
              />
              <span>Save this delivery address for future orders</span>
            </label>
          </div>

          {/* Strictly UPI Only Payment Method */}
          <div className="border border-slate-200 rounded-xl p-6 sm:p-7 bg-white space-y-4">
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Payment Method
            </h2>
            <div className="border border-[#14365D] bg-[#F7F8FA] rounded-lg p-4 flex items-start gap-3.5">
              <input
                type="radio"
                checked
                readOnly
                className="mt-1 text-[#14365D] focus:ring-[#14365D]"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#14365D]" />
                  <span className="text-sm font-semibold text-slate-900">
                    Prepaid UPI Payment (QR Code &amp; UPI ID)
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Pay using the QR code or copyable UPI ID on the next step. Cash on Delivery, cards, and net banking are not accepted.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Summary & Policy Agreement */}
        <aside className="lg:col-span-5 bg-[#F7F8FA] border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-xl font-semibold text-slate-900">Order Summary</h2>

          <ul className="divide-y divide-slate-200 max-h-64 overflow-y-auto pr-1">
            {cart.map((item) => (
              <li
                key={`${item.productId}-${item.variation}`}
                className="py-3 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">{item.productName}</p>
                  <p className="text-xs text-slate-500">
                    {item.variation} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-medium text-slate-900 tabular-nums shrink-0">
                  {formatINR(item.unitPrice * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="space-y-2 text-sm border-t border-slate-200 pt-4 tabular-nums">
            <div className="flex justify-between text-slate-600">
              <dt>Subtotal</dt>
              <dd>{formatINR(subtotal)}</dd>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Discount ({appliedCoupon?.code})</dt>
                <dd>- {formatINR(discount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <dt>Shipping &amp; Processing Fees</dt>
              <dd className="text-emerald-700 font-medium">FREE (No Extra Fee)</dd>
            </div>
            <div className="flex justify-between text-base font-semibold text-slate-900 pt-3 border-t border-slate-200">
              <dt>Total Payable (INR)</dt>
              <dd>{formatINR(totalAmount)}</dd>
            </div>
          </dl>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full px-6 py-3.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:bg-slate-400 rounded-lg transition-colors"
          >
            {submitting ? 'Creating Order...' : 'Place Order & Pay First (UPI)'}
          </button>

          <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-[#14365D]" />
            <span>Orders remain pending until UPI payment is confirmed by the admin.</span>
          </div>
        </aside>
      </form>
    </div>
  );
}
