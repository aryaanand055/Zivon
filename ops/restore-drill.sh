#!/usr/bin/env bash
# Monthly restore drill: restores a backup into a throwaway database and compares row counts with the live one.
# Usage: ADMIN_URL=postgresql://user@host:5432/postgres DATABASE_URL=<live> ops/restore-drill.sh backups/zivon-X.dump
set -euo pipefail
F="${1:?backup file}"; ADMIN="${ADMIN_URL:?set ADMIN_URL (connection to the postgres database)}"
TMP="zivon_restore_drill"
psql "$ADMIN" -qc "DROP DATABASE IF EXISTS $TMP" -c "CREATE DATABASE $TMP"
TMPURL="${ADMIN%/*}/$TMP"
pg_restore --no-owner --dbname="$TMPURL" "$F"
for t in person subscription payment attendance_session invoice raw_scan_event; do
  a=$(psql "$TMPURL" -tAc "SELECT count(*) FROM $t" 2>/dev/null || echo "n/a")
  b=$(psql "${DATABASE_URL:?}" -tAc "SELECT count(*) FROM $t" 2>/dev/null || echo "n/a")
  echo "$t: backup=$a live=$b"
done
psql "$ADMIN" -qc "DROP DATABASE $TMP"; echo "Restore drill finished."
