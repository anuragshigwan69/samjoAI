# SAMJO AI Firestore Security Specification

## 1. Data Invariants
- Every user profile document at `/users/{userId}` can only be read, created, updated, or deleted by the authenticated user whose `request.auth.uid == userId`. User listing (`allow list` on `/users`) is strictly disabled to prevent PII harvesting.
- Every learning session at `/learningSessions/{sessionId}` must carry a valid `userId` matching `request.auth.uid` on creation, and `userId` and `createdAt` remain immutable after creation. Only `isSaved`, `messages` (the doubt chat, at most 60 entries) and `updatedAt` may be mutated by the owner.
- Every assessment record at `/assessments/{assessmentId}` must carry a valid `userId` matching `request.auth.uid`, valid bounded score metrics (`0 <= score <= totalQuestions`), and is immutable once created (`allow update: if false`).
- All timestamps (`createdAt`, `updatedAt`, `completedAt`) must match `request.time` via `serverTimestamp()`.
- All document IDs and user IDs must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.

## 2. Adversarial Payloads Guarded Against
1. Cross-user profile read (`GET /users/other_uid`) -> Rejected by `isOwner(userId)`.
2. User collection enumeration (`LIST /users`) -> Rejected by `allow list: if false`.
3. Shadow field injection on profile create (`extraAdminFlag: true`) -> Rejected by `keys().hasOnly(...)`.
4. Ownership spoofing on session create (`userId: "victim_uid"`) -> Rejected by `data.userId == request.auth.uid`.
5. Oversized topic string (`topic` > 180 chars) -> Rejected by `data.topic.size() <= 180`.
6. Unbounded interests array (`interests.size() > 12`) -> Rejected by `data.interests.size() <= 12`.
7. Ownership transfer on session update (`userId` changed) -> Rejected by `affectedKeys().hasOnly(['isSaved', 'messages', 'updatedAt'])`.
8. Backdated timestamp spoofing (`createdAt` != `request.time`) -> Rejected by `incoming().createdAt == request.time`.
9. Score tampering on existing assessment (`UPDATE /assessments/{id}`) -> Rejected by `allow update: if false`.
10. Cross-user session query (`LIST /learningSessions` without matching `userId`) -> Rejected by `existing().userId == request.auth.uid`.
11. Document ID path poisoning (`> 128` chars or invalid characters) -> Rejected by `isValidId()`.
12. Unauthenticated reads or writes anywhere -> Rejected by default-deny catch-all and `isSignedIn()`.
