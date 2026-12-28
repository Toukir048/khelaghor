#!/bin/bash
# Needs Emscripten (apt install emscripten). Writes game.js and game.wasm.
cd "$(dirname "$0")" && emcc main.cpp -O3 -std=c++17 -ffast-math -fno-exceptions -fno-rtti -flto -Wall -Wno-unused-function -s USE_WEBGL2=1 -s MIN_WEBGL_VERSION=2 -s MAX_WEBGL_VERSION=2 -s FULL_ES3=0 -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=33554432 -s MODULARIZE=1 -s EXPORT_NAME=FireCircle -s ENVIRONMENT=web -s FILESYSTEM=0 -s EXPORTED_RUNTIME_METHODS='["GL","HEAPU8","HEAPF32"]' -s EXPORTED_FUNCTIONS='["_malloc"]' -o game.js && ls -la game.js game.wasm
