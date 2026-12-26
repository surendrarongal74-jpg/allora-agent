# Real-time and on-device voice

## Current behavior

Mobile calls use the existing call session, on-device dictation where available, a server transcription fallback, and the configured speech provider for replies. The microphone is intentionally closed while a reply is playing. This is robust turn-taking, but it is not full-duplex speech-to-speech.

The mobile call surface now presents the existing states more clearly: listening, thinking, speaking, and muted. It keeps the existing mute, transcript, settings, hang-up, background-call, and call-session behavior.

## Full-duplex provider capability

A full-duplex voice engine is not a drop-in replacement for the current text-to-speech or transcription endpoints. It owns a continuous bidirectional audio session and must be integrated as a distinct optional capability behind the provider-neutral adapter boundary.

Required adapter contract:

- Open an authenticated, short-lived session for the active user, space, bot, and call.
- Stream microphone audio upstream while receiving generated audio downstream.
- Emit partial and final transcript events separately from audio frames.
- Support barge-in: incoming speech can interrupt generated speech without ending the call.
- Expose connection, buffering, and recoverable error states.
- Close the upstream session and discard buffers on hang-up, sign-out, space switch, consent revocation, or network loss.
- Keep provider credentials and session bootstrap on the server. Never ship provider secrets in the mobile bundle.
- Require explicit consent before audio is sent to a hosted provider, and explain any provider-side retention or billing.

The mobile call controller should consume a provider-neutral realtime session interface. The existing turn-based call loop remains the fallback for providers that do not advertise full-duplex support. Do not infer capability from a provider ID or a string returned by the provider.

## On-device speech

On-device text-to-speech is a separate capability from speech recognition and from a full conversational model. A compact TTS model can read generated text offline, but it does not by itself understand speech, reason, or handle interruptions. Keep it behind an optional device-voice adapter and preserve the current system-voice fallback.

Before bundling any downloaded weights:

- Verify the exact model and codec license for commercial distribution. Some small English-only checkpoints are non-commercial.
- Confirm language coverage. The 11.5 MB example in the reference material is English-only and must not be presented as multilingual.
- Benchmark cold start, time-to-first-audio, memory, battery, and thermal behavior on supported Android devices.
- Download weights only after the user opts in, verify their checksum, store them in app-private storage, and offer removal.
- Keep model execution local. Do not upload text or audio as a side effect of local synthesis.

## Rollout sequence

1. Ship the improved call surface with the existing, tested call engine.
2. Add a provider-neutral realtime-session contract and deterministic mock tests.
3. Add one opt-in server adapter for a full-duplex engine, gated by deployment configuration and consent.
4. Add mobile streaming transport, reconnect handling, barge-in, and transcript synchronization.
5. Add a separately licensed on-device TTS adapter after device benchmarks and language validation.

Until steps 2–4 are implemented and tested, the UI must not claim that simultaneous listening and speaking is active. The current animated waveform is an activity indicator, not a microphone-level visualization.
