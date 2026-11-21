#!/bin/bash
# StayEg auth E2E test — real email verification + User ID/password flow
set -e
BASE="http://localhost:3000"
TS=$(date +%s)
EMAIL="e2e.auth.${TS}@stayeg-test.com"
USERNAME="e2etest${TS: -6}"
PASSWORD="TestPass123"

echo "=== 1. Credential route: username availability (should be available) ==="
curl -s "$BASE/api/auth/credential?check=username&value=$USERNAME" | head -c 200; echo

echo "=== 2. Send email OTP (action=send — Supabase real email) ==="
SEND=$(curl -s -X POST "$BASE/api/auth/email-otp" -H 'Content-Type: application/json' \
  -d "{\"action\":\"send\",\"email\":\"$EMAIL\"}")
echo "$SEND" | head -c 300; echo
DEMO_OTP=$(echo "$SEND" | python3 -c "import sys,json; print(json.load(sys.stdin).get('data',{}).get('demoOtp',''))" 2>/dev/null || true)

echo "=== 3. Verify OTP ==="
if [ -n "$DEMO_OTP" ]; then
  echo "Using demo OTP fallback: $DEMO_OTP"
  VERIFY=$(curl -s -X POST "$BASE/api/auth/email-otp" -H 'Content-Type: application/json' \
    -d "{\"action\":\"verify\",\"email\":\"$EMAIL\",\"otp\":\"$DEMO_OTP\"}")
else
  echo "REAL email delivered (no demoOtp). Cannot read the inbox in sandbox —"
  echo "testing verify endpoint responds correctly to a wrong code:"
  VERIFY=$(curl -s -X POST "$BASE/api/auth/email-otp" -H 'Content-Type: application/json' \
    -d "{\"action\":\"verify\",\"email\":\"$EMAIL\",\"otp\":\"000000\"}")
fi
echo "$VERIFY" | head -c 400; echo

SIGNUP_TOKEN=$(echo "$VERIFY" | python3 -c "import sys,json; print(json.load(sys.stdin).get('data',{}).get('signupToken',''))" 2>/dev/null || true)

if [ -n "$SIGNUP_TOKEN" ]; then
  echo "=== 4. Tenant signup with userId+password ==="
  SIGNUP=$(curl -s -X POST "$BASE/api/auth/tenant-signup" -H 'Content-Type: application/json' \
    -d "{\"signupToken\":\"$SIGNUP_TOKEN\",\"userId\":\"$USERNAME\",\"password\":\"$PASSWORD\",\"name\":\"E2E Tester\",\"city\":\"Bangalore\"}")
  echo "$SIGNUP" | head -c 400; echo
  echo "$SIGNUP" | python3 -c "
import sys,json
d=json.load(sys.stdin)
u=d.get('user',{})
print('signup user id:', u.get('id'), 'email:', u.get('email'), 'role:', u.get('role'))
print('TOKEN present:', bool(d.get('token')))
"

  echo "=== 5. PASSWORD LOGIN with username ==="
  curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
    -d "{\"identifier\":\"$USERNAME\",\"password\":\"$PASSWORD\"}" | python3 -c "
import sys,json
d=json.load(sys.stdin)
u=d.get('user') or {}
print('login via username OK:', bool(d.get('user')), '| user:', u.get('email'), '| role:', u.get('role'), '| username:', d.get('username'))
"

  echo "=== 6. PASSWORD LOGIN with email ==="
  curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
    -d "{\"identifier\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('login via email OK:', bool(d.get('user')))
"

  echo "=== 7. WRONG password (expect 401 INVALID_PASSWORD) ==="
  curl -s -o /tmp/wrong.json -w "http:%{http_code}\n" -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
    -d "{\"identifier\":\"$USERNAME\",\"password\":\"WrongPass999\"}"
  cat /tmp/wrong.json; echo

  echo "=== 8. Username availability now (expect taken) ==="
  curl -s "$BASE/api/auth/credential?check=username&value=$USERNAME" | head -c 200; echo

  echo "=== 9. Forgot password sends REAL recovery email ==="
  curl -s -X POST "$BASE/api/auth/forgot-password" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$EMAIL\"}" | head -c 300; echo

  echo "=== 10. Change password (auth session) ==="
  TOKEN=$(curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
    -d "{\"identifier\":\"$USERNAME\",\"password\":\"$PASSWORD\"}" | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))")
  curl -s -X POST "$BASE/api/auth/change-password" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    -d '{"currentPassword":"TestPass123","newPassword":"NewPass456"}' | head -c 200; echo

  echo "=== 11. Login with NEW password ==="
  curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
    -d "{\"identifier\":\"$USERNAME\",\"password\":\"NewPass456\"}" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('login with new password OK:', bool(d.get('user')))
"
else
  echo "=== Signup skipped (no signupToken — real email path; wrong-code response above is expected) ==="
fi
echo "DONE"
