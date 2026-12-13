#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
node build.js
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
app="$dir/disk/Fretcut.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" dist
cp Fretcut.html LICENSE "$app/Contents/Resources/"
cp mac/Info.plist "$app/Contents/"
cache="${SWIFT_MODULE_CACHE:-$dir/modules}"
swift -module-cache-path "$cache" mac/art/icon.swift "$dir/1024.png"
for size in 16 32 64 128 256 512; do
  sips -Z "$size" "$dir/1024.png" --out "$dir/$size.png" >/dev/null
done
node mac/art/pack.js "$dir" "$app/Contents/Resources/Fretcut.icns"
for arch in arm64 x86_64; do
  swiftc -swift-version 5 -module-cache-path "$cache" -O -target "$arch-apple-macosx14.0" mac/*.swift -o "$dir/$arch"
done
lipo -create "$dir/arm64" "$dir/x86_64" -output "$app/Contents/MacOS/Fretcut"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
ln -s /Applications "$dir/disk/Applications"
hdiutil makehybrid -hfs -hfs-volume-name Fretcut -o "$dir/Fretcut.dmg" "$dir/disk"
hdiutil convert "$dir/Fretcut.dmg" -format UDZO -o "$dir/packed.dmg"
hdiutil verify "$dir/packed.dmg"
ditto "$app" dist/Fretcut.app
ditto "$dir/packed.dmg" dist/Fretcut.dmg
shasum -a 256 dist/Fretcut.dmg
