# Firestore Security Specification — ISS Marine Real-Time Operations

## 1. Data Invariants

1. **Default Deny**: Any unmatched path under `/databases/{database}/documents` is strictly denied (`allow read, write: if false`).
2. **Admin Identity**: Admin privileges require Firebase Auth with `request.auth.token.email_verified == true` AND either the bootstrapped owner email (`dskoobar@gmail.com`) or a trusted `/admins/{uid}` document.
3. **PII & Finance Isolation**: `/operators/{operatorId}` (email PII), `/admins/{adminUid}`, `/financeServices/{serviceId}`, and `/financeMovements/{movementId}` are strictly readable and writable ONLY by verified Admins.
4. **Non-Enumerable Operator Access**: `/operatorAccess/{accessKey}` forbids `list` for non-admins and allows `get` only by exact 64-character lowercase hex SHA-256 hash (`^[a-f0-9]{64}$`).
5. **Master Gate Revocation**: Operational writes to `/vessels`, `/requirements`, `/vehicleTrips`, and `/fuelFills` by non-admin operators MUST carry an `operatorAccessKey` whose `/operatorAccess/{key}` document currently exists and has `activo == true`. Deactivating an operator revokes all write permissions instantaneously.
6. **Strict Schema & Bounds**: Every write passes a standalone `isValid[Entity](incoming())` helper verifying `hasAll`, `hasOnly`, data types, string `.size()` ceilings, valid enums, and server `request.time` timestamps.
7. **Immutable Fields & Terminal Locking**: `id`, `workspaceId`, and `createdAt` cannot be mutated after creation. Non-admin operators cannot delete any document and cannot reopen a finalized requirement (`estatus == 'FINALIZADO'`) or modify a departed vessel (`estatus == 'Zarpó'`) without Admin override.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **Ghost Field / Shadow Update on Vessel**: Creating or updating `/vessels/VES-1` with an extra field `isAdmin: true` (blocked by `hasOnly`).
2. **Email Spoofing Attack**: Requesting Admin write with `email == 'dskoobar@gmail.com'` and `email_verified == false` (blocked by `email_verified == true`).
3. **PII Scraping on `/operators`**: Non-admin attempting `get` or `list` on `/operators` to read operator emails (blocked by `isAdmin()`).
4. **Credential Enumeration on `/operatorAccess`**: Non-admin attempting `list` on `/operatorAccess` (blocked by `allow list: if isAdmin()`).
5. **Revoked Operator Write**: Deactivated operator (`activo == false` in `/operatorAccess/{key}`) attempting to create a requirement (blocked by Master Gate `get(...).data.activo == true`).
6. **Forged Operator Key**: Attacker supplying random 64-char hex `operatorAccessKey` not in `/operatorAccess` (blocked by `exists(...)`).
7. **ID Poisoning**: Attempting to write `/vessels/../../../evil..id` or a 200-char document ID (blocked by `isValidId`).
8. **Value Poisoning / Resource Exhaustion**: Supplying a 50,000-character `asunto` or boolean `buque` on `/requirements` (blocked by `isValidRequirement`).
9. **Finance Tampering by Operator**: Active operator attempting to read or write `/financeServices/FIN-1` or `/financeMovements/MOV-1` (blocked by `isAdmin()`).
10. **Immutable Field Overwrite**: Operator attempting to change `createdAt` or `workspaceId` during a requirement update (blocked by `incoming().createdAt == existing().createdAt`).
11. **Terminal State Bypass**: Non-admin operator attempting to alter a `FINALIZADO` requirement back to `EN PROCESO` (blocked by terminal state lock `existing().estatus != 'FINALIZADO'`).
12. **Client Timestamp Forgery**: Creating a vessel with a backdated client timestamp instead of `request.time` (blocked by `incoming().createdAt == request.time && incoming().updatedAt == request.time`).
