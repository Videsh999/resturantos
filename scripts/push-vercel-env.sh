#!/usr/bin/env bash
set -euo pipefail
SCOPE="${VERCEL_SCOPE:-videsh999s-projects}"
PROJECT="${VERCEL_PROJECT:-resturantos}"
ENV_FILE="${1:-.env.local}"
KEYS=(
  MONGODB_URI
  AUTH_SECRET
  WIFI_ENCRYPTION_KEY
  CREDENTIALS_ENCRYPTION_KEY
  CLOUDINARY_CLOUD_NAME
  CLOUDINARY_API_KEY
  CLOUDINARY_API_SECRET
  SUPER_ADMIN_EMAIL
  SUPER_ADMIN_PASSWORD
  MOAI_KITCHEN_ADMIN_RESTAURANT_SLUG
  MOAI_KITCHEN_ADMIN_EMAIL
  MOAI_KITCHEN_ADMIN_PASSWORD
  NATIVE_SOUTH_ADMIN_RESTAURANT_SLUG
  NATIVE_SOUTH_ADMIN_EMAIL
  NATIVE_SOUTH_ADMIN_PASSWORD
)

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi

get_val() {
  local key="$1"
  python3 - "$ENV_FILE" "$key" <<'PY'
import sys
from pathlib import Path
path, key = sys.argv[1], sys.argv[2]
for line in Path(path).read_text().splitlines():
    line=line.strip()
    if not line or line.startswith('#') or '=' not in line: continue
    k,v=line.split('=',1)
    if k==key:
        print(v.strip().strip('"').strip("'"), end='')
        break
PY
}

echo "Linking project $PROJECT (scope $SCOPE)..."
vercel link --yes --scope "$SCOPE" --project "$PROJECT"

for key in "${KEYS[@]}"; do
  val="$(get_val "$key")"
  if [[ -z "$val" ]]; then
    echo "skip $key (empty)"
    continue
  fi
  echo "upsert $key -> production,preview,development"
  # Remove existing silently if present, then add for all targets
  vercel env rm "$key" production --yes --scope "$SCOPE" >/dev/null 2>&1 || true
  vercel env rm "$key" preview --yes --scope "$SCOPE" >/dev/null 2>&1 || true
  vercel env rm "$key" development --yes --scope "$SCOPE" >/dev/null 2>&1 || true
  printf '%s' "$val" | vercel env add "$key" production --scope "$SCOPE" >/dev/null
  printf '%s' "$val" | vercel env add "$key" preview --scope "$SCOPE" >/dev/null
  printf '%s' "$val" | vercel env add "$key" development --scope "$SCOPE" >/dev/null
done

echo "Done. Redeploying production..."
vercel --scope "$SCOPE" --prod --yes
