# Data model (v1.0) — Zivon fitness studio platform

**Status:** Approved by Arya 2026-12-14. Based on PRD v1.1 and tech-stack.md (PostgreSQL, accessed via Prisma).
**Conventions:** every table has `id` (uuid), `created_at`, `updated_at`. Money is stored as integer **paise** (INR x 100). Times are UTC, shown in Asia/Kolkata. Nothing is hard-deleted: records are archived or reversed, and changes to important records go to `audit_log`.

## 1. People and access
| Table | Key fields | Notes |
|---|---|---|
| `person` | id, kind (member/staff), full_name, phone (unique), email (unique), dob, gender?, photo_url, emergency_contact, status (active/suspended/archived), archived_at | One row per human, so a staff member who also trains as a member isn't duplicated. Duplicates are blocked by unique phone and email. |
| `member` | person_id, member_code (unique, e.g. ZIV-M-0001), device_user_id (unique), profile_private, show_name_on_screen (default false), leaderboard_visible, attendance_visible_to_friends, measurements_visible_to_friends, guardian_name?, guardian_contact?, biometric_consent_at, biometric_consent_by (staff) | Rejoining reuses the same row (status back to active). |
| `staff` | person_id, role (admin/trainer), device_user_id (unique), active | |
| `credential` | person_id, password_hash, must_change_password, token_version, last_login_at | Bumping `token_version` invalidates all of a person's tokens. | Default password ZIVON+last4 phone, forced change. |
| `refresh_token` | person_id, token_hash, family_id, expires_at, revoked_at?, replaced_by?, user_agent | JWT auth (Arya's decision 2026-12-14): short-lived access JWT (15 min) plus a rotating refresh token stored hashed. Archive, suspension, logout and password change revoke the person's refresh tokens. |
| `otp_reset` | person_id, code_hash, expires_at, used_at | Email only. |
| `device_user_map` | device_user_id, person_id | May be merged into member/staff; kept explicit so a device ID is never reused. |

## 2. Attendance
| Table | Key fields | Notes |
|---|---|---|
| `device` | serial_number, name, last_seen_at | One device for phase 1. Whitelisted by serial. |
| `raw_scan_event` | device_id, device_user_id, scanned_at, verify_type (finger/face), raw_payload, event_key (unique), processed_at, process_result | Stored first, processed after. Unique `event_key` stops duplicate delivery. |
| `attendance_session` | person_id, check_in_at, check_out_at?, source (scan/manual/system_autoclose), flagged_reason? (off_hours/holiday/no_membership/suspended), reviewed_by?, reviewed_at?, review_note?, day (date), is_first_of_day, status (open/closed/voided), created_by? | Open session = person is in the gym. Auto-closed after max duration (default 2.5h). |
| `attendance_correction` | session_id, action (manual_in/manual_out/edit/delete), reason, staff_id, before_json, after_json | Each correction reverses and recalculates rewards. |

## 3. Memberships, payments, GST
| Table | Key fields | Notes |
|---|---|---|
| `package` | name, category (label only, e.g. gym/pt/other), price_paise (GST-inclusive), duration_days?, session_count?, consumes_session_on_visit (bool), requires_trainer (bool), gst_rate_bp? (null = studio default), benefits, status, is_custom | **Any package can be time-based, session-based, or both.** No PT-specific logic: PT is just a package with a trainer. Editing never touches existing subscriptions. |
| `package_rule` | package_id, rule_type (coexists/requires/excludes/replaces/after_expiry), other_package_id | Locked once any subscription depends on it. |
| `subscription` | person_id, package_id, status (pending/scheduled/active/expired/paused/cancelled/exhausted), start_date, end_date?, sessions_total?, sessions_used (derived from session_use), price_original_paise, discount_type?, discount_value?, price_final_paise, is_complimentary, paid_paise (derived), created_by | Snapshot of price and terms at purchase. |
| `subscription_event` | subscription_id, action, reason, staff_id, before_json, after_json | Activate, renew, extend, pause, cancel, change package, adjust expiry, add/deduct sessions. |
| `subscription.trainer_id` | nullable column on `subscription` | Set when the package requires a trainer. Decides which trainer sees which client. Replaces the separate PT assignment table. |
| `session_use` | subscription_id, used_on (date), source (scan/manual), staff_id?, voided_at? | Generic for every session-based subscription. Deducted on the first visit of the day when the package has `consumes_session_on_visit`, or manually by staff or the assigned trainer. **Unique on (subscription_id, used_on)** enforces max one per day. Reversed (voided) if attendance is corrected. |
| `payment` | subscription_id?, order_id?, amount_paise, method (cash/upi/card/bank/other), reference, received_at, recorded_by, status (recorded/voided), voided_reason?, voided_by? | Part payments are several rows. Subscription activates when sum >= 50% of final price. |
| `refund` | payment_id, amount_paise, reason, notes, issued_by (admin), issued_at | Any refund cancels the linked subscription. |
| `invoice` | payment_id, invoice_number (unique, ZIV-2026-27-00001), fy, seq, gstin, sac, gst_rate_bp, taxable_paise, cgst_paise, sgst_paise, total_paise, pdf_url, emailed_at | `invoice_counter(fy, last_seq)` row locked in the same transaction as insert, so numbers never skip or duplicate. |
| `invoice_counter` | fy (pk), last_seq | Resets each April. |

## 4. Rewards and gamification
| Table | Key fields | Notes |
|---|---|---|
| `reward_ledger` | person_id, kind (xp/coin), amount (signed), reason_code, source_type/source_id (attendance_session, milestone, challenge, order, manual), reverses_id?, created_by? | **Append-only.** XP, coins, level and totals are derived from this table (cache in `member_stats`). Corrections add reversing rows, so coin history is never erased. Admin may take balance below zero. |
| `member_stats` | person_id, xp_total, level, coin_balance, current_streak_weeks, longest_streak, visit_total | Cache, rebuildable from the ledger and attendance. Streaks are **calculated from attendance history plus studio holidays** (no separate weekly table): for each Monday-Sunday week, visits + freezes (max 2, a holiday uses one) must reach 5. A weekly job and every attendance correction recompute the cache. |
| `reward_rule` | code, xp, coins, config_json | Default rates from PRD 5.3, editable by admin. |
| `achievement`, `member_achievement` | code, name, rule_json; person_id, achieved_at | Permanent. |
| `challenge`, `challenge_entry` | name, rules_json, starts_at, ends_at, reward; challenge_id, person_id, joined_at, progress, completed_at | Join only before start. Details deferred. |

## 5. Character and stores
| Table | Key fields | Notes |
|---|---|---|
| `character` | person_id, base_model_id, appearance_json, entrance_animation_id, departure_animation_id, equipped_title_id?, equipped_effect_id? | |
| `catalog_item` | type (outfit/accessory/shoes/animation/effect/title/badge), name, model_asset_url (R2), coin_price, min_level?, stock_limit?, stock_sold, gating_rule_json? (e.g. 6-month streak), active | Limited global stock uses a locked counter. |
| `inventory_item` | person_id, catalog_item_id, acquired_at, source | |
| `store_purchase` | person_id, catalog_item_id, coins, ledger_id | |
| `product`, `product_variant` | name, description; sku, size/colour, price_paise, coin_price, stock | Stock history in `stock_movement(variant_id, delta, reason, order_id?)`. |
| `merch_order` | person_id, variant_id, qty, payment_kind (coins/money), coins?, payment_id?, status (created/preparing/ready/collected/cancelled), collected_by? | Stock reserved at payment. Cancelled coin order refunds coins via the ledger. |

## 6. Friends, notifications, settings, audit
| Table | Key fields | Notes |
|---|---|---|
| `friendship` | requester_id, addressee_id, status (pending/accepted/declined), unique pair | Search by name excludes private profiles. |
| `measurement` | person_id, measured_on, weight, height, body_fat, muscle_mass, chest, waist, hip, arm, thigh, entered_by | Member or assigned trainer. |
| `goal` | person_id, type, target, due | Monthly attendance goal, body goals. |
| `notification`, `notification_pref` | person_id, type, title, body, read_at, emailed_at; person_id, type, email_enabled | Email + in-site. |
| `email_outbox` | to, template, payload_json, status, attempts, sent_at | Retried by background jobs. |
| `announcement` | title, body, publish_from, publish_to | |
| `studio_setting` | key, value_json | Hours, holidays, capacity, max session length, scan cooldown, GSTIN, SAC, virtual-gym toggles. |
| `studio_holiday` | date, name | Consumes a streak freeze automatically. |
| `report_schedule` | report_code, cadence, recipients (admins only), filters_json | |
| `audit_log` | actor_id, action, entity_type, entity_id, before_json, after_json, ip, at | Kept permanently. |

## 7. Key rules the data model enforces
1. A device event is stored once (`event_key` unique) and is only processed once.
2. At most one open `attendance_session` per person (partial unique index where status = open).
3. Only the first session of a day carries rewards (`is_first_of_day`), and only with an active subscription.
4. At most one session used per subscription per day (unique index), for any package type.
5. Money rows are never edited; payments are voided, refunds are added, invoices are never renumbered.
6. XP and coins come from the append-only ledger, and streaks are recalculated from attendance history, so attendance corrections can reverse them.
7. Retention: financial and GST rows 8+ years, audit log forever, database backups 30 days.

## 8. Open points to confirm
Resolved by Arya (2026-12-14): one `person` table for members and staff; member code format ZIV-M-0001 accepted; existing members will be imported after the project is complete (not part of the build); GST is included in the package price; session-based must be generic across all packages.
GST (Arya, 2026-12-14): prices are GST-inclusive; default rate 18% stored in `studio_setting` (`gst_rate_default_bp` = 1800 basis points), configurable by admin, with an optional per-package override (`package.gst_rate_bp`, null = use default). The rate used is copied onto each `invoice` so old invoices never change when settings change. CGST and SGST are each half of the tax.
Still open for the data model: nothing blocking.
