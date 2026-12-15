#!/bin/sh
# Downloads the default ASR model (NVIDIA Parakeet TDT 0.6B v3, int8) and the
# Silero VAD model into $1 (default: ./models), skipping files that exist.
set -eu

MODELS_DIR=${1:-models}
RELEASES=https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models
ASR_MODEL=${ASR_MODEL_ARCHIVE:-sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8}

mkdir -p "$MODELS_DIR"

if [ ! -f "$MODELS_DIR/silero_vad.onnx" ]; then
  echo "Downloading silero_vad.onnx"
  curl -fsSL -o "$MODELS_DIR/silero_vad.onnx.tmp" "$RELEASES/silero_vad.onnx"
  mv "$MODELS_DIR/silero_vad.onnx.tmp" "$MODELS_DIR/silero_vad.onnx"
fi

if [ ! -f "$MODELS_DIR/$ASR_MODEL/tokens.txt" ]; then
  echo "Downloading $ASR_MODEL"
  rm -rf "$MODELS_DIR/$ASR_MODEL"
  curl -fsSL "$RELEASES/$ASR_MODEL.tar.bz2" | tar -xj -C "$MODELS_DIR"
fi
