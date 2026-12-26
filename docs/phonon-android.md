# Phonon offline English voice on Android

ALLORA uses Gradium's official xn-ptts CPU runtime through its Android C ABI and Kotlin/JNA wrapper.

## Model and scope

- Model: gradium/phonon-31m-en (English only).
- Model licence: Apache-2.0. Do not substitute Phonon 40m or other gated/non-commercial checkpoints in the commercial app.
- Output: 24 kHz mono float PCM.
- The checkpoint is downloaded on demand into app-private storage; it is not bundled in the APK.
- Required files: config.json, tokenizer.json and model.q8.gguf. The optional default voice is downloaded when present.
- Each downloaded file is checked against the immutable Hugging Face revision's Git/LFS object hash before activation.

## Native build

The local Expo module builds the upstream CPU library for arm64-v8a and x86_64. Android NDK, Rust and cargo-ndk are required. Gradle invokes build-phonon-android.sh automatically when the native libraries are missing.

Run the normal mobile Android build:

    cd apps/mobile
    pnpm android

The script pins gradium-ai/xn-ptts to commit b1826d1aeb181fc85f134d3e78409ae0fd1b9e1e and uses generic ARM64 kernels for compatibility with older devices. Use Android NDK r28 or newer for 16 KB page alignment.

## Runtime

- The native model is loaded once and reused.
- Inference runs off the UI thread with two Rayon workers.
- AudioTrack plays mono float PCM at 24 kHz.
- Stop cancels the native callback and flushes the player.
- Model downloads are atomic: incomplete or checksum-invalid files never become active.
- The Expo bridge exposes status, download progress, speak, stop and unload.

## Product limitations

This checkpoint speaks English only. ALLORA must continue using its existing on-device speech engine for other languages. Do not claim multilingual offline speech from this model. Real-device latency, memory, battery and thermal measurements are still required before enabling it by default.

## Upstream references

- https://github.com/gradium-ai/xn-ptts
- https://github.com/gradium-ai/xn-ptts/blob/main/android/README.md
- https://github.com/gradium-ai/xn-ptts/blob/main/ptts-ffi/README.md
- https://huggingface.co/gradium/phonon-31m-en
