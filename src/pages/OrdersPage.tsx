import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { downloadOrderInvoicePdf, formatINR } from '../lib/format';

export function OrdersPage() {
  const { allMyOrders, checkVerifiedPaymentStatus, showToast } = useStore();
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  const handleRefreshStatus = async (orderId: string) => {
    setRefreshingId(orderId);
    try {
      await checkVerifiedPaymentStatus(orderId);
      showToast('Order status refreshed.');
    } catch {
      showToast('Unable to check status right now.');
    } finally {
      setRefreshingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <div className="border-b border-slate-200 pb-6 mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#14365D] mb-1">Order History</p>
          <h1 className="font-display text-3xl font-semibold text-slate-900">My Orders</h1>
        </div>
        <Link
          to="/track-order"
          className="text-sm font-medium text-[#14365D] hover:underline whitespace-nowrap"
        >
          Look up by Order ID
        </Link>
      </div>

      {allMyOrders.length === 0 ? (
        <div className="border border-slate-200 rounded-xl p-12 text-center bg-[#F7F8FA]">
          <h2 className="font-display text-xl font-semibold text-slate-900 mb-2">
            No Orders Yet
          </h2>
          <p className="text-sm text-slate-600 mb-6">
            Orders placed in this browser or synced to your optional Google account appear here immediately.
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
          >
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {allMyOrders.map((order) => (
            <div
              key={order.id}
              className="border border-slate-200 rounded-xl p-6 bg-white space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-900">
                      {order.orderNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Status: {order.orderStatus}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">Payment: {order.paymentStatus}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Ref: <span className="font-mono">{order.paymentReference}</span>
                    {order.createdAtIso
                      ? ` · Placed on ${new Date(order.createdAtIso).toLocaleDateString('en-IN')}`
                      : ''}
                  </p>
                </div>

                <div className="sm:text-right tabular-nums">
                  <span className="text-xs text-slate-500 block">Total</span>
                  <span className="text-lg font-semibold text-[#14365D]">
                    {formatINR(order.totalAmount)}
                  </span>
                </div>
              </div>

              {order.items && order.items.length > 0 && (
                <ul className="text-sm text-slate-700 space-y-1.5">
                  {order.items.map((item, idx) => (
                    <li key={idx} className="flex justify-between gap-4">
                      <span>
                        {item.productName} ({item.variation || 'Standard'}) × {item.quantity}
                      </span>
                      <span className="tabular-nums font-medium">
                        {formatINR(item.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                {order.paymentStatus !== 'paid' && (
                  <Link
                    to={`/payment/${order.id}`}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
                  >
                    Pay Now / Retry UPI
                  </Link>
                )}

                <Link
                  to={`/track-order?id=${encodeURIComponent(order.orderNumber)}`}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg transition-colors"
                >
                  Track
                </Link>

                <button
                  type="button"
                  onClick={() => void downloadOrderInvoicePdf(order)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF Invoice</span>
                </button>

                <button
                  type="button"
                  disabled={refreshingId === order.id}
                  onClick={() => void handleRefreshStatus(order.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-500 hover:text-[#14365D]"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${refreshingId === order.id ? 'animate-spin' : ''}`}
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
