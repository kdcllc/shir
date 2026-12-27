#!/usr/bin/env bash
# Rust design gate: silent when clean, exit 2 on failure. Never builds, tests or
# runs the app, which would overwrite the e2e debug binary.
set -u

dir="${BASH_SOURCE[0]%/*}"
[ "$dir" = "${BASH_SOURCE[0]}" ] && dir="."
cd "$dir/.." || exit 2

manifest="apps/desktop/src-tauri/Cargo.toml"
failed=0

skip() {
  echo "rust-gate: skipped $1 ($2)" >&2
}

run() {
  local out
  if ! out="$("$@" 2>&1)"; then
    printf '%s\n' "$out"
    failed=1
  fi
}

if ! command -v cargo >/dev/null 2>&1; then
  skip cargo "install Rust from https://rustup.rs"
  exit 0
fi

run cargo fmt --manifest-path "$manifest" -- --check
run cargo clippy --manifest-path "$manifest" --all-targets -- -D warnings
if command -v cargo-machete >/dev/null 2>&1; then
  run cargo machete apps/desktop/src-tauri
else
  skip cargo-machete "cargo install cargo-machete --locked"
fi

if [ "$failed" -ne 0 ]; then
  echo "rerun: bash scripts/rust-gate.sh"
  exit 2
fi
