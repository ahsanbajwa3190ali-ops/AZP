# AZP Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email addresses reside exclusively in `/users/{userId}/private/account`, readable and writable only by the owning user or a verified admin. Public `/channels/{channelId}` never stores PII.
2. **Verified Identity**: All write operations require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Creator Ownership**: A video cannot be created with `ownerId != request.auth.uid`, and `ownerId` and `createdAt` are immutable once created.
4. **Moderation Integrity**: Creators cannot approve their own removed/flagged videos or change `moderationStatus` on update; only verified admins can transition `moderationStatus` or resolve moderation reports.
5. **Comment Master Gate**: A comment in `/videos/{videoId}/comments/{commentId}` cannot exist without an existing parent video in `/videos/{videoId}` that is `moderationStatus == 'approved'` and not `'private'` (unless author is video owner/admin).
6. **Bounded Counters & Arrays**: Tag arrays (`<= 8`), playlist `videoIds` (`<= 50`), and string lengths are strictly bounded. Counter updates (`viewsCount`, `likesCount`, `dislikesCount`, `commentsCount`, `subscribersCount`) allow only `+/- 1` step changes per request.
7. **Admin Privilege Protection**: Non-admins cannot create documents in `/admins/{uid}` or set channel `status: 'suspended'`. Bootstrapped admin requires both exact email match and `email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Video Create**: Adding `"isFeatured": true` to `/videos/{videoId}` create payload.
2. **Owner Spoofing on Video Create**: Setting `"ownerId": "other_uid"` while authenticated as `"attacker_uid"`.
3. **Self-Unban / Moderation Bypass on Video Update**: Creator attempting to update `moderationStatus: "approved"` on a `"removed"` video.
4. **Counter Inflation Attack**: Setting `likesCount: 999999` on `/videos/{videoId}` update.
5. **PII Scraping Attack**: Unrelated signed-in user calling `get` or `list` on `/users/victim_uid/private/account`.
6. **Unverified Email Spoofing**: Admin email claim with `request.auth.token.email_verified == false`.
7. **Admin Escalation**: Regular user creating `/admins/{myUid}`.
8. **Orphaned Comment Creation**: Creating `/videos/nonexistent_vid/comments/c1` where parent video does not exist.
9. **ID Poisoning Attack**: Writing to `/videos/` with a 500-character document ID containing invalid characters (`../bad`).
10. **Unbounded Array / Denial-of-Wallet**: Submitting 50 tags on a video or a 5,000-character title.
11. **Terminal Report Tampering**: Reporter trying to update `/reports/{reportId}` status from `"pending"` to `"resolved"`.
12. **Blanket List Scraping**: Querying `/videos` without filtering to `visibility == 'public'` and `moderationStatus == 'approved'` (as non-owner, non-admin).
