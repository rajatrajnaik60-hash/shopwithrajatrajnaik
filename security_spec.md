# Firestore Security Specification — Shop with Rajatraj Naik

## 1. Data Invariants
1. **Default-Deny Catch-All**: All undefined paths under `/databases/{database}/documents` are denied.
2. **Order Creation State Locking**: Any new order created at `/orders/{orderId}` MUST have `orderStatus == 'Payment Pending'`, `paymentStatus == 'pending'`, `verificationStatus == 'unverified'`, `paymentMethod == 'upi'`, `policyAccepted == true`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
3. **Order Ownership & Guest PII Isolation**: Unauthenticated guest orders (`userId == null`, `customerRef` matching `^guest_[a-zA-Z0-9_\-]+$` or `^cust_[a-zA-Z0-9_\-]+$`) can be created cleanly, but `orders/{orderId}` and `orders/{orderId}/items/{itemId}` and `payments/{paymentId}` are NEVER publicly readable (`get` and `list` restricted strictly to `isAdmin()` or verified signed-in owner `resource.data.userId == request.auth.uid`).
4. **Order Item Atomicity**: Creating an item at `/orders/{orderId}/items/{itemId}` requires the parent `/orders/{orderId}` to exist in the database or current batch (`existsAfter`), with `orderId` matching the path parameter.
5. **Payment Verification Lock**: Customers can never mark a payment `paid` or `verified`. Only `isAdmin()` can update `orders`, `payments`, or `paymentStatuses`.
6. **Public Catalog vs Private Admin Tables**: `products`, `categories`, `storeSettings`, `publicPaymentOptions`, and active `coupons` are publicly readable, admin-only writable. `ownerPaymentMethods`, `inventoryLogs`, `auditLogs`, `paymentEvents`, and `admins` are strictly admin-only.
7. **Contact Inquiry Safety**: Public visitors can create `contactMessages` only with `status == 'new'` and `createdAt == request.time`, with no public reads or updates.
8. **ID & Payload Bounds**: Every document ID path parameter is validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), every string has explicit size bounds, and every array has explicit `.size() <= MAX` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **State Shortcut Order**: Creating `/orders/ord_1` with `orderStatus: "Delivered"` or `paymentStatus: "paid"` or `verificationStatus: "verified"` -> `PERMISSION_DENIED`.
2. **Ghost Field Shadow Injection**: Creating `/orders/ord_1` with an extra undocumented field `isAdminApproved: true` -> `PERMISSION_DENIED`.
3. **Guest PII Read Attempt**: Unauthenticated or non-owner `get` or `list` on `/orders/ord_guest_1` -> `PERMISSION_DENIED`.
4. **Unverified Email Owner Spoof**: Signed-in user with `email_verified: false` attempting to read or create an order claiming `userId: request.auth.uid` -> `PERMISSION_DENIED`.
5. **Admin Email Spoof**: Signed-in user with `email: "rajatrajnaik60@gmail.com"` and `email_verified: false` attempting to read `/ownerPaymentMethods/upi` -> `PERMISSION_DENIED`.
6. **Self-Assigned Admin Escalation**: Regular user creating `/admins/{uid}` with `{ uid, role: "owner" }` -> `PERMISSION_DENIED`.
7. **Customer Payment Self-Confirmation**: Order owner updating `/payments/pay_1` to `{ status: "paid", verificationStatus: "verified" }` -> `PERMISSION_DENIED`.
8. **Orphan Order Item**: Creating `/orders/nonexistent_order/items/item_1` without a parent order -> `PERMISSION_DENIED`.
9. **Oversized ID Poisoning**: Creating `/orders/<1500_char_string>` -> `PERMISSION_DENIED`.
10. **Contact Message Status Forgery**: Public user creating `/contactMessages/msg_1` with `status: "resolved"` or reading `/contactMessages/msg_1` -> `PERMISSION_DENIED`.
11. **Inactive Coupon Enumeration**: Public user attempting `get` on an inactive coupon (`active: false`) -> `PERMISSION_DENIED`.
12. **Client Timestamp Tampering**: Creating an order or contact message with a backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
