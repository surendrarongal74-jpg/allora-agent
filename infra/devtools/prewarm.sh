#!/usr/bin/env bash
# Builds the project templates once, with node_modules installed, so build_website and build_apk
# copy a ready project instead of installing packages on every request. Safe to re-run.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT="${DEVTOOLS_TEMPLATES_DIR:-${DEVTOOLS_DATA_DIR:-$HOME/.allora-devtools}/templates}"
mkdir -p "$OUT"
cd "$OUT"
export CI=1 npm_config_yes=true npm_config_fund=false npm_config_audit=false

if [ ! -f website/.ready ]; then
  rm -rf website
  npm create vite@latest website -- --template react --no-interactive
  (cd website && npm install && \
    npm install three @react-three/fiber @react-three/drei && \
    npm install -D tailwindcss@3 postcss autoprefixer)
  cp -a "$HERE/templates/website/." website/
  rm -f website/src/App.css website/eslint.config.js
  (cd website && npm run build) && touch website/.ready
fi

if [ ! -f website-next/.ready ]; then
  rm -rf website-next
  npx create-next-app@latest website-next --ts --tailwind --app --use-npm --no-eslint --no-src-dir --import-alias "@/*" --yes
  (cd website-next && npm install three @react-three/fiber @react-three/drei && npm install -D @types/three)
  cp -a "$HERE/templates/website-next/." website-next/
  rm -f website-next/next.config.ts
  (cd website-next && npm run build) && touch website-next/.ready
fi

if [ ! -f expo-app/.ready ]; then
  rm -rf expo-app
  npx create-expo-app@latest expo-app --template blank --yes
  (cd expo-app && npx expo install react-native-webview expo-status-bar)
  cp -a "$HERE/templates/expo-app/." expo-app/
  touch expo-app/.ready
fi

# Optional: run one Android build now so Gradle and the NDK are cached and later APKs take minutes.
if [ "${PREWARM_ANDROID:-0}" = "1" ] && [ -n "${ANDROID_HOME:-}" ] && [ ! -f expo-app/.gradle-warm ]; then
  rm -rf /tmp/apk-warm && cp -a expo-app /tmp/apk-warm
  (cd /tmp/apk-warm && npx expo prebuild --platform android --no-install && cd android && \
    ./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon) && touch expo-app/.gradle-warm
  rm -rf /tmp/apk-warm
fi
echo "Templates ready in $OUT"
