#!/usr/bin/env bash
# Builds the stand-in payment app with the Android tools alone. Usage: build.sh out.apk
set -euo pipefail
cd "$(dirname "$0")"
OUT=$1; W=$(mktemp -d)
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
JAR=$(ls -d "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)
mkdir -p "$W/assets" "$W/classes"; cp ../receipt.png "$W/assets/"
"$BT/aapt2" link -o "$W/a.apk" -I "$JAR" --manifest AndroidManifest.xml -A "$W/assets"
javac --release 11 -classpath "$JAR" -d "$W/classes" $(find src -name '*.java')
"$BT/d8" --min-api 29 --lib "$JAR" --output "$W" $(find "$W/classes" -name '*.class')
(cd "$W" && zip -q a.apk classes.dex)
"$BT/zipalign" -f 4 "$W/a.apk" "$W/b.apk"
keytool -genkeypair -keystore "$W/k" -storepass android -keypass android -alias a -dname CN=test -keyalg RSA -validity 30 2>/dev/null
"$BT/apksigner" sign --ks "$W/k" --ks-pass pass:android --out "$OUT" "$W/b.apk"
