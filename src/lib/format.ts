import type { OrderRecord } from '../types';

export function formatINR(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function isValidIndianMobile(mobile: string): boolean {
  return /^[6-9][0-9]{9}$/.test(mobile.trim());
}

export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pincode.trim());
}

export function isValidUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._\-]{2,80}@[a-zA-Z0-9]{2,40}$/.test(upiId.trim());
}

export async function downloadOrderInvoicePdf(order: OrderRecord): Promise<void> {
  const response = await fetch('/api/invoices/pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderNumber: order.orderNumber,
      createdAt: order.createdAtIso || new Date().toLocaleDateString('en-IN'),
      customerName: order.customerName,
      customerMobile: order.customerMobile,
      customerEmail: order.customerEmail || '',
      shippingAddress: order.shippingAddress,
      items: (order.items || []).map((item) => ({
        productName: item.productName,
        variation: item.variation,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
      })),
      subtotal: order.subtotal,
      discount: order.discount,
      couponCode: order.couponCode || '',
      gstAmount: order.gstAmount,
      shippingCharge: order.shippingCharge,
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      paymentReference: order.paymentReference,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
    }),
  });

  if (!response.ok) {
    throw new Error('Could not generate PDF invoice.');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Invoice-${order.orderNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
