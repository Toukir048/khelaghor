#!/bin/bash
# Needs Emscripten (apt install emscripten). engine.cpp: Fire Circle. stage.cpp: Hide and Seek.
cd "$(dirname "$0")"; F=(-O3 -std=c++17 -ffast-math -fno-exceptions -fno-rtti -flto -Wall -Wno-unused-function -s USE_WEBGL2=1 -s MIN_WEBGL_VERSION=2 -s MAX_WEBGL_VERSION=2 -s FULL_ES3=0 -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=33554432 -s MODULARIZE=1 -s ENVIRONMENT=web -s FILESYSTEM=0 -s EXPORTED_RUNTIME_METHODS='["GL","HEAPU8","HEAPF32"]' -s EXPORTED_FUNCTIONS='["_malloc"]')
one() { emcc $1.cpp "${F[@]}" -s EXPORT_NAME=$2 -o $1.js && ls -la $1.js $1.wasm; }
[ -n "$1" ] && { [ "$1" = stage ] && one stage SquadStage || one engine SquadEngine; } || { one engine SquadEngine; one stage SquadStage; }
