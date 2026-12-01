#!/usr/bin/env bash
# next-version.sh: shared release-version helper (Trello #596).
#
# This file is byte-identical in rihlaah-backend, rihlaah-mobile,
# rihlaah-platform and rihlaah-admin. Change it in all four or in none.
#
# Usage: next-version.sh <subcommand> [--prefix <tag-prefix>] [args]
#   file-version          print X.Y.Z from pubspec.yaml / deno.json / package.json
#   set-version X.Y.Z     rewrite the version in that file
#   last-final            print the highest <prefix>X.Y.Z tag as X.Y.Z
#   next                  print last_final=, level= and next= from Conventional Commits
#   guard-staging         fail when the version file is below the computed next version
#   tag-rc                tag HEAD as <prefix><file-version>-rc.<N> and push it
#   guard-main            fail when the version file is not above the last final tag
#   tag-final             tag HEAD as <prefix><file-version> and push it
#   warn-not-merge        warn when HEAD is not a merge commit
#
# The prefix comes from --prefix or $TAG_PREFIX. The script never fetches and
# never changes git config; callers fetch tags and set the git identity first.
set -euo pipefail
shopt -s inherit_errexit 2> /dev/null || true

TAG_PREFIX="${TAG_PREFIX:-}"
SEMVER_PATTERN='[0-9]+\.[0-9]+\.[0-9]+'
SEMVER_EXACT_REGEX='^[0-9]+\.[0-9]+\.[0-9]+$'
BREAKING_SUBJECT_REGEX='^[a-z]+(\([^)]*\))?!:'
FEAT_SUBJECT_REGEX='^feat(\([^)]*\))?!?:'

print_usage() {
  sed -n '7,16p' "$0" | sed 's/^# \{0,1\}//'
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

commit_bump_level() {
  local subject="$1" body="$2"
  if [[ "$subject" == release* || "$subject" == "Merge "* ]]; then
    echo skip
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

# ----------------------------------------------------------------- subcommands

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
  local current rc_pattern count
  current="$(file_version)"
  rc_pattern="$(rc_tag_pattern "$current")"
  if head_has_tag "$rc_pattern"; then
    echo "::notice::HEAD already carries a ${TAG_PREFIX}${current}-rc.N tag; skipping"
    return 0
  fi
  count="$(git tag --list "${TAG_PREFIX}${current}-rc.*" | grep -cE "$rc_pattern" || true)"
  create_and_push_tag "${TAG_PREFIX}${current}-rc.$((count + 1))" "Release candidate ${current}-rc.$((count + 1))"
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

run_subcommand() {
  case "$SUBCOMMAND" in
    file-version) file_version ;;
    set-version) run_set_version ;;
    warn-not-merge) warn_not_merge ;;
    last-final) require_prefix && last_final_version ;;
    next) require_prefix && print_next ;;
    guard-staging) require_prefix && guard_staging ;;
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
  run_subcommand
}

main "$@"
