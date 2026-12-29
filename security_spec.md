# Viquis Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Every document in `/users/{userId}` and its subcollections (`folders`, `chats`, `messages`, `memories`, `storyboards`) belongs strictly to `userId` and requires `request.auth != null && request.auth.uid == userId && request.auth.token.email_verified == true`.
2. Users can never spoof `ownerId`, modify `createdAt`, assign themselves a `pro` plan on create, or poison document IDs with oversized/invalid strings.
3. Chat messages must reference an existing parent chat thread owned by the same user (`exists()` + `get()`), and `chatId` must match the path wildcard.
4. No arbitrary/unbounded arrays or shadow keys are permitted; every string, integer, and optional list has strict type and size bounds matching `firebase-blueprint.json`.
5. All `createdAt` fields equal `request.time` on create; all `updatedAt` fields equal `request.time` on create and update.

## 2. The Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /users/u1` with `auth: null`.
2. **Cross-user read**: `GET /users/u1` with `auth.uid: "u2"`.
3. **Unverified email write**: `CREATE /users/u1` with `email_verified: false`.
4. **Owner spoofing**: `CREATE /users/u1/memories/m1` with `ownerId: "u2"` while `auth.uid: "u1"`.
5. **Privilege escalation (self-grant Pro)**: `CREATE /users/u1` with `plan: "pro"`.
6. **Shadow key injection**: `CREATE /users/u1/folders/f1` with extra key `isAdmin: true`.
7. **ID poisoning**: `CREATE /users/u1/folders/bad$id!with*symbols`.
8. **Immutable field mutation**: `UPDATE /users/u1/memories/m1` changing `createdAt` or `ownerId`.
9. **Client timestamp forgery**: `CREATE /users/u1/memories/m1` with client `createdAt: "2020-01-01"`.
10. **Value poisoning on update**: `UPDATE /users/u1/memories/m1` setting `content: 12345` or 600-char string.
11. **Orphan message write**: `CREATE /users/u1/chats/nonexistent/messages/msg1`.
12. **Blanket list scraping**: `LIST /users/u1/chats` as `auth.uid: "u2"`.
