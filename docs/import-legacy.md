# Importing members from the old software

Input: the old software's "all details report" (.xls, really an HTML table). One row is one membership purchase with its payment.
Keep the file outside the repo. Reports go to `import-reports/` (git-ignored) and hold register IDs and row numbers only, never names or phones.

1. Back up first: `bash ops/backup.sh`.
2. Dry run (changes nothing, prints counts, writes a skipped-rows CSV):
   `pnpm --filter @zivon/api db:import-legacy -- --file "C:\path\all_details_report.xls"`
3. Look at the CSV, fix rows in the file if you like, then run again with `--apply`. Re-running is safe: members are matched by member code and phone, memberships by a fingerprint of the old row.

Rules: `MBR00042` becomes `ZIV-M-0042` and the member counter continues after the highest number. Default password is `ZIVON` + last 4 phone digits with a forced change.
Each old package name becomes an active package of the same name (price and duration taken from the most common row; check them in Packages).
Payments are recorded at the receipt date with no new GST invoice. Receiving less than the listed price is stored as a discount, so no false balances. Same phone + name + birthday under two IDs merges into the lower ID.
Bad dates are repaired: the date nearest the receipt date is kept and the other derived from the package's usual length (or "N months" in its name). A different person sharing a phone gets a placeholder phone 0000+register number, to be corrected in the app. Skipped and listed: exact duplicate rows, rows with no member, dates that cannot be repaired. Shared emails and device IDs are left blank on later members.
Biometric consent is not in the old data, so it stays empty.
