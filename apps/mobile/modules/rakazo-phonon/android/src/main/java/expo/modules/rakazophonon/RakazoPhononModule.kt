package expo.modules.rakazophonon

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.system.Os
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

class RakazoPhononModule : Module() {
  private val stopRequested = AtomicBoolean(false)
  @Volatile private var activeTrack: AudioTrack? = null
  @Volatile private var tts: PhononTTS? = null
  private val lock = Any()

  override fun definition() = ModuleDefinition {
    Name("RakazoPhonon")
    Events("onModelProgress")

    Function("status") {
      val context = appContext.reactContext ?: return@Function mapOf("available" to false, "installed" to false)
      val installed = PhononModelInstaller(context).isInstalled()
      mapOf("available" to true, "installed" to installed, "language" to if (installed) "en" else null, "sampleRate" to 24000)
    }

    AsyncFunction("installModel") {
      val context = appContext.reactContext ?: error("Android context is unavailable")
      PhononModelInstaller(context).install { received, total, file ->
        sendEvent("onModelProgress", mapOf("receivedBytes" to received, "totalBytes" to total, "file" to file))
      }
      mapOf("installed" to true, "language" to "en")
    }

    AsyncFunction("speak") { text: String ->
      require(text.isNotBlank()) { "Speech text is empty" }
      val context = appContext.reactContext ?: error("Android context is unavailable")
      synchronized(lock) {
        val installer = PhononModelInstaller(context)
        check(installer.isInstalled()) { "Download the offline English voice before using it" }
        stopRequested.set(false)
        if (tts == null) {
          try { Os.setenv("RAYON_NUM_THREADS", "2", true) } catch (_: Throwable) {}
          tts = PhononTTS(installer.modelDirectory.absolutePath, "en")
        }
        val minimum = AudioTrack.getMinBufferSize(24000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT).coerceAtLeast(4096)
        val track = AudioTrack.Builder()
          .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
          .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_FLOAT).setSampleRate(24000).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
          .setBufferSizeInBytes(minimum * 2)
          .setTransferMode(AudioTrack.MODE_STREAM)
          .build()
        activeTrack = track
        try {
          track.play()
          tts?.speak(text) { pcm ->
            if (stopRequested.get()) return@speak false
            var offset = 0
            while (offset < pcm.size && !stopRequested.get()) {
              val written = track.write(pcm, offset, pcm.size - offset, AudioTrack.WRITE_BLOCKING)
              if (written <= 0) return@speak false
              offset += written
            }
            offset == pcm.size && !stopRequested.get()
          }
        } finally {
          try { track.pause(); track.flush(); track.stop() } catch (_: Throwable) {}
          track.release()
          activeTrack = null
        }
        mapOf("spoken" to !stopRequested.get(), "sampleRate" to 24000)
      }
    }

    Function("stop") {
      stopRequested.set(true)
      try { activeTrack?.pause(); activeTrack?.flush() } catch (_: Throwable) {}
      true
    }

    AsyncFunction("unload") {
      stopRequested.set(true)
      try { activeTrack?.pause(); activeTrack?.flush() } catch (_: Throwable) {}
      synchronized(lock) {
        tts?.close()
        tts = null
      }
      true
    }

    OnDestroy {
      stopRequested.set(true)
      try { activeTrack?.pause(); activeTrack?.flush() } catch (_: Throwable) {}
      synchronized(lock) {
        try { activeTrack?.release() } catch (_: Throwable) {}
        activeTrack = null
        tts?.close()
        tts = null
      }
    }
  }
}
