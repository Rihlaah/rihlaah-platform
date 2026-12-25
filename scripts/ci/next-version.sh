#!/usr/bin/env bash
# next-version.sh: shared release-version helper (Trello #596).
#
# One file for rihlaah-backend, rihlaah-mobile, rihlaah-platform and
# rihlaah-admin. Change it in all four or in none.
#
# Usage: next-version.sh <subcommand> [--prefix <tag-prefix>] [args]
#   file-version          print X.Y.Z from pubspec.yaml / deno.json / package.json
#   set-version X.Y.Z     rewrite the version in that file
#   last-final            print the highest <prefix>X.Y.Z tag as X.Y.Z
#   next                  print last_final=, level= and next= from Conventional Commits
#   guard-staging         fail when the version file is below the computed next version
#   tag-dev               give HEAD and earlier untagged merges <prefix><base>-dev.<N> tags
#   dev-label             print X.Y.Z-dev.N of HEAD (or the one tag-dev would give); read-only
#   tag-rc                tag HEAD as <prefix><file-version>-rc.<N> and push it
#   guard-main            fail when the version file is not above the last final tag
#   tag-final             tag HEAD as <prefix><file-version> and push it
#   warn-not-merge        warn when HEAD is not a merge commit
#
# The prefix comes from --prefix or $TAG_PREFIX. The script never changes git
# config; callers fetch tags and set the git identity first (tag-dev needs no
# identity). Only tag-dev fetches, and only the tags after a refused push.
#
# Backend only: the contract-retire rule (RETIRE_CONTRACT_SUBJECT_REGEX). The
# other repos switch it off with CONTRACT_RETIRE_RULE=off next to TAG_PREFIX.
set -euo pipefail
shopt -s inherit_errexit 2> /dev/null || true

TAG_PREFIX="${TAG_PREFIX:-}"
CONTRACT_RETIRE_RULE="${CONTRACT_RETIRE_RULE:-on}"
SEMVER_PATTERN='[0-9]+\.[0-9]+\.[0-9]+'
MAX_TAG_DEV_ATTEMPTS=5
SEMVER_EXACT_REGEX='^[0-9]+\.[0-9]+\.[0-9]+$'
BREAKING_SUBJECT_REGEX='^[a-z]+(\([^)]*\))?!:'
FEAT_SUBJECT_REGEX='^feat(\([^)]*\))?!?:'
# A contract retirement carries `!` (it is a breaking marker for reviewers) but
# only removes support for app versions that are already force-updated, so it
# bumps PATCH, not MAJOR. With CONTRACT_RETIRE_RULE=off it is MAJOR like any `!`.
RETIRE_CONTRACT_SUBJECT_REGEX='^[a-z]+(\([^)]*\))?!: retire app contract v?[0-9]+'

print_usage() {
  sed -n '7,18p' "$0" | sed 's/^# \{0,1\}//'
}

# Usage errors go to stderr so they survive inside $(...) callers.
fail_usage() {
  echo "::error::$1" >&2
  print_usage >&2
  exit 1
}

fail_guard() {
  echo "::error::$1"
  exit 1
}

regex_escape() {
  printf '%s' "$1" | sed 's/[][\.*^$+?(){}|/]/\\&/g'
}

is_semver() {
  [[ "$1" =~ $SEMVER_EXACT_REGEX ]]
}

semver_lt() {
  local first="$1" second="$2"
  [ "$(printf '%s\n%s\n' "$first" "$second" | sort -V | head -n1)" = "$first" ] && [ "$first" != "$second" ]
}

# ---------------------------------------------------------------- version file

detect_version_file() {
  local candidate
  for candidate in pubspec.yaml deno.json package.json; do
    if [ -f "$candidate" ]; then
      echo "$candidate"
      return 0
    fi
  done
  fail_usage "No version file found (pubspec.yaml, deno.json or package.json)"
}

version_line_pattern() {
  if [ "$1" = "pubspec.yaml" ]; then
    echo '^version:[[:space:]]*'
  else
    echo '^[[:space:]]{1,2}"version"[[:space:]]*:[[:space:]]*"'
  fi
}

version_line_number() {
  local file="$1" line_number
  line_number="$(grep -n -m1 -E "$(version_line_pattern "$file")" "$file" | cut -d: -f1 || true)"
  [ -n "$line_number" ] || fail_usage "No version entry found in $file"
  echo "$line_number"
}

file_version() {
  local file line_number version
  file="$(detect_version_file)"
  line_number="$(version_line_number "$file")"
  version="$(sed -n "${line_number}p" "$file" | grep -oE "$SEMVER_PATTERN" | head -n1 || true)"
  is_semver "$version" || fail_usage "Version in $file is not X.Y.Z"
  echo "$version"
}

set_version() {
  local new_version="$1" file line_number rewritten
  is_semver "$new_version" || fail_usage "set-version needs X.Y.Z, got '$new_version'"
  file="$(detect_version_file)"
  line_number="$(version_line_number "$file")"
  rewritten="$(mktemp)"
  sed -E "${line_number}s/${SEMVER_PATTERN}/${new_version}/" "$file" > "$rewritten"
  cat "$rewritten" > "$file"
  rm -f "$rewritten"
  sed -n "${line_number}p" "$file"
}

# ------------------------------------------------------------------------ tags

require_prefix() {
  [ -n "$TAG_PREFIX" ] || fail_usage "Tag prefix missing: pass --prefix <p> or set TAG_PREFIX"
}

final_tag_versions() {
  local prefix_pattern
  prefix_pattern="$(regex_escape "$TAG_PREFIX")"
  git tag --list "${TAG_PREFIX}*" \
    | { grep -E "^${prefix_pattern}${SEMVER_PATTERN}$" || true; } \
    | sed "s/^${prefix_pattern}//"
}

last_final_version() {
  final_tag_versions | sort -V | tail -n1
}

rc_tag_pattern() {
  echo "^$(regex_escape "${TAG_PREFIX}$1")-rc\.[0-9]+$"
}

rc_tags() {
  local pattern
  pattern="$(rc_tag_pattern "$1")"
  git tag --list "${TAG_PREFIX}$1-rc.*" | { grep -E "$pattern" || true; }
}

# Reads tags ending in .<N> and prints the highest N + 1. Highest, not count:
# after a deleted tag the count would hand out a number that is already used.
next_tag_number() {
  local highest
  highest="$(sed 's/^.*\.//' | sort -n | tail -n1)"
  echo "$((10#${highest:-0} + 1))"
}

# Without an argument: the -dev.N tags of every base version.
dev_tag_pattern() {
  local base_pattern="$SEMVER_PATTERN"
  [ -z "${1:-}" ] || base_pattern="$(regex_escape "$1")"
  echo "^$(regex_escape "$TAG_PREFIX")${base_pattern}-dev\.[0-9]+$"
}

dev_tags() {
  local pattern
  pattern="$(dev_tag_pattern "$1")"
  git tag --list "${TAG_PREFIX}$1-dev.*" | { grep -E "$pattern" || true; }
}

tag_tree() {
  git rev-parse --verify "refs/tags/$1^{tree}"
}

head_has_tag() {
  git tag --points-at HEAD | grep -qxE "$1"
}

create_and_push_tag() {
  local tag="$1" message="$2"
  git tag -a "$tag" -m "$message"
  git push origin "$tag"
  echo "::notice::Tagged $tag"
}

# --------------------------------------------------------------------- commits

is_contract_retirement() {
  [ "$CONTRACT_RETIRE_RULE" = "on" ] && [[ "$1" =~ $RETIRE_CONTRACT_SUBJECT_REGEX ]]
}

commit_bump_level() {
  local subject="$1" body="$2"
  if [[ "$subject" == release* || "$subject" == "Merge "* ]]; then
    echo skip
  elif is_contract_retirement "$subject"; then
    echo patch
  elif [[ "$subject" =~ $BREAKING_SUBJECT_REGEX ]] || grep -qE '^BREAKING[ -]CHANGE:' <<< "$body"; then
    echo major
  elif [[ "$subject" =~ $FEAT_SUBJECT_REGEX ]]; then
    echo minor
  else
    echo patch
  fi
}

level_rank() {
  case "$1" in
    major) echo 3 ;;
    minor) echo 2 ;;
    patch) echo 1 ;;
    *) echo 0 ;;
  esac
}

# A squash-merged promotion leaves the rc outside the final tag's history; an
# equal tree proves that this rc is what was released.
released_rc_tags() {
  local final_tree candidates candidate candidate_tree
  final_tree="$(tag_tree "${TAG_PREFIX}$1")"
  candidates="$(rc_tags "$1")"
  for candidate in $candidates; do
    candidate_tree="$(tag_tree "$candidate")"
    [ "$candidate_tree" != "$final_tree" ] || echo "$candidate"
  done
}

released_tags() {
  local versions version
  versions="$(final_tag_versions)"
  for version in $versions; do
    echo "${TAG_PREFIX}${version}"
    released_rc_tags "$version"
  done
}

unreleased_commit_records() {
  local released
  released="$(released_tags)"
  sed '/./s|^|^refs/tags/|' <<< "$released" | git log --format='%x1e%s%x1f%b' HEAD --stdin
}

# Takes the records as text: a git failure inside < <(...) would go unnoticed.
highest_bump_level() {
  local highest=none record level
  while IFS= read -r -d $'\x1e' record || [ -n "$record" ]; do
    [ -n "$record" ] || continue
    level="$(commit_bump_level "${record%%$'\x1f'*}" "${record#*$'\x1f'}")"
    if [ "$(level_rank "$level")" -gt "$(level_rank "$highest")" ]; then
      highest="$level"
    fi
  done < <(printf '%s' "$1")
  echo "$highest"
}

bump_version() {
  local major minor patch
  IFS=. read -r major minor patch <<< "$1"
  case "$2" in
    major) echo "$((major + 1)).0.0" ;;
    minor) echo "${major}.$((minor + 1)).0" ;;
    patch) echo "${major}.${minor}.$((patch + 1))" ;;
    *) echo "$1" ;;
  esac
}

compute_release_plan() {
  local records
  LAST_FINAL="$(last_final_version)"
  records="$(unreleased_commit_records)"
  LEVEL="$(highest_bump_level "$records")"
  if [ -z "$LAST_FINAL" ]; then
    NEXT="$(file_version)"
  else
    NEXT="$(bump_version "$LAST_FINAL" "$LEVEL")"
  fi
}

# -------------------------------------------------------------- develop labels

# Without the full history the bump and the untagged commits are guesses.
require_full_history() {
  [ "$(git rev-parse --is-shallow-repository)" = "false" ] \
    || fail_usage "Shallow clone: dev versions need the full history (actions/checkout with fetch-depth: 0)"
}

# Empty when HEAD has no -dev.N tag. The highest one when it has several.
head_dev_label() {
  local pattern tag
  pattern="$(dev_tag_pattern)"
  tag="$(git tag --points-at HEAD | { grep -E "$pattern" || true; } | sort -V | tail -n1)"
  echo "${tag#"$TAG_PREFIX"}"
}

# The version develop is heading for; always above the last final release.
dev_base_version() {
  local base
  base="$(file_version)"
  compute_release_plan
  if semver_lt "$base" "$NEXT"; then
    base="$NEXT"
  fi
  if [ -n "$LAST_FINAL" ] && ! semver_lt "$LAST_FINAL" "$base"; then
    base="$(bump_version "$LAST_FINAL" patch)"
  fi
  echo "$base"
}

dev_tagged_commits() {
  local pattern
  pattern="$(dev_tag_pattern)"
  git tag --list "${TAG_PREFIX}*" \
    | { grep -E "$pattern" || true; } \
    | sed 's|^.*$|refs/tags/&^{commit}|' \
    | xargs git rev-parse
}

# First-parent commits after the newest dev-tagged one, oldest first. HEAD only
# when there is none (the very first run), so old history is never numbered.
commits_without_dev_tag() {
  local tagged history newest_tagged
  tagged="$(dev_tagged_commits)"
  history="$(git rev-list --first-parent HEAD)"
  newest_tagged="$(awk 'NR == FNR { tagged[$1]; next } !found && $1 in tagged { print $1; found = 1 }' \
    <(echo "$tagged") <(echo "$history"))"
  if [ -z "$newest_tagged" ]; then
    git rev-parse HEAD
  else
    git rev-list --first-parent --reverse "${newest_tagged}..HEAD"
  fi
}

# Prints "<tag> <commit>" per commit that needs a label; the last line is HEAD.
dev_tag_plan() {
  local base tags number commits commit
  base="$(dev_base_version)"
  tags="$(dev_tags "$base")"
  number="$(next_tag_number <<< "$tags")"
  commits="$(commits_without_dev_tag)"
  while IFS= read -r commit; do
    echo "${TAG_PREFIX}${base}-dev.${number} $commit"
    number="$((number + 1))"
  done <<< "$commits"
}

# The remote decides who gets a number: a tag name that exists on another
# commit refuses the whole push, one on the same commit is fine. Local tags are
# made only after that, so a refused push leaves nothing behind.
push_dev_tags() {
  local plan="$1" tag commit refspecs=()
  while read -r tag commit; do
    refspecs+=("${commit}:refs/tags/${tag}")
  done <<< "$plan"
  git push --atomic origin "${refspecs[@]}" || return 1
  while read -r tag commit; do
    git tag --no-sign "$tag" "$commit" || return 1
    echo "::notice::Tagged $tag"
  done <<< "$plan"
}

# ----------------------------------------------------------------- subcommands

print_dev_label() {
  local label plan
  require_full_history
  label="$(head_dev_label)"
  if [ -z "$label" ]; then
    plan="$(dev_tag_plan)"
    label="$(tail -n1 <<< "$plan" | cut -d' ' -f1)"
    label="${label#"$TAG_PREFIX"}"
    echo "HEAD has no dev tag yet; $label is what tag-dev would give it now" >&2
  fi
  echo "$label"
}

tag_develop_commits() {
  local attempt label plan
  require_full_history
  for ((attempt = 1; attempt <= MAX_TAG_DEV_ATTEMPTS; attempt++)); do
    label="$(head_dev_label)"
    if [ -n "$label" ]; then
      echo "::notice::HEAD already carries ${TAG_PREFIX}${label}; skipping"
      return 0
    fi
    plan="$(dev_tag_plan)"
    if push_dev_tags "$plan"; then
      return 0
    fi
    echo "Push refused (attempt $attempt of $MAX_TAG_DEV_ATTEMPTS); fetching tags" >&2
    git fetch --quiet --force origin 'refs/tags/*:refs/tags/*'
  done
  fail_guard "Could not push the dev tags after $MAX_TAG_DEV_ATTEMPTS attempts; the next run numbers these commits"
}

print_next() {
  compute_release_plan
  echo "last_final=$LAST_FINAL"
  echo "level=$LEVEL"
  echo "next=$NEXT"
}

guard_staging() {
  local current
  current="$(file_version)"
  compute_release_plan
  if semver_lt "$current" "$NEXT"; then
    fail_guard "Version file says $current but HEAD needs at least $NEXT. Merge the \"release: $NEXT\" PR on develop first, then promote again."
  fi
  echo "::notice::Version file $current covers the computed next version $NEXT"
}

tag_release_candidate() {
  local current rc_pattern tags number
  current="$(file_version)"
  rc_pattern="$(rc_tag_pattern "$current")"
  if head_has_tag "$rc_pattern"; then
    echo "::notice::HEAD already carries a ${TAG_PREFIX}${current}-rc.N tag; skipping"
    return 0
  fi
  tags="$(rc_tags "$current")"
  number="$(next_tag_number <<< "$tags")"
  create_and_push_tag "${TAG_PREFIX}${current}-rc.${number}" "Release candidate ${current}-rc.${number}"
}

guard_main() {
  local current last
  current="$(file_version)"
  last="$(last_final_version)"
  if head_has_tag "^$(regex_escape "${TAG_PREFIX}${current}")$"; then
    echo "::notice::HEAD is already released as ${TAG_PREFIX}${current}"
  elif [ -z "$last" ]; then
    echo "::notice::No ${TAG_PREFIX}* tag yet; $current will be the first"
  elif ! semver_lt "$last" "$current"; then
    fail_guard "Version $current must be higher than the last release ${TAG_PREFIX}${last}. Merge the \"release:\" PR (or bump the version in the hotfix PR) first."
  else
    echo "::notice::Version $current is higher than the last release ${TAG_PREFIX}${last}"
  fi
}

tag_final_release() {
  local current tag
  current="$(file_version)"
  tag="${TAG_PREFIX}${current}"
  if ! git rev-parse -q --verify "refs/tags/$tag" > /dev/null; then
    create_and_push_tag "$tag" "Release $current"
  elif [ "$(git rev-parse "$tag^{commit}")" = "$(git rev-parse HEAD)" ]; then
    echo "::notice::HEAD is already tagged $tag; skipping"
  else
    fail_guard "Tag $tag already exists on another commit"
  fi
}

warn_not_merge() {
  local parent_count subject
  parent_count="$(($(git rev-list --parents -n1 HEAD | wc -w) - 1))"
  subject="$(git log -1 --format=%s HEAD)"
  if [ "$parent_count" -lt 2 ] && [[ "$subject" != hotfix* ]]; then
    echo "::warning::HEAD is not a merge commit; the computed bump may be larger than needed (squash promotion?)"
  fi
}

# ------------------------------------------------------------------------ main

parse_arguments() {
  SUBCOMMAND="${1:-}"
  [ "$#" -eq 0 ] || shift
  POSITIONAL=()
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --prefix) [ "$#" -ge 2 ] || fail_usage "--prefix needs a value"; TAG_PREFIX="$2"; shift 2 ;;
      --prefix=*) TAG_PREFIX="${1#--prefix=}"; shift ;;
      *) POSITIONAL+=("$1"); shift ;;
    esac
  done
}

require_known_retire_rule() {
  case "$CONTRACT_RETIRE_RULE" in
    on | off) ;;
    *) fail_usage "CONTRACT_RETIRE_RULE must be on or off, got '$CONTRACT_RETIRE_RULE'" ;;
  esac
}

run_subcommand() {
  case "$SUBCOMMAND" in
    file-version) file_version ;;
    set-version) run_set_version ;;
    warn-not-merge) warn_not_merge ;;
    last-final) require_prefix && last_final_version ;;
    next) require_prefix && print_next ;;
    guard-staging) require_prefix && guard_staging ;;
    tag-dev) require_prefix && tag_develop_commits ;;
    dev-label) require_prefix && print_dev_label ;;
    tag-rc) require_prefix && tag_release_candidate ;;
    guard-main) require_prefix && guard_main ;;
    tag-final) require_prefix && tag_final_release ;;
    *) fail_usage "Unknown subcommand '${SUBCOMMAND}'" ;;
  esac
}

run_set_version() {
  [ "${#POSITIONAL[@]}" -eq 1 ] || fail_usage "set-version needs exactly one X.Y.Z"
  set_version "${POSITIONAL[0]}"
}

main() {
  parse_arguments "$@"
  [ -n "$SUBCOMMAND" ] || fail_usage "Missing subcommand"
  require_known_retire_rule
  run_subcommand
}

main "$@"
