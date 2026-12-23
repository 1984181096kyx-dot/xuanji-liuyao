#!/bin/sh
set -eu
ROOT=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$ROOT/dist"
cp "$ROOT/app/src/main/AndroidManifest.xml" "$TMP/AndroidManifest.xml"
cp -r "$ROOT/app/src/main/res" "$TMP/res"
cp -r "$ROOT/app/src/main/assets" "$TMP/assets"
cp -r "$ROOT/app/src/main/smali" "$TMP/smali"
cp "$ROOT/apktool.yml" "$TMP/apktool.yml"

apktool b -f -o "$TMP/unsigned.apk" "$TMP"

if [ ! -f "$ROOT/debug.keystore" ]; then
  keytool -genkeypair -v -keystore "$ROOT/debug.keystore" \
    -alias xuanji -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass android -keypass android \
    -dname "CN=Xuanji Liuyao, OU=Dev, O=Open Source, L=Local, ST=Local, C=CN" >/dev/null
fi

apksigner sign --ks "$ROOT/debug.keystore" \
  --ks-key-alias xuanji --ks-pass pass:android --key-pass pass:android \
  --out "$ROOT/dist/xuanji-liuyao.apk" "$TMP/unsigned.apk"

echo "Built: $ROOT/dist/xuanji-liuyao.apk"
