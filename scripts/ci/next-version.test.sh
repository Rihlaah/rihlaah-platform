#!/usr/bin/env bash
# Tests for next-version.sh (Trello #596). The same file in every repo.
# Run from the repo root: bash scripts/ci/next-version.test.sh
# Every case builds throwaway git repos under mktemp -d; nothing touches
# the real repository, its tags or its config.
set -euo pipefail

SCRIPT_UNDER_TEST="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/next-version.sh"
SANDBOX_ROOT="$(mktemp -d)"
trap 'rm -rf "$SANDBOX_ROOT"' EXIT

export TAG_PREFIX="app-v"
unset CONTRACT_RETIRE_RULE # a repo that switches the rule off runs the same tests
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
export GIT_AUTHOR_NAME="Test Author" GIT_AUTHOR_EMAIL="author@example.com"
export GIT_COMMITTER_NAME="Test Author" GIT_COMMITTER_EMAIL="author@example.com"
CURRENT_CASE=""

# --------------------------------------------------------------------- helpers

fail_test() {
  echo "FAIL ${CURRENT_CASE}: $1" >&2
  exit 1
}

assert_eq() {
  local expected="$1" actual="$2" label="$3"
  [ "$expected" = "$actual" ] || fail_test "$label: expected '$expected', got '$actual'"
}

assert_contains() {
  local haystack="$1" needle="$2" label="$3"
  [[ "$haystack" == *"$needle"* ]] || fail_test "$label: '$needle' not in output: $haystack"
}

assert_fails() {
  if "$@" > /dev/null 2>&1; then
    fail_test "expected failure: $*"
  fi
}

run_script() {
  bash "$SCRIPT_UNDER_TEST" "$@"
}

output_of_failing_run() {
  local output
  if output="$(run_script "$@" 2>&1)"; then
    fail_test "expected '$*' to fail, got: $output"
  fi
  echo "$output"
}

next_field() {
  run_script next | grep "^$1=" | cut -d= -f2-
}

# Fresh work repo (cwd) + bare origin, package.json at the given version.
enter_new_repo() {
  local sandbox
  sandbox="$(mktemp -d "$SANDBOX_ROOT/repo.XXXXXX")"
  mkdir -p "$sandbox/work"
  git init -q --bare "$sandbox/origin.git"
  cd "$sandbox/work"
  git init -q -b main
  git remote add origin "$sandbox/origin.git"
  write_package_json "${1:-1.0.0}"
  git add package.json
  git commit -q -m "chore: initial commit"
}

write_package_json() {
  printf '{\n  "name": "demo",\n  "version": "%s",\n  "private": true\n}\n' "$1" > package.json
}

commit_empty() {
  git commit -q --allow-empty -m "$1" ${2:+-m "$2"}
}

commit_version_bump() {
  run_script set-version "$1" > /dev/null
  git commit -q -am "release: $1"
}

commit_file() {
  echo "$1" > "$1"
  git add "$1"
  git commit -q -m "$2"
}

# Merges develop into staging and tags the result as a release candidate.
promote_to_staging() {
  git checkout -q staging
  git merge -q --no-ff -m "Merge branch 'develop' into staging" develop
  git tag -a "$1" -m "Release candidate"
}

# 1.0.0 is final on main; develop carries a breaking change bumped to 2.0.0.
enter_repo_with_breaking_change() {
  enter_new_repo 1.0.0
  git tag -a app-v1.0.0 -m "Release 1.0.0"
  git branch staging
  git checkout -q -b develop
  commit_file breaking.txt "feat!: remove v1 endpoints"
  commit_version_bump 2.0.0
}

enter_squash_promoted_repo() {
  enter_repo_with_breaking_change
  promote_to_staging app-v2.0.0-rc.1
  git checkout -q main
  git merge -q --squash staging > /dev/null
  git commit -q -m "release: promote staging to main"
  git tag -a app-v2.0.0 -m "Release 2.0.0"
  git checkout -q develop
}

# Releases only what the staging branch holds, while develop is further.
release_partly_as() {
  git checkout -q staging
  commit_version_bump "$1"
  git tag -a "app-v$1" -m "Release $1"
  git checkout -q develop
}

# "label subject" per first-parent commit, oldest first; "-" without dev tag.
dev_labels() {
  local commit label
  for commit in $(git rev-list --first-parent --reverse HEAD); do
    label="$(git tag --points-at "$commit" --list 'app-v*-dev.*' | paste -sd, -)"
    echo "${label:--} $(git log -1 --format=%s "$commit")"
  done
}

remote_dev_tags() {
  git ls-remote --tags origin 'app-v*-dev.*' | sed 's|^\([^[:space:]]*\).*refs/tags/|\1 |' | sort
}

local_dev_tags() {
  git tag --list 'app-v*-dev.*' --format='%(objectname) %(refname:strip=2)' | sort
}

tag_dev() {
  run_script tag-dev > /dev/null 2>&1 || fail_test "tag-dev failed at '$(git log -1 --format=%s)'"
  run_script dev-label 2> /dev/null
}

# 2.1.0 is final; develop is at the file version given (default: not bumped).
enter_develop_after_final() {
  enter_new_repo 2.1.0
  git tag -a app-v2.1.0 -m "Release 2.1.0"
  git push -q origin app-v2.1.0
  git checkout -q -b develop
}

# A second checkout of the same remote, as another workflow run would have.
clone_as() {
  git push -q origin HEAD:refs/heads/develop
  git clone -q --branch develop "$(git remote get-url origin)" "../$1"
}

# Refuses the first $1 tag pushes and logs every attempt.
refuse_first_pushes() {
  local hook
  hook="$(git remote get-url origin)/hooks/pre-receive"
  # shellcheck disable=SC2016 # expands inside the hook
  printf '#!/bin/sh\necho try >> attempts.log\n[ "$(wc -l < attempts.log)" -gt %s ]\n' "$1" > "$hook"
  chmod +x "$hook"
}

push_attempts() {
  wc -l < "$(git remote get-url origin)/attempts.log" | tr -d ' '
}

assert_plan() {
  assert_eq "$1" "$(next_field last_final)" "last_final"
  assert_eq "$2" "$(next_field level)" "level"
  assert_eq "$3" "$(next_field next)" "next"
}

# ----------------------------------------------------------------------- cases

case_file_version_reads_all_three_files() {
  enter_new_repo 1.2.3
  assert_eq "1.2.3" "$(run_script file-version)" "package.json"
  printf '{\n  "version": "2.0.0",\n  "tasks": {}\n}\n' > deno.json
  assert_eq "2.0.0" "$(run_script file-version)" "deno.json wins over package.json"
  printf 'name: demo\nversion: 3.4.5+17\n' > pubspec.yaml
  assert_eq "3.4.5" "$(run_script file-version)" "pubspec.yaml wins, +N stripped"
  printf 'name: demo\nversion: 3.4\n' > pubspec.yaml
  assert_fails run_script file-version
  rm -f pubspec.yaml deno.json package.json
  assert_fails run_script file-version
}

case_set_version_keeps_build_number_in_pubspec() {
  enter_new_repo
  printf 'name: demo\nversion: 3.4.5+17\nflutter:\n  sdk: flutter\n' > pubspec.yaml
  assert_eq "version: 3.5.0+17" "$(run_script set-version 3.5.0)" "printed line"
  assert_eq "3.5.0" "$(run_script file-version)" "re-read"
  assert_fails run_script set-version 3.5
}

case_set_version_changes_one_json_line() {
  enter_new_repo
  printf '{\n  "name": "demo",\n  "engines": {\n    "version": "9.9.9"\n  },\n  "version": "1.2.3",\n  "private": true\n}\n' > package.json
  cp package.json before.json
  run_script set-version 1.3.0 > /dev/null
  assert_eq "1.3.0" "$(run_script file-version)" "top-level version"
  assert_eq "2" "$(diff before.json package.json | grep -c '^[<>]' || true)" "changed lines"
  assert_contains "$(cat package.json)" '"version": "9.9.9"' "nested version untouched"
}

case_next_without_final_tag_uses_file_version() {
  enter_new_repo 0.3.0
  commit_empty "feat: something new"
  assert_eq "" "$(next_field last_final)" "last_final"
  assert_eq "minor" "$(next_field level)" "level"
  assert_eq "0.3.0" "$(next_field next)" "next"
}

assert_level_after_commit() {
  local expected_level="$1" expected_next="$2" subject="$3" body="${4:-}"
  enter_new_repo 1.2.0
  git tag -a app-v1.2.0 -m "Release 1.2.0"
  commit_empty "fix: earlier fix"
  commit_empty "$subject" "$body"
  assert_eq "1.2.0" "$(next_field last_final)" "last_final for '$subject'"
  assert_eq "$expected_level" "$(next_field level)" "level for '$subject'"
  assert_eq "$expected_next" "$(next_field next)" "next for '$subject'"
}

case_next_bump_levels() {
  assert_level_after_commit patch 1.2.1 "fix: handle empty input"
  assert_level_after_commit minor 1.3.0 "feat: add seat map"
  assert_level_after_commit minor 1.3.0 "feat(booking): add seat map"
  assert_level_after_commit major 2.0.0 "feat!: remove v1 endpoints"
  assert_level_after_commit major 2.0.0 "refactor(scope)!: rename tables"
  assert_level_after_commit major 2.0.0 "fix: drop column" "Details.

BREAKING CHANGE: the column is gone"
  assert_level_after_commit major 2.0.0 "fix: drop column" "BREAKING-CHANGE: the column is gone"
  assert_level_after_commit patch 1.2.1 "chore(deps-dev): Bump x from 1 to 2"
  assert_level_after_commit patch 1.2.1 "refactor(contracts)!: retire app contract v0"
  assert_level_after_commit major 2.0.0 "refactor(contracts)!: rename app contract tables"
}

case_next_contract_retire_rule_can_be_switched_off() {
  enter_new_repo 1.2.0
  git tag -a app-v1.2.0 -m "Release 1.2.0"
  commit_empty "refactor(contracts)!: retire app contract v0"
  assert_plan 1.2.0 patch 1.2.1
  export CONTRACT_RETIRE_RULE=off
  assert_plan 1.2.0 major 2.0.0
  export CONTRACT_RETIRE_RULE=no
  assert_contains "$(output_of_failing_run next)" "must be on or off" "typo is refused"
}

case_next_skips_release_and_merge_subjects() {
  enter_new_repo 1.2.0
  git tag -a app-v1.2.0 -m "Release 1.2.0"
  commit_empty "release: 1.2.0"
  commit_empty "Merge branch 'develop' into staging"
  assert_eq "none" "$(next_field level)" "level"
  assert_eq "1.2.0" "$(next_field next)" "next"
}

case_next_counts_commits_inside_merges() {
  enter_new_repo 1.2.0
  git tag -a app-v1.2.0 -m "Release 1.2.0"
  git checkout -q -b topic
  commit_empty "feat: work on a topic branch"
  git checkout -q main
  git merge -q --no-ff -m "Merge branch 'topic'" topic
  assert_eq "minor" "$(next_field level)" "level"
  assert_eq "1.3.0" "$(next_field next)" "next"
}

case_next_after_squash_promotion_skips_released_rc() {
  enter_squash_promoted_repo
  assert_plan 2.0.0 none 2.0.0
  commit_empty "chore: tidy up"
  assert_plan 2.0.0 patch 2.0.1
}

case_next_counts_rc_replaced_by_hotfix_final() {
  enter_new_repo 1.0.0
  git tag -a app-v1.0.0 -m "Release 1.0.0"
  git branch staging
  git checkout -q -b develop
  commit_file feature.txt "feat: add seat map"
  promote_to_staging app-v1.0.1-rc.1
  git checkout -q main
  commit_version_bump 1.0.1
  git tag -a app-v1.0.1 -m "Release 1.0.1"
  git checkout -q develop
  assert_plan 1.0.1 minor 1.1.0
}

case_next_counts_rc_newer_than_the_released_one() {
  enter_squash_promoted_repo
  commit_file feature.txt "feat: add seat map"
  promote_to_staging app-v2.0.0-rc.2
  assert_plan 2.0.0 minor 2.1.0
  git checkout -q develop
  assert_plan 2.0.0 minor 2.1.0
}

case_next_counts_rc_without_final() {
  enter_repo_with_breaking_change
  promote_to_staging app-v2.0.0-rc.1
  git checkout -q develop
  assert_plan 1.0.0 major 2.0.0
}

case_next_after_merge_promotion() {
  enter_repo_with_breaking_change
  promote_to_staging app-v2.0.0-rc.1
  git checkout -q main
  git merge -q --no-ff -m "Merge branch 'staging'" staging
  git tag -a app-v2.0.0 -m "Release 2.0.0"
  git checkout -q develop
  assert_plan 2.0.0 none 2.0.0
  commit_empty "chore: tidy up"
  assert_plan 2.0.0 patch 2.0.1
}

case_next_fails_when_a_tag_is_unreadable() {
  enter_squash_promoted_repo
  echo "1234567890123456789012345678901234567890" > .git/refs/tags/app-v2.0.0-rc.1
  assert_fails run_script next
  assert_fails run_script guard-staging
}

case_next_fails_when_history_is_unreadable() {
  enter_squash_promoted_repo
  commit_empty "feat: add seat map"
  local lost_commit
  lost_commit="$(git rev-parse HEAD)"
  commit_empty "chore: tidy up"
  rm -f ".git/objects/${lost_commit:0:2}/${lost_commit:2}"
  assert_fails run_script next
  assert_fails run_script guard-staging
}

case_guard_staging_after_squash_promotion() {
  enter_squash_promoted_repo
  commit_empty "chore: tidy up"
  assert_contains "$(output_of_failing_run guard-staging)" 'release: 2.0.1' "2.0.0 is too low"
  commit_version_bump 2.0.1
  run_script guard-staging > /dev/null || fail_test "guard-staging should pass at 2.0.1"
}

case_last_final_ignores_other_tags() {
  enter_new_repo
  assert_eq "" "$(run_script last-final)" "no tags"
  local tag
  for tag in app-v1.2.0-rc.3 v1.0-booking-complete pre-booking-module other-v9.0.0 app-v1.9.0 app-v1.10.0 app-v2.0.0-rc.1 app-v3.0; do
    git tag "$tag"
  done
  assert_eq "1.10.0" "$(run_script last-final)" "highest final"
  assert_eq "9.0.0" "$(run_script last-final --prefix other-v)" "--prefix overrides TAG_PREFIX"
}

case_guard_staging() {
  enter_new_repo 1.2.0
  git tag -a app-v1.2.0 -m "Release 1.2.0"
  commit_empty "feat: add seat map"
  local output
  output="$(output_of_failing_run guard-staging)"
  assert_contains "$output" "::error::" "annotation"
  assert_contains "$output" 'release: 1.3.0' "points at the bump PR"
  commit_version_bump 1.3.0
  run_script guard-staging > /dev/null || fail_test "guard-staging should pass at 1.3.0"
  commit_version_bump 1.4.0
  run_script guard-staging > /dev/null || fail_test "guard-staging should pass above next"
}

case_tag_rc() {
  enter_new_repo 1.3.0
  assert_contains "$(run_script tag-rc 2>&1)" "Tagged app-v1.3.0-rc.1" "first rc"
  assert_contains "$(run_script tag-rc 2>&1)" "skipping" "same HEAD"
  assert_eq "1" "$(git tag --list 'app-v1.3.0-rc.*' | wc -l | tr -d ' ')" "no duplicate rc"
  commit_empty "fix: staging follow-up"
  assert_contains "$(run_script tag-rc 2>&1)" "Tagged app-v1.3.0-rc.2" "second rc"
  local remote_tags
  remote_tags="$(git ls-remote --tags origin)"
  assert_contains "$remote_tags" "refs/tags/app-v1.3.0-rc.1" "rc.1 pushed"
  assert_contains "$remote_tags" "refs/tags/app-v1.3.0-rc.2" "rc.2 pushed"
}

# "Highest + 1" equals the former "count + 1" as long as no tag was deleted.
case_tag_rc_equals_count_plus_one_without_deleted_tags() {
  enter_new_repo 1.3.0
  local existing_count
  for existing_count in 0 1 2 3 4 5 6 7 8 9 10 11; do
    commit_empty "fix: candidate after $existing_count"
    assert_eq "$existing_count" "$(git tag --list 'app-v1.3.0-rc.*' | wc -l | tr -d ' ')" "existing tags"
    assert_contains "$(run_script tag-rc 2>&1)" "::notice::Tagged app-v1.3.0-rc.$((existing_count + 1))" "count + 1"
  done
}

case_tag_rc_never_reuses_a_number_after_a_deleted_tag() {
  enter_new_repo 1.3.0
  local round
  for round in 1 2 3; do
    commit_empty "fix: candidate $round"
    run_script tag-rc > /dev/null 2>&1
  done
  git tag -d app-v1.3.0-rc.1 > /dev/null
  commit_empty "fix: candidate 4"
  assert_contains "$(run_script tag-rc 2>&1)" "::notice::Tagged app-v1.3.0-rc.4" "highest + 1"
}

case_guard_main() {
  enter_new_repo 1.3.0
  assert_contains "$(run_script guard-main)" "will be the first" "no tag yet"
  git tag -a app-v1.3.0 -m "Release 1.3.0"
  assert_contains "$(run_script guard-main)" "already released as app-v1.3.0" "HEAD tagged"
  commit_empty "fix: no version bump"
  assert_contains "$(output_of_failing_run guard-main)" "must be higher than the last release app-v1.3.0" "equal"
  run_script set-version 1.2.9 > /dev/null
  assert_fails run_script guard-main
  run_script set-version 1.4.0 > /dev/null
  run_script guard-main > /dev/null || fail_test "guard-main should pass at 1.4.0"
}

case_tag_final() {
  enter_new_repo 1.3.0
  assert_contains "$(run_script tag-final 2>&1)" "Tagged app-v1.3.0" "created"
  assert_contains "$(git ls-remote --tags origin)" "refs/tags/app-v1.3.0" "pushed"
  assert_eq "tag" "$(git cat-file -t app-v1.3.0)" "annotated"
  assert_contains "$(run_script tag-final 2>&1)" "skipping" "re-run"
  commit_empty "fix: forgot the bump"
  assert_contains "$(output_of_failing_run tag-final)" "already exists on another commit" "elsewhere"
}

case_warn_not_merge() {
  enter_new_repo
  commit_empty "feat: plain commit"
  assert_contains "$(run_script warn-not-merge)" "::warning::" "plain commit warns"
  commit_empty "hotfix: urgent repair"
  assert_eq "" "$(run_script warn-not-merge)" "hotfix is silent"
  git checkout -q -b topic
  commit_empty "fix: on topic"
  git checkout -q main
  git merge -q --no-ff -m "Merge branch 'topic'" topic
  assert_eq "" "$(run_script warn-not-merge)" "merge is silent"
}

case_tag_dev_first_run_tags_head_only() {
  enter_develop_after_final
  commit_version_bump 2.2.0
  commit_empty "feat: earlier work"
  commit_empty "chore!: number the backend 3.0.0"
  assert_eq "3.0.0-dev.1" "$(tag_dev)" "base is next when the file is behind"
  assert_eq "1" "$(git tag --list 'app-v*-dev.*' | wc -l | tr -d ' ')" "history is not numbered"
  assert_eq "commit" "$(git cat-file -t app-v3.0.0-dev.1)" "lightweight"
  assert_eq "$(local_dev_tags)" "$(remote_dev_tags)" "pushed"
}

case_tag_dev_first_run_without_final_uses_the_file() {
  enter_new_repo 0.3.0
  assert_eq "0.3.0-dev.1" "$(tag_dev)" "label"
}

case_tag_dev_continues_after_the_bot_bump() {
  enter_develop_after_final
  commit_empty "chore!: number the backend 3.0.0"
  assert_eq "3.0.0-dev.1" "$(tag_dev)" "before the bump"
  commit_version_bump 3.0.0
  assert_eq "3.0.0-dev.2" "$(tag_dev)" "bump merged"
}

case_tag_dev_uses_a_file_version_above_next() {
  enter_develop_after_final
  commit_version_bump 4.0.0
  commit_empty "fix: small repair"
  assert_eq "4.0.0-dev.1" "$(tag_dev)" "file wins"
}

case_tag_dev_restarts_after_a_final_release() {
  enter_develop_after_final
  commit_version_bump 3.0.0
  assert_eq "3.0.0-dev.1" "$(tag_dev)" "before the release"
  git tag -a app-v3.0.0 -m "Release 3.0.0"
  assert_eq "3.0.0-dev.1" "$(tag_dev)" "same commit keeps its label"
  commit_empty "Merge branch 'main' into develop"
  assert_eq "3.0.1-dev.1" "$(tag_dev)" "nothing new counted"
  commit_empty "feat: add seat map"
  assert_eq "3.1.0-dev.1" "$(tag_dev)" "first feature"
}

# Main catches up with part of develop: the number of unreleased commits drops,
# so counting them would hand out 3.1.0-dev.40 a second time.
case_tag_dev_never_repeats_a_number_after_a_partial_release() {
  enter_new_repo 3.0.0
  git tag -a app-v3.0.0 -m "Release 3.0.0"
  git checkout -q -b develop
  assert_eq "3.0.1-dev.1" "$(tag_dev)" "nothing unreleased"
  commit_empty "fix: the part staging already has"
  git branch staging
  commit_empty "feat: add seat map"
  local round
  for round in $(seq 3 40); do commit_empty "fix: follow-up $round"; done
  assert_eq "3.1.0-dev.40" "$(tag_dev)" "fortieth"
  assert_eq "40" "$(git rev-list --count app-v3.0.0..HEAD)" "commit count before"
  release_partly_as 3.0.1
  commit_empty "fix: the merge after the release"
  assert_plan 3.0.1 minor 3.1.0
  assert_eq "40" "$(git rev-list --count app-v3.0.1..HEAD)" "a commit count says 40 again"
  assert_eq "3.1.0-dev.41" "$(tag_dev)" "the tags say 41"
}

case_tag_dev_after_a_hotfix_on_main() {
  enter_develop_after_final
  commit_empty "fix: small repair"
  assert_eq "2.1.1-dev.1" "$(tag_dev)" "before the hotfix"
  git checkout -q main
  commit_version_bump 2.1.1
  git tag -a app-v2.1.1 -m "Release 2.1.1"
  git checkout -q develop
  commit_empty "fix: another repair"
  assert_eq "2.1.2-dev.1" "$(tag_dev)" "the base moves"
  commit_empty "fix: a third repair"
  assert_eq "2.1.2-dev.2" "$(tag_dev)" "existing tags count"
}

case_tag_dev_rerun_keeps_the_label() {
  enter_develop_after_final
  commit_empty "fix: small repair"
  assert_eq "2.1.1-dev.1" "$(tag_dev)" "first run"
  local before
  before="$(remote_dev_tags)"
  assert_contains "$(run_script tag-dev)" "already carries app-v2.1.1-dev.1" "re-run"
  git tag -a app-v2.1.1 -m "Release 2.1.1"
  assert_eq "2.1.1-dev.1" "$(tag_dev)" "re-run after the base changed"
  assert_eq "$before" "$(remote_dev_tags)" "no new tag"
}

case_tag_dev_numbers_skipped_first_parent_commits_in_order() {
  enter_develop_after_final
  commit_empty "fix: tagged"
  tag_dev > /dev/null
  commit_empty "docs: skipped by the path filter"
  git checkout -q -b topic
  commit_empty "fix: inside a topic branch"
  git checkout -q develop
  commit_empty "fix: skipped too"
  git merge -q --no-ff -m "Merge branch 'topic'" topic
  assert_eq "2.1.1-dev.4" "$(tag_dev)" "HEAD"
  assert_eq "- chore: initial commit
app-v2.1.1-dev.1 fix: tagged
app-v2.1.1-dev.2 docs: skipped by the path filter
app-v2.1.1-dev.3 fix: skipped too
app-v2.1.1-dev.4 Merge branch 'topic'" "$(dev_labels)" "merge order"
  assert_eq "" "$(git tag --points-at topic)" "topic commits get no number"
}

case_tag_dev_numbers_continue_past_nine() {
  enter_develop_after_final
  git tag app-v2.1.1-dev.9
  git tag app-v2.1.1-dev.10
  commit_empty "fix: small repair"
  assert_eq "2.1.1-dev.11" "$(tag_dev)" "numeric, not alphabetic"
}

case_tag_dev_ignores_other_tags() {
  enter_develop_after_final
  commit_empty "fix: small repair"
  git tag other-v2.1.1-dev.7
  git tag app-v2.1.1-dev.8-old
  git tag app-v2.1.1-rc.9
  assert_eq "2.1.1-dev.1" "$(tag_dev)" "label"
}

# The later run finishes first and numbers both merges; the earlier run still
# has the old tags and pushes an equal tag.
case_tag_dev_two_merges_later_run_first() {
  enter_develop_after_final
  commit_empty "fix: base"
  tag_dev > /dev/null
  commit_empty "fix: first merge"
  clone_as earlier
  commit_empty "fix: second merge"
  assert_eq "2.1.1-dev.3" "$(tag_dev)" "later run"
  cd ../earlier
  assert_eq "2.1.1-dev.2" "$(tag_dev)" "earlier run"
  assert_eq "3" "$(remote_dev_tags | wc -l | tr -d ' ')" "no extra tag"
}

case_tag_dev_two_runs_at_the_same_time() {
  enter_develop_after_final
  commit_empty "fix: base"
  tag_dev > /dev/null
  commit_empty "fix: first merge"
  clone_as earlier
  commit_empty "fix: second merge"
  (cd ../earlier && run_script tag-dev > /dev/null 2>&1) &
  local earlier_run=$!
  tag_dev > /dev/null
  wait "$earlier_run" || fail_test "the earlier run failed"
  git fetch -q --tags origin
  assert_eq "app-v2.1.1-dev.1 fix: base
app-v2.1.1-dev.2 fix: first merge
app-v2.1.1-dev.3 fix: second merge" "$(dev_labels | tail -n3)" "merge order"
}

# The clone does not know dev.1 yet, so its first push reuses that name.
case_tag_dev_retries_after_a_refused_push() {
  enter_develop_after_final
  commit_empty "fix: first merge"
  clone_as later
  assert_eq "2.1.1-dev.1" "$(tag_dev)" "first merge"
  cd ../later
  commit_empty "fix: second merge"
  local output
  output="$(run_script tag-dev 2>&1)" || fail_test "tag-dev gave up: $output"
  assert_contains "$output" "Push refused (attempt 1 of 5)" "refused once"
  assert_eq "2.1.1-dev.2" "$(run_script dev-label)" "next free number"
  assert_eq "$(local_dev_tags)" "$(remote_dev_tags)" "local equals remote"
}

case_tag_dev_push_is_atomic() {
  enter_develop_after_final
  commit_empty "fix: tagged"
  tag_dev > /dev/null
  commit_empty "fix: first merge"
  commit_empty "fix: second merge"
  local hook
  hook="$(git remote get-url origin)/hooks/update"
  # shellcheck disable=SC2016 # expands inside the hook
  printf '#!/bin/sh\n[ "$1" != refs/tags/app-v2.1.1-dev.3 ]\n' > "$hook"
  chmod +x "$hook"
  assert_fails run_script tag-dev
  assert_eq "1" "$(remote_dev_tags | wc -l | tr -d ' ')" "dev.2 was not pushed alone"
  assert_eq "$(remote_dev_tags)" "$(local_dev_tags)" "nothing left behind locally"
}

case_tag_dev_succeeds_on_the_fifth_attempt() {
  enter_develop_after_final
  commit_empty "fix: small repair"
  refuse_first_pushes 4
  assert_eq "2.1.1-dev.1" "$(tag_dev)" "label"
  assert_eq "5" "$(push_attempts)" "attempts"
}

case_tag_dev_gives_up_after_five_attempts() {
  enter_develop_after_final
  commit_empty "fix: small repair"
  refuse_first_pushes 99
  assert_contains "$(output_of_failing_run tag-dev)" "::error::Could not push the dev tags after 5 attempts" "error"
  assert_eq "5" "$(push_attempts)" "attempts"
  assert_eq "" "$(local_dev_tags)" "nothing left behind"
}

case_tag_dev_fails_on_a_shallow_clone() {
  enter_develop_after_final
  commit_empty "fix: small repair"
  git push -q origin develop
  git clone -q --depth 1 --branch develop "file://$(git remote get-url origin)" ../shallow
  cd ../shallow
  assert_contains "$(output_of_failing_run tag-dev)" "Shallow clone" "tag-dev"
  assert_contains "$(output_of_failing_run dev-label)" "Shallow clone" "dev-label"
  assert_eq "" "$(remote_dev_tags)" "no tag"
}

case_dev_label_creates_nothing() {
  enter_develop_after_final
  commit_empty "fix: small repair"
  assert_eq "2.1.1-dev.1" "$(run_script dev-label 2> /dev/null)" "predicted label on stdout"
  assert_contains "$(run_script dev-label 2>&1)" "HEAD has no dev tag yet" "says it is a prediction"
  assert_eq "" "$(local_dev_tags)$(remote_dev_tags)" "no tag"
  tag_dev > /dev/null
  assert_eq "2.1.1-dev.1" "$(run_script dev-label 2>&1)" "silent once tagged"
}

# Every other subcommand must answer the same with and without dev tags.
case_dev_tags_do_not_confuse_other_subcommands() {
  enter_develop_after_final
  commit_file feature.txt "feat: add seat map"
  local plan_before last_final_before
  plan_before="$(run_script next)"
  last_final_before="$(run_script last-final)"
  tag_dev > /dev/null
  git tag app-v9.0.0-dev.3
  assert_eq "$plan_before" "$(run_script next)" "next"
  assert_eq "$last_final_before" "$(run_script last-final)" "last-final"
  assert_contains "$(output_of_failing_run guard-staging)" "release: 2.2.0" "guard-staging refuses"
  commit_version_bump 2.2.0
  tag_dev > /dev/null
  run_script guard-staging > /dev/null || fail_test "guard-staging should pass at 2.2.0"
  assert_contains "$(run_script tag-rc 2>&1)" "Tagged app-v2.2.0-rc.1" "tag-rc on a dev-tagged commit"
  assert_contains "$(run_script guard-main)" "2.2.0 is higher than the last release app-v2.1.0" "guard-main"
  assert_contains "$(run_script tag-final 2>&1)" "Tagged app-v2.2.0" "tag-final"
  assert_contains "$(run_script guard-main)" "already released as app-v2.2.0" "guard-main on the final"
  assert_plan 2.2.0 none 2.2.0
}

case_usage_errors() {
  enter_new_repo
  assert_fails run_script
  assert_fails run_script unknown-subcommand
  assert_fails env TAG_PREFIX= bash "$SCRIPT_UNDER_TEST" next
  assert_fails env TAG_PREFIX= bash "$SCRIPT_UNDER_TEST" tag-dev
  assert_eq "1.0.0" "$(TAG_PREFIX='' run_script file-version)" "file-version needs no prefix"
}

# ------------------------------------------------------------------------ main

run_case() {
  CURRENT_CASE="$1"
  ("$1")
  echo "ok ${1#case_}"
}

main() {
  local test_case
  for test_case in $(declare -F | awk '{print $3}' | grep '^case_'); do
    run_case "$test_case"
  done
  echo "all next-version tests passed"
}

main "$@"
