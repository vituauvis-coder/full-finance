#!/usr/bin/env bash
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
APPLE="${MEU_MUNDO_APPLE_ROOT:-$HOME/Desktop/MeuMundoApple}"
SIM="${HOMOLOG_SIMULATOR:-iPhone 17}"

cd "$REPO"
npm run test:finance-write-phase7

node platform/scripts/homolog-v02-local-server.mjs &
SERVER_PID=$!
cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
  wait "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT

for i in {1..60}; do
  if curl -sf "http://127.0.0.1:3001/api/health" >/dev/null; then break; fi
  sleep 0.5
done
curl -sf "http://127.0.0.1:3001/api/health" >/dev/null

node platform/scripts/homolog-v02-security-checks.mjs

cd "$APPLE"
EVIDENCE_DIR="$REPO/docs/finance/homolog-v02-evidence-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$EVIDENCE_DIR"

xcodebuild test \
  -project MeuMundoApple.xcodeproj \
  -scheme MeuMundoApple \
  -destination "platform=iOS Simulator,name=${SIM}" \
  -only-testing:MeuMundoAppleUITests/FinanceV02HomologUITests \
  -only-testing:MeuMundoAppleTests/FinanceRemoteWritePolicyTests \
  -only-testing:MeuMundoAppleTests/FinanceRemoteMovementWriteServiceTests \
  -parallel-testing-enabled NO \
  -resultBundlePath "$EVIDENCE_DIR/MeuMundoApple.xcresult" \
  CODE_SIGNING_ALLOWED=NO

xcrun xcresulttool export attachments --legacy \
  --path "$EVIDENCE_DIR/MeuMundoApple.xcresult" \
  --output-path "$EVIDENCE_DIR/screenshots" 2>/dev/null || true

echo "[homolog-v02] evidence: $EVIDENCE_DIR"
echo "[homolog-v02] integrated run finished"