#!/usr/bin/env bash
# Складає сайт у _site: сторінка, ONNX Runtime Web і модель
set -euo pipefail
rm -rf _site && mkdir -p _site/ort _site/licenses
cp static/* _site/
npm pack onnxruntime-web@1.22.0 --silent >/dev/null
tar -xzf onnxruntime-web-1.22.0.tgz
cp package/dist/ort.wasm.min.js package/dist/ort-wasm-simd-threaded.{mjs,wasm} _site/ort/
rm -rf package onnxruntime-web-1.22.0.tgz
curl -fsSL -o _site/model.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx
echo "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a  _site/model.onnx" | sha256sum -c -
curl -fsSL -o _site/ben2.onnx https://huggingface.co/PramaLLC/BEN2/resolve/main/BEN2_Base.onnx
echo "22cea62108ff53b7ccc20f7a008bf30494228d84b1687f29ecbe76936a998101  _site/ben2.onnx" | sha256sum -c -
curl -fsSL -o _site/licenses/SAM-2-LICENSE.txt https://raw.githubusercontent.com/facebookresearch/sam2/main/LICENSE
echo "c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4  _site/licenses/SAM-2-LICENSE.txt" | sha256sum -c -
curl -fsSL -o _site/licenses/BEN2-LICENSE.txt https://raw.githubusercontent.com/PramaLLC/BEN2/main/LICENSE
echo "a4843132cbd56c50f20ae008739d85b7563d38905fd692a337af52ad588c581a  _site/licenses/BEN2-LICENSE.txt" | sha256sum -c -
curl -fsSL -o _site/upscale.onnx https://huggingface.co/techycoder/realesrgan-general-x4v3/resolve/main/realesr-general-x4v3-dn50.onnx \
 && echo "152a44621a7906878d0a580c0347e8bcce78bafeb949af99383fba13e81f253a  _site/upscale.onnx" | sha256sum -c - \
 || { echo "UPSCALE MODEL NOT AVAILABLE: only the fast method will work"; rm -f _site/upscale.onnx; }
for spec in \
 "vision_encoder_q4f16.onnx:vision_encoder_q4f16.onnx:c4092f4c02a369a94b65718ba9fd274c0dc8923e4fa10e55bc908633d4a4a794" \
 "vision_encoder_q4f16.onnx_data:vision_encoder_q4f16.onnx_data:48c3dc2795f70c855fc35061b9f49431d50762c00af8c644380781f2a20eb187" \
 "prompt_encoder_mask_decoder_q4f16.onnx:prompt_encoder_mask_decoder_q4f16.onnx:0ff3ee0406764a4c5e8f05c1b5d59de4ec292c7c2a13d64f08a7d37a2d9f697b" \
 "prompt_encoder_mask_decoder_q4f16.onnx_data:prompt_encoder_mask_decoder_q4f16.onnx_data:8b204a80f601cf580f81ede775a096ecbb0c25f3d49ea592b6364ac7d67cc3d0"; do
 IFS=: read -r src dst sha <<<"$spec"
 curl -fsSL -o "_site/$dst" "https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX/resolve/main/onnx/$src"
 echo "$sha  _site/$dst" | sha256sum -c -
done
