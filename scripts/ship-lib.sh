#!/usr/bin/env bash
# Finding a commit's reports on the ci-status branch (used by scripts/ship.sh; tested in tests/ship-lib.test.ts).
# Each report is read whole into a variable, never piped into a reader that stops early (`grep -q`, `head`): ship.sh runs with
# `pipefail`, and a report bigger than a pipe's buffer (the test report holds the logs of every part, about 100 KB) killed
# `git show` with SIGPIPE, so a report that was there read as missing and ship.sh waited forever (9 Dec).
# Needs H (the commit, sha7).

# the whole text of report <job> in ci-status commit <c> (no commit: nothing; `git show :path` would read the working tree)
report() { [ -n "$1" ] && git show "$1:reports/$2.json" 2>/dev/null; }
# the ci-status commit holding the report of <job> for commit H on <ref>, or nothing
rep() {
  local c r
  for c in $(git log origin/ci-status --format='%h %s' | grep "report: $1 $H" | awk '{print $1}'); do
    r=$(report "$c" "$1")
    if [[ "$r" == *"\"ref\": \"$2\""* ]]; then echo "$c"; return; fi
  done
}
# the status ("success", "failure", ...) of report <job> in ci-status commit <c>
status() {
  local r
  r=$(report "$1" "$2")
  [[ "$r" == *'"status": "'* ]] || return 0
  r=${r#*\"status\": \"}
  echo "${r%%\"*}"
}
