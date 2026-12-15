#!/usr/bin/env bash
# Nightly Postgres backup. Usage: DATABASE_URL=... BACKUP_DIR=./backups ops/backup.sh
# Keeps 30 days. If R2_BUCKET and the aws CLI are set up (R2 endpoint in AWS_ENDPOINT_URL), also uploads.
set -euo pipefail
DIR="${BACKUP_DIR:-./backups}"; mkdir -p "$DIR"
F="$DIR/zivon-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --file="$F" "${DATABASE_URL:?set DATABASE_URL}"
echo "wrote $F ($(du -h "$F" | cut -f1))"
if [ -n "${R2_BUCKET:-}" ]; then aws s3 cp "$F" "s3://$R2_BUCKET/db/$(basename "$F")" && echo "uploaded to R2"; fi
find "$DIR" -name 'zivon-*.dump' -mtime +30 -delete
