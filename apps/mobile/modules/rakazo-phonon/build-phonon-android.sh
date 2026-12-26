#!/usr/bin/env bash
set -euo pipefail
UPSTREAM_REF="b1826d1aeb181fc85f134d3e78409ae0fd1b9e1e"
MODULE_DIR="$(cd "$(dirname "$0")" && pwd)"
WORK_DIR="\${TMPDIR:-/tmp}/allora-xn-ptts-\${UPSTREAM_REF}"
if ! command -v rustup >/dev/null 2>&1; then
  echo "Installing Rust toolchain for Phonon Android native build..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
fi
source "\${HOME}/.cargo/env"
if ! command -v cargo-ndk >/dev/null 2>&1; then cargo install cargo-ndk --locked; fi
if [[ -z "\${ANDROID_NDK_HOME:-}" ]]; then
  SDK_ROOT="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-}}"
  if [[ -n "$SDK_ROOT" && -d "$SDK_ROOT/ndk" ]]; then
    ANDROID_NDK_HOME="$(find "$SDK_ROOT/ndk" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1)"
    export ANDROID_NDK_HOME
  fi
fi
if [[ -z "\${ANDROID_NDK_HOME:-}" || ! -d "$ANDROID_NDK_HOME" ]]; then
  echo "ANDROID_NDK_HOME must point to an installed Android NDK." >&2
  exit 1
fi
if [[ ! -d "$WORK_DIR/.git" ]]; then
  rm -rf "$WORK_DIR"
  git clone --filter=blob:none https://github.com/gradium-ai/xn-ptts.git "$WORK_DIR"
fi
git -C "$WORK_DIR" fetch --depth 1 origin "$UPSTREAM_REF"
git -C "$WORK_DIR" checkout --detach "$UPSTREAM_REF"
(
  cd "$WORK_DIR"
  ARM64_FEATURES="" ./android/build.sh
)
DEST="$MODULE_DIR/android/src/main/jniLibs"
rm -rf "$DEST"
mkdir -p "$DEST"
cp -R "$WORK_DIR/android/jniLibs/." "$DEST/"
test -s "$DEST/arm64-v8a/libptts_ffi.so"
test -s "$DEST/x86_64/libptts_ffi.so"
echo "Phonon native libraries ready in $DEST"
