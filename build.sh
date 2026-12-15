#!/usr/bin/env bash
# Складає сайт у _site: сторінка, ONNX Runtime Web і модель
set -euo pipefail
rm -rf _site && mkdir -p _site/ort
cp static/* _site/
npm pack onnxruntime-web@1.22.0 --silent >/dev/null
tar -xzf onnxruntime-web-1.22.0.tgz
cp package/dist/ort.wasm.min.js package/dist/ort-wasm-simd-threaded.{mjs,wasm} _site/ort/
rm -rf package onnxruntime-web-1.22.0.tgz
curl -fsSL -o _site/model.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx
echo "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a  _site/model.onnx" | sha256sum -c -
