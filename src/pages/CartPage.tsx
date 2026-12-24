import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';

export function CartPage() {
  const {
    cart,
    storeSettings,
    appliedCoupon,
    updateCartQty,
    removeFromCart,
    applyCouponCode,
    removeCoupon,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);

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

  const handleCouponSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = applyCouponCode(couponInput);
    setCouponMsg({ ok: res.ok, text: res.message });
    if (res.ok) setCouponInput('');
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
        <div className="w-14 h-14 rounded-xl bg-[#F7F8FA] border border-slate-200 flex items-center justify-center mx-auto mb-5">
          <ShoppingBag className="w-6 h-6 text-slate-400" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-slate-900 mb-3">
          Your Bag is Empty
        </h1>
        <p className="text-sm text-slate-600 mb-8">
          Explore our curated Indian collection to add pieces to your shopping bag.
        </p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
        >
          <span>Browse Collection</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="border-b border-slate-200 pb-6 mb-8">
        <p className="text-xs font-medium text-[#14365D] mb-1">Review</p>
        <h1 className="font-display text-3xl font-semibold text-slate-900">Shopping Bag</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Bag Items */}
        <div className="lg:col-span-8 space-y-4">
          {cart.map((item) => (
            <div
              key={`${item.productId}-${item.variation}`}
              className="flex flex-col sm:flex-row sm:items-center gap-5 p-5 bg-white border border-slate-200 rounded-xl"
            >
              <Link
                to={`/product/${item.productId}`}
                className="w-full sm:w-28 aspect-[4/3] rounded-lg overflow-hidden bg-[#F7F8FA] shrink-0"
              >
                <SmartImage
                  src={item.imageUrl}
                  alt={item.productName}
                  className="w-full h-full object-cover"
                  fallback={
                    <div className="w-full h-full flex items-center justify-center bg-slate-100">
                      <ShoppingBag className="w-5 h-5 text-slate-400" />
                    </div>
                  }
                />
              </Link>

              <div className="flex-1 min-w-0">
                <Link
                  to={`/product/${item.productId}`}
                  className="text-base font-semibold text-slate-900 hover:text-[#14365D] line-clamp-1"
                >
                  {item.productName}
                </Link>
                <p className="text-xs text-slate-500 mt-1">Option: {item.variation}</p>
                <p className="text-sm font-semibold text-slate-900 mt-2 tabular-nums">
                  {formatINR(item.unitPrice)}
                </p>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4">
                <div className="inline-flex items-center border border-slate-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, item.variation, item.quantity - 1)}
                    aria-label="Decrease quantity"
                    className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-slate-900"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-9 text-center text-sm font-medium tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, item.variation, item.quantity + 1)}
                    aria-label="Increase quantity"
                    className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-slate-900"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-right min-w-[5.5rem] tabular-nums">
                  <span className="text-sm font-semibold text-slate-900">
                    {formatINR(item.unitPrice * item.quantity)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => removeFromCart(item.productId, item.variation)}
                  aria-label="Remove item"
                  className="p-2 text-slate-400 hover:text-red-600 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-4 bg-[#F7F8FA] border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold text-slate-900">Order Summary</h2>

          {/* Zero extra fee indicator */}
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600">
            <span className="font-medium text-[#14365D]">
              No extra fees · Free shipping across India · Exact product price only.
            </span>
          </div>

          {/* Coupon Form */}
          <div>
            {appliedCoupon ? (
              <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs">
                <span className="font-medium text-[#14365D]">
                  Coupon applied: {appliedCoupon.code}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    removeCoupon();
                    setCouponMsg(null);
                  }}
                  className="text-slate-500 hover:text-red-600"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={handleCouponSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon code (e.g. WELCOME10)"
                  className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs uppercase focus:outline-none focus:border-[#14365D]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
                >
                  Apply
                </button>
              </form>
            )}
            {couponMsg && (
              <p className={`text-xs mt-1.5 ${couponMsg.ok ? 'text-emerald-700' : 'text-red-600'}`}>
                {couponMsg.text}
              </p>
            )}
          </div>

          <dl className="space-y-2.5 text-sm border-t border-slate-200 pt-4 tabular-nums">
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
              <dt>Shipping &amp; Extra Fees</dt>
              <dd className="text-emerald-700 font-medium">FREE (No Extra Fee)</dd>
            </div>
            <div className="flex justify-between text-base font-semibold text-slate-900 pt-3 border-t border-slate-200">
              <dt>Total Payable (INR)</dt>
              <dd>{formatINR(totalAmount)}</dd>
            </div>
          </dl>

          <Link
            to="/checkout"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          <p className="text-xs text-slate-500 text-center">
            Prepaid UPI only · Delivery within India ({storeSettings.deliveryEstimate})
          </p>
        </aside>
      </div>
    </div>
  );
}
