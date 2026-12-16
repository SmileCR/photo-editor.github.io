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
curl -fsSL -o _site/upscale.onnx https://huggingface.co/techycoder/realesrgan-general-x4v3/resolve/main/realesr-general-x4v3-dn50.onnx \
 && echo "152a44621a7906878d0a580c0347e8bcce78bafeb949af99383fba13e81f253a  _site/upscale.onnx" | sha256sum -c - \
 || { echo "UPSCALE MODEL NOT AVAILABLE: only the fast method will work"; rm -f _site/upscale.onnx; }
