# EstateOS Firestore Security Specification

## Data Invariants
1. A `UserProfile` document can only be created with `role == 'CUSTOMER'` (unless created by a verified Super Admin email `brahu008@gmail.com`). Users can never self-assign `SUPER_ADMIN` or `AGENCY_OWNER`.
2. Users cannot read another user's profile (`users/{userId}` contains PII such as email & phone); only the owner (`uid == userId`) or verified `SUPER_ADMIN` can read/list `users`.
3. `AgencyApplication` documents can only be created with `status == 'PENDING'` by the authenticated applicant (`applicantUserId == request.auth.uid`). Only `SUPER_ADMIN` can transition `status` to `'APPROVED'` or `'REJECTED'`.
4. `PropertyBooking` documents must bind `buyerId == request.auth.uid` on create and start in `'REQUESTED'`. Only `SUPER_ADMIN` (or the linked `agencyOwnerId`) can update booking status, and only `SUPER_ADMIN` can reopen a terminal `'SOLD'` booking.
5. All chat messages (`agency_messages`, `booking_messages`) require `senderId == request.auth.uid` and are append-only (no client update/delete).
6. Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars) and every string field is bounded in size.
7. Timestamps (`createdAt`, `updatedAt`) are verified against `request.time`.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-assign Super Admin on create**: `users/{uid}` with `role: "SUPER_ADMIN"` by non-admin.
2. **Self-promote to Agency Owner on update**: `users/{uid}` updating `role: "AGENCY_OWNER"`.
3. **Spoofed admin email**: `request.auth.token.email == "brahu008@gmail.com"` with `email_verified: false`.
4. **Shadow ghost field**: `agency_applications/{id}` containing extra key `isApproved: true`.
5. **Cross-user PII read**: Signed-in buyer A reading `users/{buyerB}`.
6. **Unbounded list scrape**: Non-admin listing `users` without owner restriction.
7. **Self-approved agency application**: Applicant updating `agency_applications/{id}` `status: "APPROVED"`.
8. **Forged booking buyerId**: Buyer A creating `bookings/{id}` with `buyerId: "buyerB"`.
9. **Unauthorized SOLD mutation**: Random buyer updating `bookings/{id}` `status: "SOLD"`.
10. **Forged message senderId**: User sending `booking_messages/{id}` with `senderId: "super-admin"`.
11. **Oversized string poisoning**: Submitting a 50,000-character `body` or `description`.
12. **Client-side deletion of immutable chat log**: Attempting `delete` on `booking_messages/{id}` or `agency_messages/{id}`.
