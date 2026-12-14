# CryptoMerch Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **User Profiles (`/users/{userId}`)**: A user can only read/create/update their own profile document (`uid == request.auth.uid`), cannot self-escalate `role` to `'admin'`, and `uid` + `createdAt` are immutable.
2. **Admin Registry (`/admins/{userId}`)**: Only verified admins (or the bootstrapped runtime admin email `sameerakhilji818@gmail.com`) can read or manage `/admins`.
3. **Catalog Collections (`/categories`, `/coin_themes`, `/products`, `/coin_trends`, `/meta`)**: Publicly readable (`get`/`list`), writable exclusively by verified admins—except customer checkout may strictly decrement `products/{id}.stock` inside an atomic transaction/batch without altering any other field.
4. **Shopping Cart (`/carts/{userId}`)**: Strictly isolated to the owning verified user (`userId == request.auth.uid`), with `items` bounded to at most 20 items.
5. **Orders (`/orders/{orderId}`)**: Contains shipping PII (`fullName`, `phone`, `address`, `city`). Readable ONLY by the owning customer (`existing().userId == request.auth.uid`) or an admin. Customers can only create `'Pending'` non-demo orders (`isDemo == 0`, `stockRestored == false`) paired atomically (`existsAfter`) with `/order_metrics/{orderId}`. Only admins may transition order `status` or restore stock.
6. **Public Analytics Metrics (`/order_metrics/{orderId}`)**: Stores zero PII (`orderId`, `orderDate`, `status`, `totalAmount`, `isDemo`, bounded `items`). Publicly readable for Chart.js analytics; customer creates must be atomically paired with `/orders/{orderId}`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated write to `/products/1` (`request.auth == null`).
2. Self-escalation on `/users/{uid}` create setting `role: "admin"` by non-admin user.
3. Update `/users/{uid}` changing `role` from `"customer"` to `"admin"`.
4. Shadow field injection (`isVerified: true`) on `/orders/{id}` create.
5. Unverified email spoof (`email_verified: false` with admin email) writing to `/products/1`.
6. Cross-user PII read (`get` or `list`) on `/orders` by a different authenticated customer.
7. Customer raising `products/1.stock` or modifying `products/1.price` during update.
8. Customer creating `/orders/{id}` with `status: "Delivered"` or `isDemo: 1`.
9. Customer updating `/orders/{id}` after creation to cancel or alter `totalAmount`.
10. Oversized ID poisoning (`> 128` chars or invalid characters like `../../admin`) on document `create`/`get`.
11. Unbounded cart/order items array (`> 20` items) or forged client `createdAt` timestamp not equal to `request.time`.
12. Creating `/order_metrics/{id}` independently without an atomic `/orders/{id}` write.
