import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Circle, Package, Search, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';
import type { OrderRecord, OrderStatus, PaymentStatusPublic } from '../types';

const STEPS: OrderStatus[] = [
  'Payment Pending',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export function TrackOrderPage() {
  const { lookupOrderForTracking, allMyOrders } = useStore();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('id') || '';

  const [queryText, setQueryText] = useState(initialQuery);
  const [result, setResult] = useState<OrderRecord | PaymentStatusPublic | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const performLookup = async (q: string) => {
    if (!q.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const found = await lookupOrderForTracking(q.trim());
      setResult(found);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      void performLookup(initialQuery);
    }
  }, [initialQuery]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(queryText);
  };

  const currentStepIndex = result ? STEPS.indexOf(result.orderStatus) : -1;
  const isFullOrder = (val: OrderRecord | PaymentStatusPublic): val is OrderRecord =>
    'totalAmount' in val;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <div className="border-b border-slate-200 pb-6 mb-8">
        <p className="text-xs font-medium text-[#14365D] mb-1">Fulfillment</p>
        <h1 className="font-display text-3xl font-semibold text-slate-900 mb-2">
          Track Your Order
        </h1>
        <p className="text-sm text-slate-600">
          Enter your Order Number (e.g. SRN-...) or Order ID to view live verification and Indian courier dispatch updates.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 mb-8">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Enter Order Number (SRN-...) or Order ID (ord_...)"
            className="w-full pl-10 pr-4 py-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#14365D]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:bg-slate-400 rounded-lg transition-colors whitespace-nowrap"
        >
          {loading ? 'Searching...' : 'Track Order'}
        </button>
      </form>

      {allMyOrders.length > 0 && !searched && (
        <div className="mb-8 bg-[#F7F8FA] border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-700 mb-3">Recent Orders in This Browser</p>
          <div className="flex flex-wrap gap-2">
            {allMyOrders.slice(0, 5).map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => {
                  setQueryText(ord.orderNumber);
                  void performLookup(ord.orderNumber);
                }}
                className="px-3.5 py-2 text-xs font-mono bg-white border border-slate-200 hover:border-[#14365D] rounded-lg transition-colors"
              >
                {ord.orderNumber}
              </button>
            ))}
          </div>
        </div>
      )}

      {searched && !loading && !result && (
        <div className="border border-slate-200 rounded-xl p-8 text-center bg-[#F7F8FA]">
          <Package className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-900 mb-1">Order Not Found</h2>
          <p className="text-xs text-slate-600">
            Double-check the Order ID (ord_...) or place the search from the browser where you submitted the order.
          </p>
        </div>
      )}

      {result && (
        <div className="border border-slate-200 rounded-xl p-6 sm:p-8 bg-white space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <p className="text-xs text-slate-500">Order Reference</p>
              <h2 className="font-mono text-xl font-semibold text-slate-900">
                {result.orderNumber}
              </h2>
            </div>
            <div className="sm:text-right text-sm">
              <span className="text-xs text-slate-500 block">Current Status</span>
              <span className="font-semibold text-[#14365D]">{result.orderStatus}</span>
            </div>
          </div>

          {/* Step-by-step Progress Timeline */}
          {result.orderStatus === 'Cancelled' || result.orderStatus === 'Refunded' ? (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700">
              Order Status: <strong>{result.orderStatus}</strong> · Payment Status:{' '}
              <span className="capitalize">{result.paymentStatus}</span>
            </div>
          ) : (
            <div className="space-y-4">
              {STEPS.map((step, index) => {
                const completed = currentStepIndex >= index;
                return (
                  <div key={step} className="flex items-start gap-3.5">
                    {completed ? (
                      <CheckCircle2 className="w-5 h-5 text-[#14365D] shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p
                        className={`text-sm font-medium ${
                          completed ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {step}
                      </p>
                      {step === 'Payment Pending' && (
                        <p className="text-xs text-slate-500">
                          UPI verification status: {result.verificationStatus}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Courier & Tracking Info */}
          <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-[#14365D] shrink-0 mt-0.5" />
              <div>
                <span className="text-slate-500 block">Courier Partner</span>
                <span className="font-medium text-slate-900">
                  {result.courierName || 'Assigned upon dispatch'}
                </span>
              </div>
            </div>
            <div>
              <span className="text-slate-500 block">Tracking Number</span>
              <span className="font-mono font-medium text-slate-900">
                {result.trackingNumber || 'Pending dispatch'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Delivery Estimate</span>
              <span className="font-medium text-slate-900">
                {result.deliveryEstimate || '5–10 working days across India'}
              </span>
            </div>
          </div>

          {isFullOrder(result) && (
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-sm">
              <span className="text-slate-600">
                Delivering to {result.shippingAddress.city}, {result.shippingAddress.state} -{' '}
                <span className="tabular-nums">{result.shippingAddress.pincode}</span>
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatINR(result.totalAmount)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
