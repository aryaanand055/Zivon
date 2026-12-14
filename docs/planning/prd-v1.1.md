# Fitness Studio Management Platform — PRD v1.1

**Status:** Planning complete for phase 1. Supersedes v1.0 wherever they differ.
**Scope:** Member website, Admin/Trainer portal, ZKTeco biometric integration, entrance virtual gym display.
**Changes from v1.0** are marked **[Changed]**, **[Added]** or **[Removed]**.

---

## 1. Product overview

A management platform for a single fitness studio. It combines membership and billing, biometric attendance, a character-based rewards system, a friends layer, merchandise, and a shared "virtual gym" shown on a screen at the studio entrance.

When a member scans (fingerprint or face) at the entrance:
1. The ZKTeco device identifies the person and pushes the event to the server via ADMS.
2. The server maps the device user ID to a member or staff record and toggles check-in / check-out.
3. The member's character appears on the entrance screen with their selected entrance animation and joins the virtual gym. On checkout it plays its departure animation and leaves.

### 1.1 Interfaces

| Interface | Users | Purpose |
|---|---|---|
| Member website **[Changed: web only, no native mobile app in phase 1]** | Members | Dashboard, character, attendance, membership view, friends, rewards, coin store |
| Admin portal (web) | Admins | Full studio and business management |
| Admin portal (web), trainer view | Trainers | Front-desk sales and their own PT clients |
| Virtual gym display | Everyone at the entrance | Shared character scene, driven by a PC on one screen next to the biometric device |

### 1.2 Scale assumptions **[Added]**
- One studio, one biometric device, one display screen.
- About 200 check-ins per day.
- Member website: about 50 users per day on average, peaking around 500.
- Built and operated in-house.
- Language: English only. Currency INR.

### 1.3 Out of scope for phase 1 **[Added]**
Online payments and payment gateway, class booking and timetables, PT scheduling, self-registration, push notifications and SMS, groups, member-to-member challenges, nutrition consultations, progress photos, free trials, day or guest passes, referrals, promo codes, merchandise returns, multi-language, 2FA, multiple branches or devices.

---

## 2. Member website

### 2.1 Account and onboarding **[Changed]**
- **No self-registration.** A new client comes to the studio and is registered at the front desk by an admin or trainer.
- At registration staff enrol the client's **fingerprint and face** on the ZKTeco device. Both are linked to the same device user ID and treated identically.
- Registration records **biometric consent** (checkbox, timestamp, staff member). For members under 18, **guardian consent** is also recorded (guardian name and contact). All ages are allowed.
- Duplicates are prevented at registration (unique phone, unique email, unique device user ID). There is no merge workflow.
- The member receives a login with a default password of `ZIVON` + the last 4 digits of their phone number. They must change it on first login.
- Login identifier: phone number, email or Member ID, any of the three.
- Password reset and OTP are by email only.

### 2.2 Home dashboard
Character and greeting, level and XP progress, monthly attendance, current streak (with freezes left this week), total visits, monthly goal progress, membership status and expiry banner, studio announcements, notifications.
- **[Changed]** "Explore packages" shows packages and prices with the message "Visit the front desk to purchase". No online checkout.

### 2.3 My character
Unchanged from v1.0: base character, appearance, wardrobe, animations (idle, wave, flex, dance, jump, high-five, celebration, run, goodbye), XP levels, unlockables, inventory, previews, level-based entrance and departure animations chosen by the member.
- **[Added]** Equipped titles and effects show both on the website profile and in the virtual gym.
- Character art will come from existing asset sources (to be selected later; must be licensed for commercial use).

### 2.4 My fitness journey
- **Attendance:** calendar, check-in/out history, totals, weekly/monthly/yearly counts, current and longest streak, goals, milestones.
- **Body measurements:** weight, height, body fat, muscle mass, chest/waist/hip, arm/thigh, history, graphs, goals, numeric before/after comparison. **[Changed]** Entered by the member or by their assigned trainer. No photos.
- **Future:** workout tracking (not in phase 1).

### 2.5 Friends **[Changed]**
- Search other members **by name only**. Members with a **private profile do not appear** in search.
- Send and accept friend requests. View friends' characters, levels and achievements. Compare progress.
- Friends-only leaderboards.
- **[Removed]** Groups, group leaderboards, group challenges, member-created challenges.
- Still excluded: messaging, posts, comments, media.

### 2.6 Membership (view only) **[Changed]**
Members can see each subscription's status, start and end dates or remaining sessions, payment history, outstanding balance for part-paid subscriptions, and download receipts. They cannot buy, renew, pause or cancel online; all of that happens at the desk. Pauses are not shown to members.

### 2.7 Profile and settings
- Personal info: name, photo, DOB, optional gender, phone, email, emergency contact, Member ID, guardian (if minor).
- Privacy: public/private profile, leaderboard visibility, show my name on the virtual gym screen (**off by default**), attendance and measurement visibility to friends (private by default).
- Notifications: email preferences per type.
- Account: change password, logout, request account deletion.
- **[Changed]** A deletion request archives the account and blocks login. Data is retained (see section 6).
- **[Changed]** Help and support shows studio contact details only.
- **[Removed]** Language setting.

### 2.8 Rewards
- **XP** for levels; cannot be spent.
- **Coins**: spendable, never expire, cannot be bought. **10 coins = ₹1** in value terms.
- **Achievements**: permanent milestone records.
- **Digital store** (coins): outfits, accessories, shoes, animations, effects, titles, badges. Items may have **limited global stock** and/or **gating conditions** (e.g. 6-month streak).
- **Merchandise store**: members can **redeem with coins on the website**; stock is reserved immediately and the item is collected at the front desk. Real-money merchandise purchases happen at the desk.
- **Challenges**: members can see and join admin-created challenges before they start.
- Redemption history with status (pending, ready, collected, cancelled).

---

## 3. Attendance and biometric rules

### 3.1 Device integration
- One ZKTeco device for the whole studio, used for both entry and exit, pushing events via ADMS to the server (existing ADMS server code is the starting point).
- The server holds the mapping **device user ID → member or staff**. Matching is done on the device; no biometric templates are stored on the server.
- Duplicate event IDs and rapid repeat scans within a configurable cooldown are ignored.

### 3.2 Check-in / check-out
- First valid scan = check-in; next = check-out.
- Sessions longer than the maximum (default 2.5 h, configurable) are auto-closed and marked system-generated. The next scan is a fresh check-in.
- Scans outside opening hours or on studio holidays are **recorded and flagged** for admin review.
- Gym capacity is informational only; **nothing happens** when it is reached.

### 3.3 Scan outcomes by status **[Added]**

| Person's status | Attendance recorded | Virtual gym | XP / coins / streak / leaderboard | Screen message | Admin alert |
|---|---|---|---|---|---|
| Active membership | Yes | Yes | Yes | None | No |
| No active membership (expired, none) | Yes | Yes | **No** | Subtle notice | Yes |
| Suspended account | Yes | Yes | No | Subtle "please see the front desk" | Yes |
| Staff (admin/trainer) | Yes, as **staff attendance** | Yes, distinct staff look with a staff tag | No | None | No |

- Staff do **not** count toward member occupancy.
- Public-screen messages must be discreet and never show the reason in detail.

### 3.4 Rewards from attendance **[Added]**
- Only the **first check-in of a day** earns visit XP/coins and counts for the streak. Auto-closed sessions still count.
- **Streak rule:** the week runs Monday to Sunday. The target is **5 visit days per week**. Each week has **2 freezes** (no carry-over). A studio holiday automatically uses one of those freezes. If a week ends with fewer than 5 visits after freezes are applied, the streak resets.
- If staff correct or delete attendance, the XP, coins and streak credit from it are **reversed**. Levels can go down.

### 3.5 Personal training sessions **[Added]**
- A gym membership gives access only.
- **Time-based PT** (e.g. 1 month): PT applies to every visit in that period.
- **Session-based PT** (e.g. 12 sessions): each day the member checks in, one session is deducted, until the balance is used up.
- A trainer can also deduct a session manually.
- **At most one PT session is deducted per day**, whether by scan or manually.

### 3.6 Corrections
Manual check-in/out, forgotten checkout, duplicate resolution and sync fixes, each with reason, staff identity and timestamp. Dependent rewards update (see 3.4).

---

## 4. Memberships and payments

### 4.1 Packages
Templates and custom packages: name, category, price (GST-inclusive), duration or session count, benefits, status. Editing a package never changes existing subscriptions.
- Custom-duration packages are assigned by staff only.
- Compatibility rules (coexist, requires, excludes, replaces, after-expiry) as v1.0. **[Added]** A rule can only be changed if the change doesn't affect existing records.

### 4.2 Subscription lifecycle
Statuses: pending, scheduled, active, expired, paused, cancelled, exhausted.
- Staff can activate, renew (early renewal scheduled after current end), extend, pause/resume (admin only), cancel, change package, adjust expiry, add/deduct sessions. Every change logs reason, staff, timestamp, before/after.
- Holidays do **not** pause memberships or extend expiry.

### 4.3 Payments **[Changed]**
- **All payments are made in person** and recorded by staff (cash, UPI, POS card, bank transfer, other). No payment gateway in phase 1.
- **Part payments are supported.** A subscription activates once **at least 50%** is paid. The outstanding balance is shown to staff and the member; staff record further payments and the subscription is marked fully paid.
- **Voiding:** a recorded payment can be voided with a mandatory reason; the original stays in the log.
- **Refunds:** issued by admins only, recorded with amount, date, reason, notes and the original transaction. **Any refund, full or partial, cancels the linked subscription.** Money is returned outside the platform.
- No promo codes. Discounts (percentage, fixed, custom price) are applied manually by staff with original and final price retained.
- Complimentary assignments create no revenue.

### 4.4 Receipts and GST **[Changed]**
- The studio is **GST-registered**. Every successful payment produces a **GST tax invoice** PDF: studio GSTIN, SAC code, member details, item, original price, discount, taxable value, CGST/SGST split (worked back from the tax-inclusive price), total, payment method, reference, date.
- Number format: **`ZIV-2026-27-00001`** (financial year, 5-digit sequence, resets each April).
- Emailed to the member; resendable from the portal if email fails.

### 4.5 Reminders
Configurable expiry reminders by email and on the dashboard banner.

---

## 5. Admin and trainer portal

### 5.1 Roles **[Changed]**

| Capability | Admin | Trainer | Member |
|---|---|---|---|
| Register new clients (incl. biometric enrolment) | Yes | Yes | No |
| Start, assign, renew memberships for any member | Yes | **Yes** | No |
| Record payments | Yes | **Yes** | No |
| Void payments, issue refunds | Yes | No | No |
| Pause, cancel, adjust subscriptions | Yes | No | No |
| View member profiles | All | Search for front-desk sales; full fitness view of own PT clients only | Own |
| View/enter measurements | All | Own PT clients only (overrides member privacy) | Own |
| Deduct PT session manually | Yes | Own PT clients | No |
| Attendance corrections | Yes | No | No |
| Rewards, challenges, store, merchandise, settings, staff, reports | Yes | No | No |

### 5.2 Dashboards
- **Admin:** occupancy, live events, today's visitors, flagged scans (off-hours, expired, suspended), active/expiring/expired memberships, part-paid balances due, daily/monthly revenue, low stock, quick actions.
- **Trainer:** quick actions (register client, new membership, record payment), list of own PT clients with sessions remaining, measurements and goals.

### 5.3 Rewards management
- Configurable XP, coin, level and achievement rules; manual awards and deductions with reasons. **Admins may take a coin balance below zero.**
- Resets keep unlocked items and never erase coin history.
- Digital items support limited stock and gating conditions.

**Default rates [Added, tune later]**

| Event | XP | Coins |
|---|---|---|
| Rewarded visit (first check-in of the day) | 10 | 10 (₹1) |
| Weekly streak met (5 days) | 50 | 50 |
| Visit milestones: 10 / 50 / 100 / 250 / 500 | 100 / 250 / 500 / 1,000 / 2,000 | same as XP |
| Streak milestones: 4 / 12 / 26 / 52 weeks | 200 / 500 / 1,000 / 2,500 | same as XP |
| Challenge completion | set per challenge (default 200) | set per challenge (default 200) |

- Level thresholds: total XP to reach level *L* = 50 × *L* × (*L* − 1). Level 2 = 100 XP, level 5 = 1,000, level 10 = 4,500, level 20 = 19,000.
- A regular member (5 days/week) earns about 100 XP and 100 coins a week, roughly 400 coins (₹40) a month before milestones.

### 5.4 Challenges **[Changed, details deferred]**
- Admin-created only (e.g. a 30-day attendance challenge). Members join before it starts; **no joining after the start**.
- Remaining challenge rules (ties, expiry mid-challenge, recalculation) to be designed in a later phase.

### 5.5 Merchandise
- Products with variants, SKUs, money price and coin price; stock by variant with history.
- **Stock is reserved at payment** (coins on the website, money at the desk).
- Workflow: created → preparing → ready for collection → collected (or cancelled). Admin verifies the member at pickup.
- **No collection deadline**, no auto-cancel. **No returns or exchanges.** A cancelled coin order refunds the coins.

### 5.6 Staff
Admin and Trainer roles. Password login (no 2FA in phase 1). Staff attendance via the same device, separate from member attendance.

### 5.7 Reports
Predefined reports with filters, PDF/XLSX export, scheduled weekly/monthly reports **sent to admins only**.
- "Active member" = a member with a valid (active) subscription on that date.

### 5.8 Notifications
**Email only** plus in-website notices. Types as v1.0 (expiry, payments, receipts, achievements, friend requests, challenges, merchandise, announcements), each toggleable.

### 5.9 Settings
Studio profile, hours, holidays, capacity, session limit, scan cooldown, attendance and correction policies, virtual gym toggles, GST details (GSTIN, SAC). Technical integrations are configured at deployment.

---

## 6. Data, privacy and retention **[Added]**
- Biometric consent recorded at registration; guardian consent for minors.
- Biometric templates stay on the device; the server stores only the device user ID mapping.
- Account deletion request → account archived, login blocked, data retained. Re-joining reuses the same Member ID and history.
- Financial and GST records kept for **at least 8 years**. Audit logs kept **permanently**. **Daily backups**, kept for **30 days**.
- Measurements and attendance are private by default; trainers see only their PT clients.

## 7. Virtual gym display
- One screen at the entrance beside the biometric device, driven by a PC.
- Everyone checked in appears, members and staff (staff with a distinct look and tag). **Names hidden by default**; members can opt in to showing their name.
- Entrance/departure animations per character. Milestone check-ins (e.g. 100-day streak) trigger a scene-wide celebration. Characters interact with each other automatically in the scene.
- **Overflow:** when the scene is full, a second floor appears and the view pans between floors.
- After a disconnect, rebuild from active sessions with characters idle; no animation replay.
- Expired and suspended notices are subtle.

## 8. Build order
1. Foundation: identity, staff and member auth, roles, settings, packages.
2. Core ops: front-desk registration and biometric mapping, ADMS ingestion, attendance rules, subscriptions, payments, part payments, GST receipts.
3. Member website: dashboard, attendance, membership view, profile and privacy.
4. Virtual gym display (launch requirement).
5. Gamification: XP, coins, levels, achievements, digital store, character unlockables.
6. Friends and leaderboards; admin challenges.
7. Merchandise and coin redemption.
8. Staff attendance, reports, scheduled reports, announcements.

## 9. Open items for later phases
- Challenge rule details.
- Character asset sources and licensing.
- Online payments, push notifications, native mobile apps, workout tracking.
