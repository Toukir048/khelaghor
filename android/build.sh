#!/bin/bash
# usage: build.sh versionCode versionName   -> SquadPlay.apk for the site and SquadPlay.aab for Google Play
set -e; cd /home/claude/android; SITE=/home/claude/khelaghor; J=/usr/lib/android-sdk/platforms/android-23/android.jar; export JAVA_TOOL_OPTIONS=
rm -rf out assets; mkdir -p out/c assets; rsync -a --exclude /cpp --exclude .git --exclude '*.apk' --exclude README.md --exclude /app --exclude /android --exclude /server --exclude /tools --exclude /sw.js --exclude /sitemap.xml $SITE/ assets/www/ 2>/dev/null || (mkdir -p assets/www && tar -C $SITE --exclude=.git --exclude='*.apk' --exclude=README.md --exclude=./app --exclude=./android --exclude=./cpp --exclude=./tools -cf - . | tar -C assets/www -xf -)
python3 - <<'P'
from PIL import Image
import os
im=Image.open('/home/claude/khelaghor/icon.png').convert('RGBA')
for n,s in (('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)):
    d=f'res/mipmap-{n}-v4';os.makedirs(d,exist_ok=True);im.resize((s,s),Image.LANCZOS).save(d+'/icon.png')
P
javac -nowarn -source 8 -target 8 -bootclasspath $J -d out/c $(find src src-site -name '*.java') 2>&1 | grep -v warning || true
dalvik-exchange --dex --min-sdk-version=21 --output=out/classes.dex out/c
aapt package -f -M AndroidManifest.xml -S res -A assets -I $J --min-sdk-version 21 --target-sdk-version 36 --version-code $1 --version-name $2 -0 mp3 -0 webp -0 png -0 glb -F out/a.apk
(cd out && aapt add a.apk classes.dex >/dev/null); zipalign -f 4 out/a.apk out/b.apk
[ -f key.jks ] || keytool -genkeypair -keystore key.jks -alias khelaghor -keyalg RSA -keysize 3072 -validity 12000 -storepass "$(cat pass 2>/dev/null || (openssl rand -hex 12 | tee pass))" -dname "CN=SquadPlay, O=Toukir048, C=BD" 2>&1 | tail -1
apksigner sign --ks key.jks --ks-pass file:pass --min-sdk-version 21 --out SquadPlay.apk out/b.apk; apksigner verify --print-certs --min-sdk-version 21 -v SquadPlay.apk | head -8; ls -la SquadPlay.apk; aapt dump badging SquadPlay.apk | grep -E "package|sdkV|target|launch|permission"

# ---- the Google Play bundle: no installing of packages, the store does the updates ----
P=out/play; mkdir -p $P/c $P/base/manifest $P/base/dex
python3 - <<'Y'
import re
m=open('AndroidManifest.xml').read()
m=re.sub(r'\s*<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>','',m);m=re.sub(r'\s*<receiver [^>]*/>','',m)
open('out/play/AndroidManifest.xml','w').write(m)
Y
javac -nowarn -source 8 -target 8 -bootclasspath $J -d $P/c $(find src src-play -name '*.java') 2>&1 | grep -v warning || true
dalvik-exchange --dex --min-sdk-version=21 --output=$P/base/dex/classes.dex $P/c
aapt2 compile --dir res -o $P/res.zip
aapt2 link --proto-format -o $P/link.zip -I $J --manifest $P/AndroidManifest.xml --min-sdk-version 21 --target-sdk-version 36 --version-code $1 --version-name $2 $P/res.zip
(cd $P && unzip -qo link.zip -d base && mv base/AndroidManifest.xml base/manifest/ && cp -r ../../assets base/assets && cd base && zip -qr ../base.zip .)
rm -f SquadPlay.aab; java -jar /home/claude/dl/bundletool-all-1.18.1.jar build-bundle --modules=$P/base.zip --output=SquadPlay.aab
jarsigner -keystore key.jks -storepass:file pass -sigalg SHA256withRSA -digestalg SHA-256 SquadPlay.aab khelaghor >/dev/null; jarsigner -verify SquadPlay.aab | head -3; ls -la SquadPlay.aab
java -jar /home/claude/dl/bundletool-all-1.18.1.jar validate --bundle=SquadPlay.aab >/dev/null && java -jar /home/claude/dl/bundletool-all-1.18.1.jar dump manifest --bundle=SquadPlay.aab | grep -E "uses-permission|versionCode|targetSdk|receiver"
