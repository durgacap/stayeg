#!/bin/bash
# StayEg v2.1 — Backend end-to-end verification suite
# Tests the complete owner-claim pipeline + tenant journey + security regressions
set -u
BASE="http://localhost:3000"
SK=$(grep "^SUPABASE_SERVICE_ROLE_KEY=" .env | cut -d= -f2)
SB="https://rgkbkdxfekslaygvjngm.supabase.co/rest/v1"
ADMIN_SECRET=$(grep ADMIN_SECRET /home/z/my-project/.env | cut -d= -f2)
PASS=0; FAIL=0

check() { # $1=name $2=expected $3=actual
  if [ "$2" = "$3" ]; then echo "  PASS: $1"; PASS=$((PASS+1));
  else echo "  FAIL: $1 (expected=$2 got=$3)"; FAIL=$((FAIL+1)); fi
}

echo "== 0. Server health =="
HTTP=$(curl -s -o /dev/null -w '%{http_code}' $BASE/)
check "server up" "200" "$HTTP"

echo "== 1. Owner claim → approve → dashboard pipeline =="
# pick a fresh UNVERIFIED listing that has NOT been claimed yet
DIRID=$(curl -s "$SB/pg_directory_imports?select=id,pg_name&is_pg_candidate=eq.true&directory_status=eq.UNVERIFIED&promoted_pg_id=eq.&limit=1" -H "apikey: $SK" -H "Authorization: Bearer $SK" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['id'])")
echo "  test listing: $DIRID"

CLAIM=$(curl -s -X POST "$BASE/api/pg-directory/claim" -H "Content-Type: application/json" \
  -d "{\"directoryId\":\"$DIRID\",\"ownerName\":\"Suresh Babu\",\"phone\":\"9123456780\",\"email\":\"suresh.owner.test@gmail.com\",\"role\":\"OWNER\",\"message\":\"unit test claim\"}")
CLAIMID=$(echo "$CLAIM" | python3 -c "import json,sys; print(json.load(sys.stdin).get('claimId',''))")
check "claim submitted" "True" "$([ -n "$CLAIMID" ] && echo True || echo False)"

APPROVE=$(curl -s -X PUT "$BASE/api/pg-directory/claim/admin" -H "x-admin-secret: $ADMIN_SECRET" -H "Content-Type: application/json" \
  -d "{\"claimId\":\"$CLAIMID\",\"action\":\"approve\",\"adminNote\":\"e2e test\"}")
PGID=$(echo "$APPROVE" | python3 -c "import json,sys; print(json.load(sys.stdin).get('promotedPgId',''))")
OWNERID=$(echo "$APPROVE" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('owner',{}).get('id',''))")
check "approve returned promotedPgId" "pgd-$DIRID" "$PGID"
echo "  owner: $OWNERID"

# directory row must be CLAIMED with correct claimed_by fields
DIRROW=$(curl -s "$SB/pg_directory_imports?select=directory_status,claimed_by_name,claimed_by_phone,dashboard_access_enabled,promoted_pg_id&id=eq.$DIRID" -H "apikey: $SK" -H "Authorization: Bearer $SK")
check "directory CLAIMED" "CLAIMED" "$(echo "$DIRROW" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['directory_status'])")"
check "claimed_by_name parsed from string ledger" "Suresh Babu" "$(echo "$DIRROW" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['claimed_by_name'])")"
check "claimed_by_phone" "9123456780" "$(echo "$DIRROW" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['claimed_by_phone'])")"
check "promoted_pg_id linked" "$PGID" "$(echo "$DIRROW" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['promoted_pg_id'])")"

# owner user role + approval
UROW=$(curl -s "$SB/users?select=id,name,role,is_approved&phone=eq.%2B919123456780" -H "apikey: $SK" -H "Authorization: Bearer $SK")
check "owner user role=OWNER" "OWNER" "$(echo "$UROW" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['role'])")"
check "owner user approved" "True" "$(echo "$UROW" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['is_approved'])")"

# rooms/beds seeded
ROOMS=$(curl -s "$SB/rooms?select=id,beds(bed_number)&pg_id=eq.$PGID" -H "apikey: $SK" -H "Authorization: Bearer $SK")
check "rooms seeded >=1" "True" "$(echo "$ROOMS" | python3 -c "import json,sys; d=json.load(sys.stdin); print(len(d)>=1)")"

echo "== 2. Owner login (phone OTP) + dashboard access =="
OTPRES=$(curl -s -X POST "$BASE/api/auth/phone-otp" -H "Content-Type: application/json" -d "{\"action\":\"send\",\"phone\":\"9123456780\"}")
OTP=$(echo "$OTPRES" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('demoOtp') or d.get('data',{}).get('demoOtp') or '')")
check "phone OTP issued" "True" "$([ -n "$OTP" ] && echo True || echo False)"

VRES=$(curl -s -X POST "$BASE/api/auth/phone-otp" -H "Content-Type: application/json" -d "{\"action\":\"verify\",\"phone\":\"9123456780\",\"otp\":\"$OTP\"}")
OTOKEN=$(echo "$VRES" | python3 -c "import json,sys; d=json.load(sys.stdin); print((d.get('data') or {}).get('token') or d.get('token') or '')")
check "owner logged in via OTP" "True" "$([ -n "$OTOKEN" ] && echo True || echo False)"

MYPGS=$(curl -s "$BASE/api/pgs?ownerId=$OWNERID" -H "Authorization: Bearer $OTOKEN")
check "owner sees claimed PG in dashboard" "True" "$(echo "$MYPGS" | python3 -c "import json,sys; d=json.load(sys.stdin); print(any(p['id']=='$PGID' for p in d))")"

PGEDIT=$(curl -s -X PUT "$BASE/api/pgs" -H "Authorization: Bearer $OTOKEN" -H "Content-Type: application/json" \
  -d "{\"id\":\"$PGID\",\"name\":\"SML PG FOR CO-LIVE (Managed by Owner)\",\"price\":9000}")
check "owner can edit own claimed PG" "9000" "$(echo "$PGEDIT" | python3 -c "import json,sys; print(json.load(sys.stdin).get('price'))")"

echo "== 3. Tenant journey: signup → login → explore → interest → book → cancel =="
# 3a. email OTP signup flow
TSIGN=$(curl -s -X POST "$BASE/api/auth/email-otp" -H "Content-Type: application/json" -d "{\"action\":\"send\",\"email\":\"tenant.e2e.test@gmail.com\"}")
TOTP=$(echo "$TSIGN" | python3 -c "import json,sys; d=json.load(sys.stdin); print((d.get('data') or {}).get('demoOtp') or d.get('demoOtp') or '')")
check "email OTP issued" "True" "$([ -n "$TOTP" ] && echo True || echo False)"

TVER=$(curl -s -X POST "$BASE/api/auth/email-otp" -H "Content-Type: application/json" -d "{\"action\":\"verify\",\"email\":\"tenant.e2e.test@gmail.com\",\"otp\":\"$TOTP\"}")
SIGNTOKEN=$(echo "$TVER" | python3 -c "import json,sys; d=json.load(sys.stdin); print((d.get('data') or {}).get('signupToken') or d.get('signupToken') or '')")
check "signupToken issued for new email" "True" "$([ -n "$SIGNTOKEN" ] && echo True || echo False)"

TSIGNUP=$(curl -s -X POST "$BASE/api/auth/tenant-signup" -H "Content-Type: application/json" \
  -d "{\"signupToken\":\"$SIGNTOKEN\",\"userId\":\"tenant_e2e_$RANDOM\",\"password\":\"StayEg@Test2026\",\"name\":\"E2E Tenant\",\"phone\":\"8887776665\",\"gender\":\"MALE\",\"city\":\"Bangalore\",\"occupation\":\"Engineer\"}")
TTOKEN=$(echo "$TSIGNUP" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('token') or '')")
TUID=$(echo "$TSIGNUP" | python3 -c "import json,sys; d=json.load(sys.stdin); print((d.get('user') or {}).get('id') or '')")
check "tenant signed up + auto-login" "True" "$([ -n "$TTOKEN" ] && echo True || echo False)"

# 3b. password login with SAME credentials (user ID + password persistence)
TLOGIN=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d "{\"identifier\":\"tenant.e2e.test@gmail.com\",\"password\":\"StayEg@Test2026\"}")
check "password login works" "True" "$([ -n "$(echo "$TLOGIN" | python3 -c "import json,sys; print(json.load(sys.stdin).get('token',''))")" ] && echo True || echo False)"

# 3c. explore directory (public)
DEXP=$(curl -s "$BASE/api/pg-directory?page=1&limit=6")
check "directory explore serves listings" "True" "$(echo "$DEXP" | python3 -c "import json,sys; d=json.load(sys.stdin); print(len(d.get('listings',[]))>0)")"

# 3d. express interest on claimed PG
INTEREST=$(curl -s -X POST "$BASE/api/pg-directory/interest" -H "Authorization: Bearer $TTOKEN" -H "Content-Type: application/json" \
  -d "{\"directoryId\":\"$DIRID\",\"type\":\"INTEREST\",\"name\":\"E2E Tenant\",\"phone\":\"8887776665\",\"moveInDate\":\"2026-12-01\",\"sharing\":\"TWO_SHARING\",\"message\":\"interested via e2e\"}")
check "interest recorded" "True" "$(echo "$INTEREST" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('ok',False) or d.get('id') is not None or d.get('duplicate',False))")"

# 3e. book a bed on the claimed (now bookable) PG
BEDID=$(curl -s "$SB/beds?select=id&room_id=like.room-$PGID-*&status=eq.AVAILABLE&order=id.asc&limit=1" -H "apikey: $SK" -H "Authorization: Bearer $SK" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d[0]['id'] if d else '')")
check "available bed found on claimed PG" "True" "$([ -n "$BEDID" ] && echo True || echo False)"

BOOK=$(curl -s -X POST "$BASE/api/bookings" -H "Authorization: Bearer $TTOKEN" -H "Content-Type: application/json" \
  -d "{\"pgId\":\"$PGID\",\"bedId\":\"$BEDID\",\"checkInDate\":\"2026-12-01\"}")
BOOKID=$(echo "$BOOK" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('id') or '')")
check "booking created" "True" "$([ -n "$BOOKID" ] && echo True || echo False)"

# 3f. cancel booking — THE PREVIOUSLY BROKEN CONTRACT (frontend sends {id})
CANCEL=$(curl -s -X PATCH "$BASE/api/bookings" -H "Authorization: Bearer $TTOKEN" -H "Content-Type: application/json" \
  -d "{\"id\":\"$BOOKID\",\"status\":\"CANCELLED\"}")
check "tenant cancel via {id} alias (was broken)" "CANCELLED" "$(echo "$CANCEL" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('status') or d.get('error',''))")"

BEDFREE=$(curl -s "$SB/beds?select=status&id=eq.$BEDID" -H "apikey: $SK" -H "Authorization: Bearer $SK")
check "bed freed after cancel" "AVAILABLE" "$(echo "$BEDFREE" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['status'])")"

echo "== 4. Security regression tests =="
# 4a. passwordless token minting (account takeover) must be dead
T4A=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/auth?email=tenant.verify.test@gmail.com")
check "GET /api/auth?email= no password → 401 (no token minted)" "401" "$T4A"
# 4b. ADMIN self-registration must be rejected
T4B=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/auth" -H "Content-Type: application/json" \
  -d "{\"name\":\"Hacker\",\"email\":\"hacker.e2e@gmail.com\",\"password\":\"AttackTest2026\",\"userId\":\"hacker_e2e\",\"role\":\"ADMIN\"}")
check "POST /api/auth role=ADMIN → 403" "403" "$T4B"
# 4c. KYC self-forgery via profile must be ignored
TPATCH=$(curl -s -X PUT "$BASE/api/profile" -H "Authorization: Bearer $TTOKEN" -H "Content-Type: application/json" \
  -d "{\"name\":\"E2E Tenant\",\"kycDoc\":\"{\\\"status\\\":\\\"VERIFIED\\\"}\"}")
KYCDOC=$(curl -s "$SB/users?select=kyc_doc&id=eq.$TUID" -H "apikey: $SK" -H "Authorization: Bearer $SK" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['kyc_doc'])")
check "profile kycDoc write rejected (null)" "None" "$KYCDOC"
# 4d. cross-owner edit must 403 (owner A edits owner B's PG)
OTHER=$(curl -s "$BASE/api/pgs?limit=1" | python3 -c "import json,sys; d=json.load(sys.stdin); p=[x for x in d if x.get('owner_id') and x['owner_id']!='$OWNERID']; print(p[0]['id'] if p else '')")
if [ -n "$OTHER" ]; then
  T4D=$(curl -s -o /dev/null -w '%{http_code}' -X PUT "$BASE/api/pgs" -H "Authorization: Bearer $OTOKEN" -H "Content-Type: application/json" \
    -d "{\"id\":\"$OTHER\",\"price\":1}")
  check "cross-owner PG edit → 403" "403" "$T4D"
fi
# 4e. tenant cannot create booking for another user
T4E=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/tenants" -H "Authorization: Bearer $TTOKEN" -H "Content-Type: application/json" \
  -d "{\"userId\":\"$TUID\",\"pgId\":\"$PGID\",\"bedId\":\"$BEDID\"}")
check "TENANT role POST /api/tenants → 403" "403" "$T4E"
# 4f. logout revokes token
curl -s -X POST "$BASE/api/auth/logout" -H "Authorization: Bearer $OTOKEN" > /dev/null
T4F=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/notifications" -H "Authorization: Bearer $OTOKEN")
check "logged-out token rejected (401)" "401" "$T4F"

echo ""
echo "==================================="
echo "RESULTS: PASS=$PASS FAIL=$FAIL"
echo "==================================="
