#!/usr/bin/env bash
# Build the Play Store bundle (.aab) without Gradle.
#
# Runs after scripts/build-apk.sh, reusing its dex and web assets:
#   aapt2 compile/link (proto format) -> base module zip -> bundletool
#   build-bundle -> jarsigner with the upload key.
#
# Signing env (the upload key; keep it secret and backed up):
#   UPLOAD_KEYSTORE (path), UPLOAD_KEYSTORE_PASS, UPLOAD_KEY_ALIAS, UPLOAD_KEY_PASS
# Without UPLOAD_KEYSTORE the bundle is left unsigned.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CACHE="${CARBUILD_CACHE:-$HOME/.cache/carbuild}"
APK="$ROOT/build/apk"
OUT="$ROOT/build/aab"
mkdir -p "$CACHE"

log() { printf '\033[1;35m[aab]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[aab] ERROR:\033[0m %s\n' "$*" >&2; exit 1; }

[ -f "$APK/dex/classes.dex" ] || die "run scripts/build-apk.sh first (no dex found)"
[ -d "$APK/assets/www" ] || die "run scripts/build-apk.sh first (no web assets found)"

BT="$ANDROID_HOME/build-tools/$(ls -1 "$ANDROID_HOME/build-tools" | sort -V | tail -1)"
AAPT2="${AAPT2:-$BT/aapt2}"
[ -x "$AAPT2" ] || die "aapt2 not found (set ANDROID_HOME or AAPT2)"
if [ -z "${ANDROID_JAR:-}" ]; then
  ANDROID_JAR="$(ls -1d "$ANDROID_HOME"/platforms/android-* | sort -V | tail -1)/android.jar"
fi
[ -f "$ANDROID_JAR" ] || die "android.jar not found"

BUNDLETOOL="${BUNDLETOOL:-$CACHE/bundletool-1.17.2.jar}"
if [ ! -f "$BUNDLETOOL" ]; then
  log "downloading bundletool 1.17.2"
  curl -fsSL https://github.com/google/bundletool/releases/download/1.17.2/bundletool-all-1.17.2.jar -o "$BUNDLETOOL"
fi

rm -rf "$OUT"
mkdir -p "$OUT/base/manifest" "$OUT/base/dex"

log "aapt2 compile"
"$AAPT2" compile --dir "$ROOT/android/res" -o "$OUT/res.zip"

log "aapt2 link (proto)"
"$AAPT2" link --proto-format -o "$OUT/linked.apk" -I "$ANDROID_JAR" \
  --manifest "$ROOT/android/AndroidManifest.xml" -A "$APK/assets" --auto-add-overlay "$OUT/res.zip"

log "assembling base module"
(cd "$OUT/base" && unzip -q ../linked.apk && mv AndroidManifest.xml manifest/)
cp "$APK/dex/classes.dex" "$OUT/base/dex/"
(cd "$OUT/base" && zip -q -r ../base.zip .)

# Already-compressed formats are stored as-is so they stream straight out.
cat > "$OUT/BundleConfig.json" <<'JSON'
{ "compression": { "uncompressedGlob": ["assets/**/*.glb", "assets/**/*.ktx2", "assets/**/*.bin", "assets/**/*.wasm", "assets/**/*.png", "assets/**/*.jpg"] } }
JSON

VERSION="$(node -p "require('$ROOT/package.json').version")"
FINAL="$ROOT/build/RealCarDriving-$VERSION.aab"
log "bundletool build-bundle"
rm -f "$FINAL"
java -jar "$BUNDLETOOL" build-bundle --modules="$OUT/base.zip" --config="$OUT/BundleConfig.json" --output="$FINAL"

if [ -n "${UPLOAD_KEYSTORE:-}" ]; then
  log "signing with the upload key"
  jarsigner -keystore "$UPLOAD_KEYSTORE" -storepass "$UPLOAD_KEYSTORE_PASS" -keypass "${UPLOAD_KEY_PASS:-$UPLOAD_KEYSTORE_PASS}" \
    -sigalg SHA256withRSA -digestalg SHA-256 "$FINAL" "$UPLOAD_KEY_ALIAS" >/dev/null
  jarsigner -verify "$FINAL" >/dev/null && log "signature verified"
else
  log "UPLOAD_KEYSTORE not set: bundle is UNSIGNED (Play Console will refuse it)"
fi
log "done: $FINAL ($(du -h "$FINAL" | cut -f1))"
