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
for spec in "mobile_sam_image_encoder.onnx:sam_encoder.onnx:580f5fb648ea1062c0aabc26217aed56921985f03f0cbbd852bba81d760cc749" "sam_mask_decoder_single.onnx:sam_decoder.onnx:93915fc7c993ab9d59ab8c9ccd3bce37f7509c81ab4150a74abd4d2abbd8570d"; do
 IFS=: read -r src dst sha <<<"$spec"; ok=0
 for repo in Acly/MobileSAM t9749/mobilesam-onnx; do
  if curl -fsSL -o "_site/$dst" "https://huggingface.co/$repo/resolve/main/$src" && echo "$sha  _site/$dst" | sha256sum -c - >/dev/null; then ok=1; break; fi
 done
 [ $ok = 1 ] || { echo "AI BRUSH MODEL NOT AVAILABLE: $dst"; rm -f "_site/$dst"; }
done
