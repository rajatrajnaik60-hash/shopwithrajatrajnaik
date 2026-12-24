import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Download, RefreshCw, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { downloadOrderInvoicePdf, formatINR } from '../lib/format';

export function PaymentResultPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { allMyOrders, checkVerifiedPaymentStatus, showToast } = useStore();
  const [refreshing, setRefreshing] = useState(false);

  const order = allMyOrders.find((o) => o.id === orderId);

  useEffect(() => {
    if (orderId) {
      void checkVerifiedPaymentStatus(orderId).catch(() => {});
    }
  }, [orderId, checkVerifiedPaymentStatus]);

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-slate-900 mb-3">
          Order Not Found
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Return to My Orders or Track Order to check your order status.
        </p>
        <Link
          to="/orders"
          className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] rounded-lg"
        >
          Go to My Orders
        </Link>
      </div>
    );
  }

  const isVerifiedPaid =
    order.paymentStatus === 'paid' && order.verificationStatus === 'verified';
  const isRejected =
    order.paymentStatus === 'failed' || order.verificationStatus === 'rejected';

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await checkVerifiedPaymentStatus(order.id);
      showToast('Order status refreshed.');
    } catch {
      showToast('Unable to refresh status right now.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-8 text-center mb-8">
        <div className="flex justify-center mb-4">
          {isVerifiedPaid ? (
            <CheckCircle2 className="w-10 h-10 text-emerald-700" />
          ) : isRejected ? (
            <XCircle className="w-10 h-10 text-red-600" />
          ) : (
            <Clock className="w-10 h-10 text-[#14365D]" />
          )}
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 mb-2">
          {isVerifiedPaid
            ? 'UPI Payment Verified'
            : isRejected
            ? 'Payment Not Confirmed'
            : 'Awaiting Admin Payment Confirmation'}
        </h1>

        <p className="text-sm text-slate-600 max-w-lg mx-auto mb-6">
          {isVerifiedPaid
            ? 'Your prepaid UPI payment has been verified. Your order is now queued for dispatch.'
            : isRejected
            ? 'The UPI transfer could not be verified. You may retry payment or contact support.'
            : 'Your order has been recorded. Once the store admin verifies your UPI transfer, fulfillment will begin.'}
        </p>

        <div className="inline-flex flex-wrap items-center justify-center gap-3">
          {!isVerifiedPaid && (
            <Link
              to={`/payment/${order.id}`}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
            >
              Open UPI Payment Page
            </Link>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Status</span>
          </button>
          <button
            type="button"
            onClick={() => void downloadOrderInvoicePdf(order)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF Invoice</span>
          </button>
        </div>
      </div>

      <div className="border border-slate-200 rounded-xl p-6 bg-white space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm border-b border-slate-100 pb-5">
          <div>
            <span className="text-xs text-slate-500 block">Order Number</span>
            <span className="font-mono font-medium text-slate-900">{order.orderNumber}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Order Status</span>
            <span className="font-medium text-slate-900">{order.orderStatus}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Payment Status</span>
            <span className="font-medium capitalize text-slate-900">{order.paymentStatus}</span>
          </div>
          <div className="tabular-nums">
            <span className="text-xs text-slate-500 block">Total Amount</span>
            <span className="font-semibold text-[#14365D]">{formatINR(order.totalAmount)}</span>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Items Ordered</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {(order.items || []).map((item, idx) => (
              <li key={idx} className="py-2.5 flex justify-between gap-4">
                <span className="text-slate-700">
                  {item.productName} ({item.variation || 'Standard'}) × {item.quantity}
                </span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {formatINR(item.lineTotal)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-sm">
          <Link to="/track-order" className="text-[#14365D] font-medium hover:underline">
            Track Order Progress
          </Link>
          <Link to="/orders" className="text-slate-600 hover:text-slate-900">
            All My Orders
          </Link>
        </div>
      </div>
    </div>
  );
}
