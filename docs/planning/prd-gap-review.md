# PRD Gap Review: Fitness Studio Management Platform (v1.0)

Planning review only. No tech stack, no implementation. Items are grouped by area and tagged P1 (blocks or reshapes the build), P2 (needs an answer before that module is built), P3 (can be decided later).

## Decisions so far (round 1, items 1-26)
| # | Topic | Decision |
|---|---|---|
| 1 | Platform | Web only to start (no native mobile app). |
| 3 | Branches | Single studio. |
| 4 | Load | ~200 check-ins/day; up to ~500 app users/day, ~50 on average. |
| 5 | Launch scope | Virtual gym display is required at launch. |
| 6 | Team | Built and operated in-house. |
| 8 | Onboarding | No self-registration (changes PRD 3.2). Member registers at front desk, admin enrols fingerprint and face, member gets a default password and must change it on first login. |
| 9 | Fallback | Face recognition when the fingerprint fails. |
| 12 | Duplicates | Prevented at registration; no merge workflow. |
| 13 | Deletion | A deletion request archives the data and blocks login. Nothing is erased. |
| 14 | Staff login | Password only, no 2FA for now. |
| 15 | Re-joining | Same Member ID and history. |
| 16 | Device | ZKTeco pushes events via ADMS to our server; our DB maps the device user ID to a Member ID or staff ID. |
| 17 | Readers | One device for the whole studio, used for entry and exit. |
| 19 | Streaks | One count per day max. Goal is 5 days a week, with 2 freezes per week (no carry-over). A studio holiday applies a freeze. |
| 21 | No active membership | Shows in the virtual gym but earns no XP, coins, streak or leaderboard credit. |
| 22 | Suspended scan | Entry recorded, display shows "suspended", admin alerted. |
| 23 | Capacity | Nothing happens when capacity is reached. |
| 25 | Staff scans | Same device; mapping routes them to staff attendance. Staff also get an avatar in the virtual gym (changes PRD 3.9). |
| 26 | PT sessions | Gym membership is access only. Time-based PT (e.g. 1 month) covers every visit in that period. Session-based PT (e.g. 12 sessions) deducts one session per gym visit until used up. A trainer can also deduct manually. |
| — | Follow-ups | Staff avatars look distinct with a staff tag. Default password is ZIVON plus the last 4 digits of the member's phone, with forced change on first login. PT deducts at most one session per day (no double deduction by scan plus trainer). Staff do not count toward occupancy. Face and fingerprint are the same person and treated alike. Week runs Monday to Sunday; a studio holiday uses one of the 2 weekly freezes. |

| 2 | Notifications | Email only to start. |
| 7 | Member login | Phone, email or Member ID, any of the three. |
| 10 | Biometric consent | Consent checkbox at registration. |
| 11 | Minors | All ages allowed; guardian consent for minors. |
| 18, 20 | Rewards per visit | Any check-in counts for streak and XP, including auto-closed sessions. Only the first visit of the day is rewarded. |
| 24 | Off-hours scans | Recorded and flagged. |

| 27 | Class booking | Not needed now; admins handle it through memberships. |
| 28 | Pause | Admin only; nothing shown in the member app. |
| 29 | Custom packages | Assigned by admins only. |
| 30, 37, 38, 41 | Online payments | None in phase 1. All payments are made in person and recorded by an admin. The member site shows packages with "visit the front desk to buy". No gateway, auto-renewal, online refunds, reconciliation or online checkout. |

| 31, 32 | Refunds and cancellation | Only admins issue refunds; any refund, full or partial, cancels the subscription. |
| 34 | Trials and passes | None for now. |
| 36 | Receipt numbers | ZIV-2026-27-00001 (financial year, resets yearly). |
| 39 | Part payments | Supported. |
| 40 | Voiding payments | Recorded payments can be voided, with a reason and a log entry. |
| 42 | Promo codes | None for now. |

| 39 (detail) | Part payment activation | The subscription starts once half is paid; the admin marks it fully paid later. |
| 33 | Compatibility rule changes | Allowed only if they don't affect existing records. |
| 35 | GST | The studio is GST-registered. Prices include tax; receipts must be GST tax invoices. |
| — | Merchandise | Coin redemptions happen on the website and are collected at the front desk. Real-money purchases happen at the desk. |

| 43 | Coin value | 10 coins = Rs 1. Earn rates still to set. |
| 44 | Coin balance | Cancelled redemptions return coins. Admins may push a balance negative. |
| 45 | Clawback | Correcting attendance reverses the XP and coins from it; levels can go down. |
| 46 | Digital items | Some items can have limited stock or be gated (e.g. a 6-month streak). |
| 47 | Resets | Unlocked items are kept after an XP or level reset. |
| 48 | Titles and effects | Shown on the profile and in the virtual gym. |
| 49 | Friend search | By name only. |
| 50, 51 | Groups | Removed. Members have friends only (no groups, group leaderboards or group challenges). |
| 52 | Challenges | Created by admins; members opt in; no joining after the start. Rest deferred. |
| 53 | Virtual gym extras | Milestone check-ins (e.g. 100-day streak) trigger a celebration. Social interactions are automatic character interactions in the scene. |
| 54 | Measurements | Entered by the member or their trainer. |
| 55 | Trainer role | Changes PRD 3.9. Trainers can record payments and assign, start and renew memberships, and see only their own PT clients. |
| 56 | Trainer privacy | Trainers see measurements of their own PT clients only. |
| 57 | Nutrition | Dropped for now. |
| 58 | Photos | None for now. |
| 59 | Stock reservation | Stock is reserved at payment (coins or desk). |
| 60 | Uncollected orders | No deadline, auto-cancel or restock. |
| 61 | Pickup | Admin verifies manually. |
| 62 | Returns | No returns or exchanges on merchandise. |
| 63 | OTP | Email only. |
| 64 | Language | English only, no language setting. |
| 65 | Scheduled reports | Sent to admins only. |
| 66 | Holidays | Do not pause memberships or extend expiry. |
| 67 | Retention | Policy needed; defaults proposed separately. |
| 68 | Support | Shows studio contact details only. |
| 69 | Display location | One screen at the entrance next to the biometric device. |
| 70 | Crowding | A second floor appears; the view pans between floors. |
| 71 | Names on screen | Everyone present is shown; names hidden by default, member can opt in. |
| 72 | Expired message | Subtle wording on the public screen. |
| 73 | Character art | Reuse existing asset sources; details later. |

All 73 items have a first answer.

## A. Scope and delivery (P1)
1. **Platforms.** "Mobile application" is stated but never defined: iOS, Android, or both? Is a web version for members needed? (P1)
2. **Push notifications are excluded, but the app is mobile.** With in-app and email only, members get no alert unless they open the app. Expiry reminders, collection-ready and payment failures depend on this. Is that really intended? (P1)
3. **Single studio or multi-branch?** "Single fingerprint device initially" and "additional biometric devices" in the principles suggest growth. Do you plan more branches or franchises? This affects identity, reporting and settings. (P1)
4. **Number of members, concurrent occupancy, expected growth.** Section 8 defers performance requirements, but even rough numbers (members, peak check-ins per hour) are needed early. (P2)
5. **MVP boundary.** Section 7 is an order, not a cut line. What must be live at opening day versus later? Is the virtual gym a launch requirement or a later phase? (P1)
6. **Who builds and operates it?** Budget, timeline and team size affect how much of this is realistic for phase 1. (P1)

## B. Identity, registration, accounts (P1/P2)
7. **Login method for members.** Password, OTP, or both? Sign-in with phone or email? Which is the unique identifier? (P1)
8. **Self-registration vs. biometric enrolment.** Fingerprint enrolment must happen at the device in person. What is the sequence: register, admin approves, member visits, admin enrols finger? Who does the enrolment and what if the finger doesn't read well? (P1)
9. **Fingerprint failure paths.** Injury, wet or worn fingers, member with no usable print. Is there an alternative (PIN, QR, card)? (P2)
10. **Fingerprint consent and legal.** Biometric data is sensitive under India's DPDP Act. Need a consent record, a retention rule when a member leaves, and what happens to the template on the device on archive or deletion. (P1)
11. **Minors.** Date of birth is collected. Are under-18 members allowed? Do they need guardian consent, and can they use friends and community features? (P2)
12. **Duplicate resolution.** "Resolve duplicate registrations" is listed but not defined: merge rules, which history wins, what happens to coins, XP and payments on merge. (P2)
13. **Account deletion.** What exactly is erased versus retained, and who approves the request? Is the friend list, leaderboard history and group membership removed? Does deletion remove the fingerprint from the device? (P2)
14. **Staff login.** 2FA for Admin accounts? Since admins can record payments and adjust coins, this is a fraud risk. (P2)
15. **Member re-joining after archive.** Same Member ID and history, or a new identity? (P3)

## C. Attendance and biometric (P1/P2)
16. **Does the device you have actually support what the PRD assumes?** Device-side matching, event IDs, buffering and an exposed API vary by model. I see you have a ZKTeco ADMS server folder, so please confirm the exact model and firmware. This decides whether "check-in/check-out toggle" is done by the device or the backend. (P1)
17. **Entry vs. exit with a single reader.** The toggle assumes every member scans on both entry and exit. What happens when members forget to scan out (very common)? The 2.5 h auto-close handles it, but then time-based achievements and "excessive gym time" detection rely on guessed data. Is a second device at the exit planned? (P1)
18. **Auto-close rules.** Is the checkout time recorded as check-in + 2.5 h, or the moment the system closes it? Do auto-closed sessions count for streaks, XP and coins? Does a session crossing midnight belong to which day? (P1)
19. **What counts as a "visit" for streaks and XP?** Multiple visits a day: count once or each? Minimum duration to qualify? How are rest days handled in a streak (a "streak" of daily attendance is unrealistic; weekly streak or allowed gaps)? What is a missed day if the studio is closed on a holiday? (P1)
20. **Anti-abuse.** "Avoid rewarding excessive gym time" is a principle without a rule. Cap per day? Scan out and back in loops are flagged but what is the action? (P2)
21. **Member with no active membership.** Entry is allowed with an alert. Do they still earn XP, coins, streaks and leaderboard places? Do they appear in the virtual gym? (P1)
22. **Paused, suspended or archived members scanning.** Suspended is separate from expired but the behaviour for a scan isn't specified. (P2)
23. **Capacity.** Gym capacity is a setting. What happens at or above capacity: just a dashboard indicator, a display message, nothing? (P3)
24. **Time zone and operating hours.** Check-ins outside operating hours or on holidays: allowed, flagged? (P3)
25. **Staff attendance device.** Staff attendance is separate. Do staff use the same fingerprint device? How is a staff scan told apart from a member scan, and what about trainers who are also members? (P2)
26. **Session-based packages (personal training).** Does a PT session deduct on a gym scan, on trainer confirmation, or manually? There's no booking or scheduling anywhere in the PRD (see section H). (P1)

## D. Memberships and packages (P1/P2)
27. **Class booking and scheduling are absent.** No class timetable, bookings, waitlists, trainer availability or PT session scheduling. For a "full scale" studio app this is the biggest feature gap. Is it intentionally out of scope? (P1)
28. **Freeze/pause initiation.** Can members request a pause in the app or only admins? Max pause length, frequency and fees? (P2)
29. **Pricing for custom-duration packages.** Does the member buy a custom package or only admins assign it? (P2)
30. **Auto-renewal.** Online only manual renewal is implied. Is recurring/auto-debit billing (UPI AutoPay, card mandates) wanted? (P2)
31. **Refund impact on a subscription.** If a refund is recorded, what happens to the subscription: cancelled, shortened, unchanged? Also coins/XP earned from that membership. (P2)
32. **Cancellation rules.** Member self-cancel? Pro-rata? Cooling-off period? (P2)
33. **Compatibility rule conflicts.** Rules like "requires X" and "replaces Y" can contradict. Who validates configuration, and what happens to already-active subscriptions when a rule changes? (P2)
34. **Trial/guest/day-pass.** Not mentioned. Common for studios: free trial, drop-in, guest pass, referral. Is any of it in scope? (P2)
35. **Taxes.** "Taxes included in prices" but receipts show "applicable tax details". Is the studio GST registered? GST invoice format, SAC code, GSTIN, and whether invoice numbers need to follow a GST series. (P1 for billing)
36. **Receipt numbering.** "Predefined" format: please specify (e.g. financial-year prefix, reset yearly). (P3)

## E. Payments (P1/P2)
37. **Which payment gateway?** (Razorpay, PayU, Cashfree etc.) The choice affects refunds, webhooks and settlement reports. Gateway fees: absorbed by the studio or shown in revenue? (P1)
38. **Refund execution.** Refunds are recorded but done outside. For online payments, is there no gateway refund from the Admin Portal? Reconciliation will show mismatches between gateway and platform. (P2)
39. **Part payments and instalments.** Not supported? Partial payment of a package, dues or credit balances are common in studios. (P2)
40. **Offline payments with no second approval.** An admin can record any amount as successful and activate. Is there a daily cash reconciliation or edit/void rule? Can a payment record be edited or reversed, and how? (P2)
41. **Payment for merchandise** combined with membership in one checkout (cart)? (P3)
42. **Currency/discount codes.** "Offers" are mentioned for members, but there is no coupon/promo code mechanism defined. Are codes needed? (P2)

## F. Rewards, XP, coins (P1/P2)
43. **Default numbers don't exist.** No XP/coin values, level thresholds, or caps. Needed to judge economy balance. Coins never expire and are unbounded, so a coin-to-rupee value for merchandise needs to be planned so the studio doesn't give away stock. (P1)
44. **Coins for merchandise vs. refunds.** If a coin redemption is cancelled, coins return. If an admin deducts coins and balance goes negative, allowed? (P2)
45. **Coin and XP clawback.** If an attendance is corrected or an auto-closed session removed, are earned XP and coins reversed? Can a level go down? (P1)
46. **Digital items.** Are items one-time purchases per member, or can an item be limited-stock (global quantity)? "Exclusive and limited items" are mentioned. (P2)
47. **Item ownership after a member's removal or reset.** If XP is reset, do unlocked items remain? (P2)
48. **Level-based unlocks versus manual rewards.** Priority and visibility conflicts are covered, but "titles" and "effects" have no defined display location (profile, virtual gym?). (P3)

## G. Social and challenges (P2)
49. **Friend discovery vs. privacy.** "Search for gym members": can members find private profiles by name? By phone? Prevent harassment: block and report. (P2)
50. **Moderation.** Group names, group descriptions and profile photos are user-generated content with no moderation, and admins have no group management. How are abusive names handled? (P2)
51. **Group limits.** Max members, who can invite, leaving rules, group deletion. (P3)
52. **Challenge fairness.** Joining mid-way, members whose membership expires mid-challenge, ties, disputes, recalculation after attendance corrections. (P2)
53. **"Social interactions" and "milestone celebrations" on the virtual gym** are mentioned but never defined. Between which characters, triggered by whom, what interactions? (P2)

## H. Fitness journey and trainers (P2)
54. **Who enters body measurements?** The member, the trainer, or both? Trainers can see measurements but the PRD doesn't say they can record them. Source and approval? (P2)
55. **Trainer assignment with no workout/programme tools.** Trainers see "workout progress" and "training sessions", but Phase 1 has no workout tracking or session records. What does the trainer dashboard actually show at launch? (P1)
56. **Trainer visibility of attendance, goals and contacts** vs. the privacy rule "measurements private by default." Does the trainer override a member's privacy setting? Member consent needed? (P2)
57. **Nutrition consultations.** Sold as a package but no tracking, notes, or diet plans. Just a billing item? (P3)
58. **Before/after photos** are mentioned: are photos uploaded? If yes, storage and privacy need to be added. (P2)

## I. Merchandise (P2)
59. **Coin redemption vs. stock reservation.** When is stock reserved: on order, on payment, on pickup? Reservation expiry if the member doesn't collect (e.g. 7 days)? (P1 for design)
60. **Uncollected orders.** Auto-cancel and restock? Refund coins? (P2)
61. **Pickup verification.** Member shows an order number, or QR? (P3)
62. **Returns/exchanges** are recorded but with what policy? (P3)

## J. Notifications, reports, settings (P2/P3)
63. **Email provider and deliverability.** Receipts and verification depend on email. Is OTP via email enough for Indian users, or is SMS needed for OTP only? (P1, ties into item 7)
64. **Language.** App has a "Language" setting. Which languages at launch? (P3)
65. **Reports.** Retention, who can receive scheduled reports (non-staff emails?), and the definition of "active member" must be written down before building. (P2)
66. **Operating hours and holiday effects.** Do holidays pause memberships or extend expiry? (P2)
67. **Data retention, backups, audit log retention.** Deferred but needs a policy, esp. legal retention periods for financial records. (P2)
68. **Support.** "Help and support" has no definition: FAQ, contact details, ticket system? (P3)

## K. Virtual gym display (P2)
69. **Hardware and who sees it.** Single screen: what model/resolution, always on, running on what device (PC, TV stick)? (P2)
70. **Characters when there's a crowd.** Max characters visible, layout when occupancy exceeds the scene capacity. (P2)
71. **Privacy.** Characters show the member's character name or real name on a public screen? Members who hid presence: shown anonymously or not at all? The PRD says presence isn't exposed without permission, but the display exposes it to everyone in the gym. (P1)
72. **Invalid-membership message on a public screen.** "Relevant message" for expired members could embarrass them. Wording and visibility need design. (P2)
73. **Character art.** Who creates the 3D/2D assets (base characters, wardrobe, animations)? This is likely the largest cost and time item of the whole project. (P1)

## L. Contradictions and wording to tidy
- Section 1.2 says members' mobile dashboard excludes the virtual gym, but the "Milestone and social interactions" in 3.3 imply interaction between members and the display. Clarify whether the app can trigger anything on the display.
- 2.4 says leaderboards and "friends-only" rankings are configurable by member privacy, while 3.7 says admins configure leaderboard visibility. Who wins on conflict?
- 3.4 early renewal window is 5-10 days; the late-renewal choice is made per case by an admin. Is there a default?
- Roles table: Trainer "Manage attendance: relevant assigned-member information" is read-only? Same for memberships. Make the wording explicit (view vs. edit).
- "Groups" are created by members, yet "Group challenges" and "Admin-selected groups" require admins to select groups. Admins can't manage groups. Clarify how an admin picks a group.

---

## Suggested order for answering
1. **Round 1 (scope, blocks everything):** items 1, 2, 3, 5, 6, 16, 17, 27, 35, 37, 73.
2. **Round 2 (rules that shape data):** 7, 8, 10, 18, 19, 21, 26, 43, 45, 55, 59, 71.
3. **Round 3 (everything else):** the P2/P3 items, which I can propose sensible defaults for if you prefer.
