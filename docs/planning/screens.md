# Screen outline: Zivon studio app (phase 1)

**Status:** Draft for Arya's review. Structure only: no visual design, no code.
**Based on:** PRD v1.1, prd-gap-review decisions, data-model v1.0, tech-stack.
**Surfaces:** (A) Member website, (B) Admin/Trainer portal, (C) Virtual gym display.

Legend: **Who** = A member, T trainer, Ad admin. Each screen lists what it shows, actions, and where actions lead.

---

## 0. Shared screens (all web users)

| # | Screen | Shows | Actions → leads to |
|---|---|---|---|
| S1 | **Login** | One field (phone, email or Member ID) + password | Log in → A1 Home (members) or B1 Dashboard (staff); if `must_change_password` → S3. "Forgot password" → S2 |
| S2 | **Forgot / reset password** | Enter identifier, then email OTP, then new password | Submit → S1 with success note |
| S3 | **Forced password change** | New password + confirm (shown on first login, cannot skip) | Save → Home / Dashboard |
| S4 | **Account unavailable notice** | "Account unavailable, contact front desk". Shown to archived and suspended members: both are blocked from login (Arya, 2026-12-14) | Back to S1 |

No registration page exists. Session expiry silently refreshes the token; if refresh fails, back to S1.

---

## A. Member website

Navigation (top/side): Home · Character · Journey · Friends · Rewards · Membership · Profile. Bell icon = notifications.

### A1. Home
**Shows:** character and greeting, level + XP bar, this month's visits, current streak with freezes left this week, total visits, monthly goal progress, membership status/expiry banner (also part-payment balance due), latest announcements, notification preview.
**Actions:** tap character → A2; tap streak/visits → A4; membership banner → A9; "Explore packages" → A10; bell → A18.

### A2. My character
**Shows:** current character preview with equipped outfit, title, effect; level; entrance and departure animation picked.
**Actions:** Edit appearance/wardrobe → A3; choose entrance/departure animation (only unlocked ones) → saves immediately; preview animations (idle, wave, flex, dance…) in place; open inventory → A3; visit store → A14.

### A3. Wardrobe / inventory
**Shows:** owned items by type (outfits, accessories, shoes, animations, effects, titles, badges); locked items with their unlock condition.
**Actions:** equip/unequip, preview → back to A2. "Get more" → A14.

### A4. My attendance
**Shows:** calendar of visit days, check-in/out history list (times, duration, "auto-closed" tag), weekly/monthly/yearly counts, current and longest streak, milestones reached.
**Actions:** change month/year; set monthly goal → saves (shown on A1); open a milestone → A5.

### A5. Achievements
**Shows:** earned achievements with date, next ones with progress.
**Actions:** none beyond viewing (equip badge/title is in A3).

### A6. Body measurements
**Shows:** latest values and graphs over time (weight, height, body fat, muscle mass, chest/waist/hip, arm/thigh), goals, numeric before/after comparison. Notes who entered each row (self or trainer).
**Actions:** Add entry → A6a form; set body goal; pick two dates to compare.
- **A6a Add measurement:** date + any of the fields → Save → back to A6.

### A7. Friends
**Shows:** friends list (character, level), pending requests in/out.
**Actions:** Find members → A7a; accept/decline request; open a friend → A8; remove friend.
- **A7a Search:** name-only search (private profiles hidden). Action: send request.

### A8. Friend profile
**Shows:** friend's character, level, achievements; attendance/measurements only if they allowed it; side-by-side progress comparison.
**Actions:** unfriend; back.

### A8b. Leaderboard
**Shows:** friends-only ranking (weekly/monthly visits, XP, streak). Only people with leaderboard visibility on appear.
**Actions:** switch metric and period; open a friend → A8.

### A9. My membership (view only)
**Shows:** each subscription: package, status, start/end or sessions remaining, trainer if any, total, paid, balance due; payment history.
**Actions:** download receipt (GST invoice PDF); "resend to my email" → confirmation. No buy, renew, pause or cancel. Pauses not shown.

### A10. Packages
**Shows:** public packages with GST-inclusive price, duration/sessions, benefits.
**Actions:** none. Banner: "Visit the front desk to purchase."

### A11. Rewards hub
**Shows:** coin balance, XP, level, recent coin/XP activity (from ledger), tabs: Digital store, Merchandise, Challenges, My redemptions.
**Actions:** switch tabs → A12–A15.

### A12. Digital store
**Shows:** items by type with coin price, level/gating condition, remaining limited stock.
**Actions:** preview item; Buy with coins → confirm dialog → item lands in inventory (A3). Not enough coins or gate not met → disabled with reason.

### A13. Merchandise
**Shows:** products with variants (size/colour), coin price, stock.
**Actions:** pick variant → Redeem with coins → confirm → stock reserved, order created → A15. Message: "collect at front desk."

### A14. Challenges
**Shows:** upcoming and running admin challenges, dates, reward, my progress if joined.
**Actions:** Join (only before start); view challenge detail (rules, leaderboard of participants who joined).

### A15. My redemptions
**Shows:** merchandise and store history with status (pending, ready, collected, cancelled).
**Actions:** none (cancel is done by staff, coins are returned automatically).

### A16. Profile
**Shows:** name, DOB, gender (optional), phone, email, emergency contact, Member ID, guardian details if minor. Members can edit their own phone and email (unique checks apply; every change is written to the audit log). No member photos in phase 1.
**Actions:** edit allowed fields; Privacy → A17; Notifications → A18b; Change password → S3-style form; Request account deletion → confirm → account archived and logged out; Logout. Help and support = studio contact details.

### A17. Privacy settings
Toggles: public/private profile, leaderboard visibility, show my name on the virtual gym screen (off by default), attendance visible to friends, measurements visible to friends (both private by default).

### A18. Notifications
**Shows:** in-site list (expiry, payment/receipt, achievements, friend requests, challenges, merchandise ready, announcements).
**Actions:** mark read; tap item → relevant screen. **A18b Preferences:** email on/off per type.

---

## B. Admin / Trainer portal

Role gating: trainer sees only the menu items marked T. Admin sees everything. Navigation: Dashboard · Members · Front desk · Attendance · Packages · Payments · Rewards · Merchandise · Reports · Staff · Settings.

### B1. Admin dashboard (Ad)
**Shows:** current occupancy (members only), live scan feed, today's visitors, **flagged scans list** (off-hours, holiday, expired/no membership, suspended: unreviewed only), active/expiring/expired memberships, part-paid balances due, today's and this month's revenue, low-stock items.
**Actions:** quick actions (Register client → B4, New membership → B7, Record payment → B9); tap flagged scan → B13 (review); tap expiring/balance rows → B6 member profile; tap low stock → B20.

### B2. Trainer dashboard (T)
**Shows:** quick actions; own PT clients with sessions remaining/expiry; latest measurements and goals per client.
**Actions:** Register client → B4; New membership → B7; Record payment → B9; open client → B6 (fitness view); Deduct session → B6c.

### B3. Members list (Ad full, T search only)
**Shows:** search by name, phone, email, Member ID; filters (status, membership state, trainer); results table.
**Actions:** open → B6. Trainer sees search results sufficient for front-desk sales; full profile only for own PT clients.

### B4. Register client (Ad, T) — front-desk wizard
Steps: (1) personal details, phone/email duplicate check live; guardian details if under 18, (2) biometric consent checkbox (+ guardian consent for minors), (3) assign device user ID and confirm fingerprint + face enrolled on the device, (4) optionally start a membership (→ B7 inline), (5) done screen showing the Member ID and the default password to hand over.
**Actions:** save → B6 for the new member. Blocked with a clear message if phone/email/device ID already exists (re-joining archived person → "restore existing account" flow, B6 action).

### B6. Member profile (Ad; T for own PT clients)
Tabs:
- **Overview:** details, status, member code, device ID, consent record, streak, level/coins summary. Actions: edit details, suspend/unsuspend, archive/restore, reset password (to default + forced change), assign trainer.
- **Memberships:** subscriptions list with status and balance. Actions: New membership → B7; open subscription → B8.
- **Payments (Ad only; trainers see just the balance due and Record payment):** payments and refunds, invoices. Actions: Record payment → B9; Resend invoice; Void/Refund (Ad) → B10.
- **Attendance:** session history with flags. Actions (Ad): manual check-in/out, edit, delete → B14.
- **Fitness (T own clients, Ad):** measurements, goals. Actions: add measurement (as trainer), set goal.
- **Rewards (Ad):** XP/coin ledger. Action: manual award/deduction with reason.
- **Audit:** who changed what (Ad).
- **B6c Deduct PT session:** confirm dialog; blocked if one was already used that day.

### B7. New membership (Ad, T)
Pick person → pick package (or custom duration/sessions, staff only) → trainer (if package requires) → start date → discount (percentage / fixed / custom price, original and final shown; complimentary option) → compatibility check against existing subscriptions (message if excluded/required) → review (price, GST-inclusive note) → Create (pending) → prompts **B9 Record payment**. Subscription activates automatically once at least 50% paid.

### B8. Subscription detail
**Shows:** terms snapshot, dates, sessions used/remaining (with each session use), payments, event history.
**Actions:** Record payment → B9; Renew (scheduled after current end) → B7 prefilled (Ad, T); Extend, Adjust expiry, Add/deduct sessions, Change package, Pause/Resume, Cancel (Ad only; each needs a reason, logged).

### B9. Record payment (Ad, T)
Fields: subscription (or merchandise order), amount (defaults to balance), method (cash, UPI, card, bank, other), reference, date. Save → generates GST invoice, emails it, shows outstanding balance; activates subscription at ≥50%.

### B10. Void payment / Issue refund (Ad)
Void: pick payment, mandatory reason, original stays visible as voided. Refund: pick payment, amount, reason, notes; warning "this will cancel the linked subscription" → confirm. Money handed back outside the app.

### B11. Payments & invoices list (Ad only; trainers have no payments list)
Filter by date, method, member, status; open invoice PDF; resend email.

### B12. Attendance overview (Ad)
**Shows:** live "inside now" list, day view of all sessions with flags and staff attendance in a separate tab; auto-closed tagged.
**Actions:** open session → B14; flagged filter → B13.

### B13. Flagged scans (Ad)
**Shows:** unreviewed flagged sessions: person, time, reason (off-hours, holiday, no membership, suspended).
**Actions:** Mark reviewed with optional note (removes from dashboard); open member → B6.

### B14. Attendance correction (Ad)
Manual check-in, manual check-out, edit times, delete/void; reason mandatory. Preview shows reward/streak/session impact ("this will reverse 10 XP, 10 coins and 1 PT session") → Confirm.

### B15. Packages (Ad; T view list only)
List with status. Create/edit package: name, category, GST-inclusive price, duration and/or session count, consumes-session-on-visit, requires trainer, GST override, benefits, active. Compatibility rules editor (coexists, requires, excludes, replaces, after expiry), locked once subscriptions depend on it. Edits never change existing subscriptions (note shown).

### B16. Rewards settings (Ad)
XP/coin/level rules, achievements editor, streak numbers (target, freezes), default rates. Changes apply from now on.

### B17. Digital store admin (Ad)
Catalog items: type, name, 3D model upload, coin price, min level, limited stock, gating rule, active. Sales count.

### B18. Challenges admin (Ad)
Create/edit challenge (name, rules, start/end, reward), participants list, status. Cannot edit rules after start (open Q7).

### B19. Announcements (Ad)
List, create/edit with publish-from/to dates.

### B20. Merchandise admin (Ad)
Products and variants (SKU, size/colour, money price, coin price), stock with movement history, low-stock warning. **Orders queue:** created → preparing → ready → collected (verify member, confirm), or cancelled (coins auto-returned). **Record sale** button: pick item and member, enter payment method and reference → creates the order, payment and GST receipt in one step.

### B21. Reports (Ad)
Predefined: revenue, payments by method, GST/invoice register, memberships (active, expiring, expired), part-paid balances, attendance and peak hours, retention, trainer clients/sessions, merchandise, rewards issued. Filters, export PDF/XLSX. **Scheduled reports:** weekly/monthly to admins only.

### B22. Staff (Ad)
List admins and trainers; add staff (uses same person record, link device user ID); change role; deactivate; reset password; staff attendance tab.

### B23. Settings (Ad)
Studio profile, opening hours, holidays, capacity (informational), max session length, scan cooldown, correction policy, GST (GSTIN, SAC, default rate), virtual gym toggles (names, messages), notification templates on/off.

### B24. My account (Ad, T)
Own profile and change password.

---

## C. Virtual gym display (no login; separate display URL, device-token protected)

One full-screen scene, no interaction needed.

| Element | Behaviour |
|---|---|
| **Scene** | Isometric 3D gym with all checked-in people. Members and staff both shown; staff have a distinct look and a tag. Names hidden unless the member opted in. |
| **Entrance** | On scan: character walks in with the chosen entrance animation, with title/effect. |
| **Departure** | On checkout (or auto-close): chosen departure animation then leaves. |
| **Milestone celebration** | Scene-wide effect for big milestones (e.g. visit 100, streak milestones). |
| **Subtle notices** | Small discreet message on scan for expired/no membership ("please see the front desk") and suspended; no detailed reason. |
| **Second floor** | When the scene is full a second floor appears; camera pans between floors. |
| **Idle interactions** | Characters wave, high-five, etc. automatically. |
| **Reconnect** | Rebuilds from open sessions, all idle, no replays. |
| **Offline** | Quiet "reconnecting" indicator in a corner. |

No admin controls here; toggles live in B23.

---

## Flow summary (new client to first workout)
Front desk: B4 register (+ device enrol) → B7 new membership → B9 record payment (invoice emailed) → member scans at device → appears on C → next day logs in S1 (default password) → S3 forced change → A1 Home.

## Role access summary
- Member: S1–S3, A1–A18 only.
- Trainer: B2, B3 (search), B4, B6 (own PT clients, plus basic card for sales), B7, B8 (view/renew), B9, B15 (view), B24.
- Admin: everything in B.

## Open questions
1. ~~Suspended login~~ Decided: blocked.
2. ~~Member photo~~ Decided: no photos in phase 1.
3. ~~Phone/email edits~~ Decided: member can edit, all logged.
4. ~~Leaderboard metrics~~ Decided: visits, XP and streak, each with weekly/monthly periods.
5. ~~Trainer payments view~~ Decided: trainers see no payment lists or history. They can still record a payment (B9) and see the balance due.
6. ~~Announcement audience~~ Decided: announcements go to everyone.
7. ~~Challenge edits~~ Decided: challenge rules are locked after start. Detailed rules still deferred per PRD.
8. ~~Merchandise cash sale~~ Decided: one-step "Record sale" in B20 creates the order, payment and receipt together.
9. ~~Display page security~~ Decided: device token link on the studio PC; admin can regenerate it in Settings (B23).
10. ~~Dashboard widgets~~ Decided: keep all widgets for now.
