#!/bin/bash
# usage: build.sh versionCode versionName
set -e; cd /home/claude/android; SITE=/home/claude/khelaghor; J=/usr/lib/android-sdk/platforms/android-23/android.jar; export JAVA_TOOL_OPTIONS=
v(){ grep -oE "$1" "$2" | head -1 | sed 's/.*?//;s/`.*//;s/'"'"'.*//'; }
T=$(v 'textures/\$\{file\}\.webp\?v=[0-9]+' $SITE/js/surface.js); A=$(v 'audio/\$\{k\}\.mp3\?v=[0-9]+' $SITE/js/people.js); M=$(v 'models/moves\.json\?v=[0-9]+' $SITE/js/people.js); echo "packed: $T $A $M"; [ -n "$T" ] && [ -n "$A" ] && [ -n "$M" ]
echo "package io.github.toukir048.khelaghor; class Packed { static final String TEXTURES = \"$T\", AUDIO = \"$A\", MOVES = \"$M\", MODELS = \"\"; }" > src/io/github/toukir048/khelaghor/Packed.java
rm -rf out assets; mkdir -p out/c assets; rsync -a --exclude .git --exclude '*.apk' --exclude README.md --exclude /app --exclude /android $SITE/ assets/www/ 2>/dev/null || (mkdir -p assets/www && tar -C $SITE --exclude=.git --exclude='*.apk' --exclude=README.md --exclude=./app --exclude=./android -cf - . | tar -C assets/www -xf -)
python3 - <<'P'
from PIL import Image
import os
im=Image.open('/home/claude/khelaghor/icon.png').convert('RGBA')
for n,s in (('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)):
    d=f'res/mipmap-{n}-v4';os.makedirs(d,exist_ok=True);im.resize((s,s),Image.LANCZOS).save(d+'/icon.png')
P
javac -nowarn -source 8 -target 8 -bootclasspath $J -d out/c $(find src -name '*.java') 2>&1 | grep -v warning || true
dalvik-exchange --dex --min-sdk-version=21 --output=out/classes.dex out/c
aapt package -f -M AndroidManifest.xml -S res -A assets -I $J --min-sdk-version 21 --target-sdk-version 34 --version-code $1 --version-name $2 -0 mp3 -0 webp -0 png -0 glb -F out/a.apk
(cd out && aapt add a.apk classes.dex >/dev/null); zipalign -f 4 out/a.apk out/b.apk
[ -f key.jks ] || keytool -genkeypair -keystore key.jks -alias khelaghor -keyalg RSA -keysize 3072 -validity 12000 -storepass "$(cat pass 2>/dev/null || (openssl rand -hex 12 | tee pass))" -dname "CN=Khelaghor, O=Toukir048, C=BD" 2>&1 | tail -1
apksigner sign --ks key.jks --ks-pass file:pass --min-sdk-version 21 --out Khelaghor.apk out/b.apk; apksigner verify --print-certs --min-sdk-version 21 -v Khelaghor.apk | head -8; ls -la Khelaghor.apk; aapt dump badging Khelaghor.apk | grep -E "package|sdkV|target|launch|permission"
