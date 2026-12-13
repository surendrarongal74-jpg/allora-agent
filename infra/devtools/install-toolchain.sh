#!/usr/bin/env bash
# Installs the agent's build toolchain on a Debian/Ubuntu host (Codespace, VM or the devtools
# image): Node LTS, pnpm, Expo and EAS CLIs, JDK 17, Gradle, Android SDK command-line tools,
# Vercel, Netlify and Wrangler CLIs, git and gh. Idempotent; re-running only fills gaps.
set -euo pipefail
SUDO=""; [ "$(id -u)" = 0 ] || SUDO="sudo"
export DEBIAN_FRONTEND=noninteractive
ANDROID_HOME="${ANDROID_HOME:-$HOME/android-sdk}"
GRADLE_VERSION="${GRADLE_VERSION:-8.14.3}"

need() { ! command -v "$1" >/dev/null 2>&1; }

$SUDO apt-get update -y
$SUDO apt-get install -y --no-install-recommends ca-certificates curl git unzip zip xz-utils jq openjdk-17-jdk-headless

if need node || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_lts.x | $SUDO -E bash -
  $SUDO apt-get install -y nodejs
fi
if need gh; then
  curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg | $SUDO dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | $SUDO tee /etc/apt/sources.list.d/github-cli.list >/dev/null
  $SUDO apt-get update -y && $SUDO apt-get install -y gh
fi

# Global CLIs. NPM_PREFIX keeps them out of root-owned folders on a Codespace.
NPM_PREFIX="${NPM_PREFIX:-$HOME/.npm-global}"
mkdir -p "$NPM_PREFIX" && npm config set prefix "$NPM_PREFIX"
npm install -g --no-fund --no-audit pnpm eas-cli expo vercel netlify-cli wrangler serve

if need gradle; then
  curl -fsSL -o /tmp/gradle.zip "https://services.gradle.org/distributions/gradle-${GRADLE_VERSION}-bin.zip"
  $SUDO unzip -qo /tmp/gradle.zip -d /opt && $SUDO ln -sf "/opt/gradle-${GRADLE_VERSION}/bin/gradle" /usr/local/bin/gradle
  rm -f /tmp/gradle.zip
fi

if [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  curl -fsSL -o /tmp/cmdline-tools.zip https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip
  unzip -qo /tmp/cmdline-tools.zip -d "$ANDROID_HOME/cmdline-tools"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest" && mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -f /tmp/cmdline-tools.zip
fi
SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
yes | "$SDKMANAGER" --licenses >/dev/null || true
"$SDKMANAGER" "platform-tools" "platforms;android-35" "build-tools;35.0.0" >/dev/null

PROFILE_LINE="export ANDROID_HOME=$ANDROID_HOME ANDROID_SDK_ROOT=$ANDROID_HOME JAVA_HOME=$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")") PATH=$NPM_PREFIX/bin:$ANDROID_HOME/platform-tools:\$PATH"
grep -qF "ANDROID_HOME=$ANDROID_HOME" "$HOME/.bashrc" 2>/dev/null || echo "$PROFILE_LINE" >> "$HOME/.bashrc"
echo "Toolchain ready: node $(node -v), java 17, gradle ${GRADLE_VERSION}, Android SDK at $ANDROID_HOME"
