import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, CheckCircle2, Copy, Download } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';
import { resolveMediaFallbackUrl } from '../lib/imageUtils';

export function PaymentPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { allMyOrders, publicUpi, showToast } = useStore();

  const order = allMyOrders.find((o) => o.id === orderId);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLoading, setQrLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!order || publicUpi.qrImageUrl) return;
    let cancelled = false;
    setQrLoading(true);
    fetch('/api/upi/qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        upiId: publicUpi.upiId,
        payeeName: publicUpi.payeeName,
        amount: order.totalAmount,
        orderNumber: order.orderNumber,
        paymentReference: order.paymentReference,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.qrDataUrl) {
          setQrDataUrl(data.qrDataUrl);
        }
      })
      .catch(() => {
        // Silent fallback
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [order, publicUpi.payeeName, publicUpi.qrImageUrl, publicUpi.upiId]);

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-slate-900 mb-3">
          Order Record Not Found
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Check your order history or enter your Order ID on the Track Order page.
        </p>
        <div className="flex items-center justify-center gap-3">
          <Link
            to="/orders"
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg"
          >
            View My Orders
          </Link>
          <Link
            to="/track-order"
            className="px-5 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
          >
            Track Order
          </Link>
        </div>
      </div>
    );
  }

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(publicUpi.upiId);
      setCopied(true);
      showToast('UPI ID copied.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed. Please select and copy the UPI ID.');
    }
  };

  const qrToRender = publicUpi.qrImageUrl || qrDataUrl;

  const handleDownloadQr = async () => {
    if (!qrToRender) return;
    const baseName = `${order.orderNumber.toLowerCase()}-upi-qr`;
    try {
      if (qrToRender.startsWith('data:')) {
        const link = document.createElement('a');
        link.href = qrToRender;
        link.download = `${baseName}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        showToast('UPI QR code downloaded.');
        return;
      }

      const res = await fetch(qrToRender);
      if (!res.ok) throw new Error('Fetch failed');
      const blob = await res.blob();
      const ext =
        blob.type === 'image/jpeg'
          ? 'jpg'
          : blob.type === 'image/webp'
            ? 'webp'
            : 'png';
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${baseName}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      showToast('UPI QR code downloaded.');
    } catch {
      const backupDataUrl = await resolveMediaFallbackUrl(qrToRender);
      const link = document.createElement('a');
      link.href = backupDataUrl || qrToRender;
      link.download = `${baseName}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast('UPI QR code download started.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      {/* Order Placed Confirmation Header */}
      <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-6 sm:p-8 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <CheckCircle2 className="w-6 h-6 text-[#14365D] shrink-0 mt-0.5" />
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
                Order Placed Successfully
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Order <span className="font-mono font-medium text-slate-900">{order.orderNumber}</span> · Reference{' '}
                <span className="font-mono font-medium text-slate-900">{order.paymentReference}</span>
              </p>
            </div>
          </div>

          <div className="sm:text-right tabular-nums">
            <span className="text-xs text-slate-500 block">Amount Payable via UPI</span>
            <span className="text-2xl font-semibold text-[#14365D]">
              {formatINR(order.totalAmount)}
            </span>
          </div>
        </div>
      </div>

      {/* UPI QR & UPI ID Payment Section */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-5 bg-white border border-slate-200 rounded-xl p-6 text-center">
          <p className="text-xs font-semibold text-slate-700 mb-4">Scan UPI QR Code to Pay</p>
          <div className="w-56 h-56 mx-auto bg-[#F7F8FA] border border-slate-200 rounded-xl flex items-center justify-center overflow-hidden p-3">
            {qrLoading ? (
              <span className="text-xs text-slate-500">Generating UPI QR...</span>
            ) : qrToRender ? (
              <SmartImage
                src={qrToRender}
                alt={`UPI QR code for ${publicUpi.payeeName}`}
                className="w-full h-full object-contain"
              />
            ) : (
              <span className="text-xs text-slate-500">Use the Merchant UPI ID to pay</span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-4">
            Payee: <span className="font-medium text-slate-800">{publicUpi.payeeName}</span>
          </p>
          {qrToRender && (
            <button
              type="button"
              onClick={() => void handleDownloadQr()}
              className="mt-4 inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-xs font-medium text-[#14365D] bg-[#F7F8FA] border border-slate-200 hover:border-[#14365D] hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download QR Code</span>
            </button>
          )}
        </div>

        <div className="md:col-span-7 space-y-6">
          {/* Copyable UPI ID */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <label className="block text-xs font-semibold text-slate-600 mb-2">
              Merchant UPI ID
            </label>
            <div className="flex items-center justify-between gap-3 bg-[#F7F8FA] border border-slate-200 rounded-lg px-4 py-3">
              <span className="font-mono text-sm font-medium text-slate-900 truncate">
                {publicUpi.upiId}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyUpi()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#14365D] bg-white border border-slate-200 hover:border-[#14365D] rounded-md transition-colors shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-2.5 tabular-nums">
              Include reference <span className="font-mono text-slate-700">{order.paymentReference}</span> if your app asks for a remark.
            </p>
          </div>

          <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-700 leading-relaxed">
              Scan the QR code above or copy the Merchant UPI ID to complete your payment. Direct app redirect buttons are disabled.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={`/payment-result/${order.id}`}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
            >
              View Order Summary
            </Link>
            <Link
              to="/orders"
              className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg transition-colors"
            >
              My Orders
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
