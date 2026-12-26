package expo.modules.rakazophonon

import com.sun.jna.Callback
import com.sun.jna.Library
import com.sun.jna.Native
import com.sun.jna.Pointer
import com.sun.jna.Structure

/** Gradium's Kotlin/JNA binding for the Phonon C ABI. Keep one instance alive. */
internal class PhononTTS(modelDir: String, lang: String) : AutoCloseable {
  private var handle: Pointer? =
    lib.ptts_new(modelDir, 0, lang) ?: throw IllegalStateException(lib.ptts_last_error(null))
  private var onAudio: (FloatArray) -> Boolean = { true }
  private var thrown: Throwable? = null
  private val onFrame = Lib.FrameFn { pcm, n, _ ->
    try { onAudio(pcm.getFloatArray(0, n.toInt())) }
    catch (error: Throwable) { thrown = error; false }
  }
  val voices: List<String> get() = names(lib.ptts_voices(open()))
  fun setVoice(name: String) = check(lib.ptts_set_voice(open(), name))
  fun speak(text: String, callback: (FloatArray) -> Boolean) {
    require(text.isNotBlank()) { "Speech text is empty" }
    onAudio = callback
    thrown = null
    val result = Result()
    val ok = lib.ptts_speak(open(), text, onFrame, null, result)
    thrown?.let { thrown = null; throw it }
    check(ok)
  }
  override fun close() { handle?.let { lib.ptts_free(it) }; handle = null }
  private fun open() = handle ?: throw IllegalStateException("Phonon is closed")
  private fun check(ok: Byte) {
    if (ok.toInt() == 0) throw IllegalStateException(lib.ptts_last_error(handle))
  }
  private fun names(block: Pointer): List<String> {
    val result = mutableListOf<String>()
    var offset = 0L
    while (true) {
      val name = block.getString(offset, "UTF-8")
      if (name.isEmpty()) return result
      result += name
      offset += name.toByteArray(Charsets.UTF_8).size + 1
    }
  }
  @Structure.FieldOrder("frames", "samples", "ttfaMs", "totalMs")
  internal class Result : Structure() {
    @JvmField var frames: Int = 0
    @JvmField var samples: Long = 0
    @JvmField var ttfaMs: Double = 0.0
    @JvmField var totalMs: Double = 0.0
  }
  @Suppress("FunctionName")
  private interface Lib : Library {
    fun ptts_new(dir: String, unit: Int, lang: String): Pointer?
    fun ptts_speak(h: Pointer, text: String, cb: FrameFn, user: Pointer?, out: Result): Byte
    fun ptts_voices(h: Pointer): Pointer
    fun ptts_set_voice(h: Pointer, name: String): Byte
    fun ptts_last_error(h: Pointer?): String?
    fun ptts_free(h: Pointer)
    fun interface FrameFn : Callback { fun invoke(pcm: Pointer, n: Long, user: Pointer?): Boolean }
  }
  private companion object { val lib: Lib = Native.load("ptts_ffi", Lib::class.java) }
}
