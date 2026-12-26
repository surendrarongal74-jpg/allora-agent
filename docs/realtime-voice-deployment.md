# ALLORA realtime voice deployment and model policy

This document describes the deployable boundary for optional full-duplex speech and on-device TTS. The normal call engine remains available when either optional capability is absent.

## 1. NVIDIA PersonaPlex

PersonaPlex is a separate inference service, not an Android library. It is a 7B speech-to-speech model. The official NVIDIA server requires the model terms to be accepted on Hugging Face and an HF token; it listens on port 8998 by default. The official model code is MIT, while the weights use the NVIDIA Open Model License.

### Deployment requirements

- Use a dedicated GPU inference host. Do not run the 7B model inside the mobile app or the normal low-cost API container.
- Pin the NVIDIA/personaplex source revision, model revision, CUDA/PyTorch stack and container digest before production rollout.
- Store HF_TOKEN and any service credentials in the deployment secret manager, never in the app bundle or Git.
- Keep the inference service private. Expose it only through an authenticated ALLORA realtime gateway that validates the user's session, space, call ownership, consent, quotas and rate limits.
- Use WSS/TLS. A model server's demo UI or temporary self-signed certificate is not a production mobile API.
- End a session and release GPU resources on hang-up, sign-out, space switch, consent revocation, idle timeout or failed authorization.
- Do not forward the user's raw account token to the inference provider. The API should mint a short-lived, single-call session credential.

The NVIDIA repository also includes a vLLM-Omni high-concurrency example with a realtime WebSocket route. Treat that route as a deployment-specific adapter, not as a stable generic API. Pin and test the exact server version and event schema before connecting the app.

### Required app/server event contract

The mobile client must exchange binary PCM/Opus frames over one duplex session and receive typed control events:

- `session.ready`: negotiated sample rate, codec, channel count and session expiry.
- `input.audio`: client audio frames with monotonic sequence numbers.
- `output.audio`: generated audio frames with sequence numbers.
- `transcript.partial` and `transcript.final`: recognized user speech and assistant speech.
- `turn.interrupted`: assistant output was cut off by incoming user speech.
- `session.error` and `session.closed`: recoverable and terminal states.

The gateway must preserve backpressure, bound queued audio, reject oversized frames, and avoid logging audio or transcripts by default. The mobile UI must only show true barge-in as enabled after a live provider session confirms that capability. The existing turn-based call loop remains the fallback.

## 2. Phonon on-device TTS

Use `gradium/phonon-31m-en` as the initial commercial-safe English checkpoint: the Phonon runtime is MIT OR Apache-2.0 and the 31m model is Apache-2.0. Do not bundle the 4.5m, 6.8m, 13m, 40m or multilingual checkpoints in a commercial ALLORA build unless their separate model/voice terms have been cleared; the currently listed variants use CC BY-NC 4.0.

Official Android runtime integration:

- Runtime repository: `https://github.com/gradium-ai/xn-ptts`
- Android CPU binding: `android/PhononTTS.kt` plus `libptts_ffi.so`
- Required ABIs: `arm64-v8a` and `x86_64`; do not ship unsupported 32-bit ABIs.
- The upstream Android guide requires Rust, cargo-ndk and Android NDK to build the native library. Add the JNA dependency and keep its classes in R8 builds.
- Download the model checkpoint on explicit opt-in into app-private storage. Verify SHA-256 before loading; provide a remove-model action.
- Keep one loaded TTS handle on a dedicated worker thread. Stream 24 kHz mono float PCM to AudioTrack; never block the UI thread.
- Do not assume the English checkpoint speaks Hindi or other Indian languages. Route unsupported languages to the existing device/cloud voice and clearly label the selected engine.

The model is not placed in this repository or APK. The Android binding must not be enabled until the native library is built for the release ABIs and the model download, checksum, cancellation, audio output and cleanup tests pass.

## 3. Real microphone waveform

The mobile fallback recorder reports its actual recorder metering value through the call session. The UI normalizes it to 0–1 and drives the listening waveform from that measurement. When the OS speech-recognition path does not expose a meter, the UI falls back to its activity animation; it must not present that animation as a measured microphone signal.

## 4. Device validation gate

Before enabling a local model or realtime service by default, record measurements on physical devices:

| Measurement | Required cases |
| --- | --- |
| Model load time | first load, warm load, interrupted load |
| Time to first audio | short and long utterances |
| Real-time factor | sustained speech and repeated turns |
| Memory | idle, loaded model, active synthesis |
| Battery and thermals | 10-minute and 30-minute sessions |
| Audio quality | clipping, underruns, Bluetooth route changes |
| Stability | background/foreground, screen lock, call interruption, low storage |
| Compatibility | minimum supported Android, mid-range device, recent flagship |
| Privacy | airplane mode for local TTS; network inspection for local-only mode |

Do not publish numeric performance claims until measured on the target device matrix. Keep local TTS opt-in and remove its checkpoint cleanly when disabled.
