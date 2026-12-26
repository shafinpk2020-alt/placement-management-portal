#!/bin/bash
# End-to-end smoke test: student, recruiter and placement-cell journeys.
BASE=http://localhost:4000/api
PW=meskc@2026
pass=0; fail=0

check() { # check <label> <condition-output>
  if [ -n "$2" ] && [ "$2" != "null" ] && [ "$2" != "false" ] && [ "$2" != "0" ]; then
    echo "  ok   $1 -> $2"; pass=$((pass+1))
  else
    echo "  FAIL $1 (got: '$2')"; fail=$((fail+1))
  fi
}

login() { curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d "{\"email\":\"$1\",\"password\":\"$PW\"}" | jq -r '.token // empty'; }

echo "=== AUTH ==="
ADMIN=$(login placement@meskc.ac.in);      check "admin login"     "${ADMIN:0:12}"
REC=$(login hr@prodevinfo.com);            check "recruiter login" "${REC:0:12}"
# Pick a student who is not already placed and has a resume on file.
STU=""; STU_EMAIL=""
for n in $(seq 2 20); do
  T=$(login student$n@meskc.ac.in)
  [ -z "$T" ] && continue
  P=$(curl -s $BASE/students/me -H "Authorization: Bearer $T")
  if [ "$(echo "$P" | jq -r '.student.placed')" = "0" ] && [ "$(echo "$P" | jq -r '.student.resume_name')" != "null" ]; then
    STU=$T; STU_EMAIL=student$n@meskc.ac.in; break
  fi
done
check "student login ($STU_EMAIL)" "${STU:0:12}"

PENDING=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d "{\"email\":\"jobs@zenithanalytics.ai\",\"password\":\"$PW\"}" | jq -r '.error')
check "pending recruiter blocked" "$(echo "$PENDING" | grep -c awaiting)"

BADPW=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"student1@meskc.ac.in","password":"wrong"}' | jq -r '.error')
check "wrong password rejected" "$(echo "$BADPW" | grep -c incorrect)"

echo "=== STUDENT ==="
check "profile loads"   "$(curl -s $BASE/students/me -H "Authorization: Bearer $STU" | jq -r '.student.department')"
check "completeness"    "$(curl -s $BASE/students/me -H "Authorization: Bearer $STU" | jq -r '.completeness')"
check "dashboard stats" "$(curl -s $BASE/students/me/stats -H "Authorization: Bearer $STU" | jq -r '.open_drives')"

DRIVES=$(curl -s "$BASE/drives" -H "Authorization: Bearer $STU")
check "drives visible"     "$(echo "$DRIVES" | jq '.drives | length')"
check "eligibility ledger" "$(echo "$DRIVES" | jq -r '.drives[0].eligibility.checks | length')"
check "pending drive hidden from students" \
  "$(echo "$DRIVES" | jq '[.drives[] | select(.status=="pending")] | length == 0')"

ONLY=$(curl -s "$BASE/drives?eligible=true" -H "Authorization: Bearer $STU" | jq '[.drives[] | select(.eligibility.eligible==false)] | length == 0')
check "eligible filter works" "$ONLY"

echo "=== ELIGIBILITY GATE ==="
# Force a failing profile, confirm the server refuses the application.
curl -s -X PUT $BASE/students/me -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' \
  -d '{"cgpa":4.0,"backlogs_active":5,"department":"Malayalam"}' > /dev/null
OPEN_ID=$(curl -s "$BASE/drives" -H "Authorization: Bearer $STU" | jq -r '[.drives[]|select(.status=="open" and .my_status==null)][0].id')
BLOCK=$(curl -s -X POST $BASE/applications -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' \
  -d "{\"drive_id\":$OPEN_ID}" | jq -r '.error')
check "ineligible application blocked" "$(echo "$BLOCK" | grep -c 'do not meet')"

# Restore a qualifying profile and apply for real.
curl -s -X PUT $BASE/students/me -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' \
  -d '{"cgpa":8.7,"backlogs_active":0,"tenth_pct":88,"twelfth_pct":85,"department":"Computer Science","batch_year":2026}' > /dev/null
APPLY=$(curl -s -X POST $BASE/applications -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' \
  -d "{\"drive_id\":$OPEN_ID,\"cover_note\":\"Keen on this role.\"}")
APP_ID=$(echo "$APPLY" | jq -r '.id // empty')
check "eligible application accepted" "$APP_ID"

DUP=$(curl -s -X POST $BASE/applications -H "Authorization: Bearer $STU" -H 'Content-Type: application/json' \
  -d "{\"drive_id\":$OPEN_ID}" | jq -r '.error')
check "duplicate application blocked" "$(echo "$DUP" | grep -c already)"

echo "=== RECRUITER ==="
check "company loads" "$(curl -s $BASE/company/me -H "Authorization: Bearer $REC" | jq -r '.company.name')"
NEW=$(curl -s -X POST $BASE/drives -H "Authorization: Bearer $REC" -H 'Content-Type: application/json' \
  -d '{"title":"Test Automation Intern","role_type":"internship","stipend":15000,"min_cgpa":6,"max_backlogs":1,"rounds":"Screening,Interview","openings":3}')
NEW_ID=$(echo "$NEW" | jq -r '.drive.id')
check "drive created" "$NEW_ID"
check "new drive is pending" "$(echo "$NEW" | jq -r '.drive.status')"

check "own drives listed" "$(curl -s "$BASE/drives" -H "Authorization: Bearer $REC" | jq '.drives | length')"

FIRST_DRIVE=$(curl -s "$BASE/drives" -H "Authorization: Bearer $REC" | jq -r '[.drives[]|select(.status=="open" and .applicant_count>2)][0].id')
APPS=$(curl -s "$BASE/drives/$FIRST_DRIVE/applications" -H "Authorization: Bearer $REC")
check "applicant list" "$(echo "$APPS" | jq '.applications | length')"
TARGET=$(echo "$APPS" | jq -r '.applications[0].id')

MOVE=$(curl -s -X PATCH $BASE/applications/$TARGET/status -H "Authorization: Bearer $REC" -H 'Content-Type: application/json' \
  -d '{"status":"shortlisted","note":"Good academics."}' | jq -r '.message')
check "status change" "$MOVE"

SCHED=$(curl -s -X POST $BASE/applications/$TARGET/interview -H "Authorization: Bearer $REC" -H 'Content-Type: application/json' \
  -d '{"round_name":"Technical Interview","scheduled_at":"2026-09-01T10:00","mode":"campus","venue":"Seminar Hall"}' | jq -r '.message')
check "interview scheduled" "$SCHED"

A1=$(echo "$APPS" | jq -r '.applications[1].id'); A2=$(echo "$APPS" | jq -r '.applications[2].id')
IDS="[$A1,$A2]"
BULK=$(curl -s -X PATCH $BASE/applications/bulk/status -H "Authorization: Bearer $REC" -H 'Content-Type: application/json' \
  -d "{\"ids\":$IDS,\"status\":\"rejected\",\"note\":\"Not this time.\"}" | jq -r '.changed')
check "bulk action" "$BULK"

echo "=== ACCESS CONTROL ==="
OTHER=$(login careers@gtec.in)
X=$(curl -s "$BASE/drives/$FIRST_DRIVE/applications" -H "Authorization: Bearer $OTHER" | jq -r '.error')
check "cross-company access denied" "$(echo "$X" | grep -c 'another company')"
Y=$(curl -s "$BASE/admin/stats" -H "Authorization: Bearer $STU" | jq -r '.error')
check "student blocked from admin" "$(echo "$Y" | grep -c 'not available')"
Z=$(curl -s "$BASE/admin/stats" | jq -r '.error')
check "anonymous blocked" "$(echo "$Z" | grep -c 'Sign in')"

echo "=== PLACEMENT CELL ==="
S=$(curl -s $BASE/admin/stats -H "Authorization: Bearer $ADMIN")
check "stats: students"       "$(echo "$S" | jq -r '.students')"
check "stats: placement rate" "$(echo "$S" | jq -r '.placement_rate')"
check "analytics"             "$(curl -s $BASE/admin/analytics -H "Authorization: Bearer $ADMIN" | jq '.by_department | length')"
check "user list"             "$(curl -s "$BASE/admin/users?role=student" -H "Authorization: Bearer $ADMIN" | jq '.users | length')"

APPROVE=$(curl -s -X PATCH $BASE/admin/drives/$NEW_ID/approve -H "Authorization: Bearer $ADMIN" | jq -r '.notified')
check "drive approved + students notified" "$APPROVE"
check "approved drive now open" \
  "$(curl -s $BASE/drives/$NEW_ID -H "Authorization: Bearer $STU" | jq -r '.drive.status')"

PEND_ID=$(curl -s "$BASE/admin/users?status=pending" -H "Authorization: Bearer $ADMIN" | jq -r '.users[0].id')
check "recruiter approved" "$(curl -s -X PATCH $BASE/admin/users/$PEND_ID/status -H "Authorization: Bearer $ADMIN" \
  -H 'Content-Type: application/json' -d '{"status":"active"}' | jq -r '.message')"
check "approved recruiter can log in now" "$(login jobs@zenithanalytics.ai | head -c 10)"

check "CSV report" "$(curl -s $BASE/admin/report.csv -H "Authorization: Bearer $ADMIN" | head -1 | grep -c 'Roll No')"

echo "=== NOTIFICATIONS ==="
check "student notified" "$(curl -s $BASE/notifications -H "Authorization: Bearer $STU" | jq '.notifications | length')"
check "mark all read"    "$(curl -s -X POST $BASE/notifications/read-all -H "Authorization: Bearer $STU" | jq -r '.message')"

echo "=== WITHDRAW ==="
check "withdraw" "$(curl -s -X POST $BASE/applications/$APP_ID/withdraw -H "Authorization: Bearer $STU" | jq -r '.message')"

echo ""
echo "-------------------------------------"
echo "  passed: $pass   failed: $fail"
echo "-------------------------------------"
[ $fail -eq 0 ]
