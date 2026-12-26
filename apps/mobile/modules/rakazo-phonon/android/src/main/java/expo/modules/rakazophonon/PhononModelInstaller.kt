package expo.modules.rakazophonon

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Installs the public Apache-2.0 Phonon 31m English checkpoint into private app storage. */
internal class PhononModelInstaller(private val context: Context) {
  companion object {
    const val MODEL_REPO = "gradium/phonon-31m-en"
    private const val HUB = "https://huggingface.co"
    private val REQUIRED = listOf("config.json", "tokenizer.json", "model.q8.gguf")
    private const val MAX_FILE_BYTES = 100L * 1024L * 1024L
  }
  private val root = File(context.filesDir, "phonon")
  val modelDirectory = File(root, "phonon-31m-en")
  fun isInstalled(): Boolean =
    File(modelDirectory, "config.json").isFile &&
      File(modelDirectory, "tokenizer.json").isFile &&
      File(modelDirectory, "model.q8.gguf").isFile &&
      File(modelDirectory, ".verified-revision").isFile

  fun install(onProgress: (Long, Long, String) -> Unit = { _, _, _ -> }) {
    if (isInstalled()) return
    if (!root.exists() && !root.mkdirs()) error("Cannot create private model directory")
    val info = getJson("$HUB/api/models/$MODEL_REPO")
    val revision = info.optString("sha")
    require(revision.matches(Regex("[a-f0-9]{40}"))) { "Model revision is unavailable" }
    val tree = getJsonArray("$HUB/api/models/$MODEL_REPO/tree/$revision?recursive=true&expand=true")
    val entries = mutableMapOf<String, JSONObject>()
    for (i in 0 until tree.length()) {
      val item = tree.getJSONObject(i)
      entries[item.optString("path")] = item
    }
    val files = REQUIRED + listOf("default-voice.safetensors").filter { entries.containsKey(it) }
    val staging = File(root, ".phonon-installing")
    staging.deleteRecursively()
    check(staging.mkdirs()) { "Cannot create model staging directory" }
    try {
      val total = files.sumOf { entries[it]?.optLong("size", 0L) ?: 0L }
      var completed = 0L
      for (name in files) {
        val entry = entries[name] ?: error("Phonon checkpoint is missing $name")
        val expectedOid = entry.optString("oid")
        require(expectedOid.isNotBlank()) { "No integrity metadata for $name" }
        val lfs = entry.optJSONObject("lfs")
        val lfsOid = lfs?.optString("sha256")?.takeIf { it.isNotBlank() }
          ?: lfs?.optString("oid")?.removePrefix("sha256:")?.takeIf { it.isNotBlank() }
        val expectedSha256 = lfsOid?.takeIf { it.matches(Regex("[a-fA-F0-9]{64}")) }
        val declaredSize = entry.optLong("size", -1L)
        require(declaredSize in 1..MAX_FILE_BYTES) { "Unexpected file size for $name" }
        val target = File(staging, name)
        target.parentFile?.mkdirs()
        val url = "$HUB/$MODEL_REPO/resolve/$revision/$name?download=true"
        download(url, target, declaredSize) { received -> onProgress(completed + received, total, name) }
        val actual = if (expectedSha256 != null) sha256(target) else gitBlobSha1(target)
        val expected = expectedSha256 ?: expectedOid
        require(actual.equals(expected, ignoreCase = true)) { "Checksum verification failed for $name" }
        completed += target.length()
        onProgress(completed, total, name)
      }
      File(staging, ".verified-revision").writeText(revision)
      val previous = File(root, ".phonon-previous")
      previous.deleteRecursively()
      if (modelDirectory.exists()) check(modelDirectory.renameTo(previous)) { "Cannot replace old model" }
      check(staging.renameTo(modelDirectory)) { "Cannot activate downloaded model" }
      previous.deleteRecursively()
    } catch (error: Throwable) {
      staging.deleteRecursively()
      throw error
    }
  }

  private fun getJson(url: String) = JSONObject(readResponse(url))
  private fun getJsonArray(url: String) = JSONArray(readResponse(url))
  private fun readResponse(url: String): String {
    val connection = URL(url).openConnection() as HttpURLConnection
    connection.connectTimeout = 20_000
    connection.readTimeout = 30_000
    connection.setRequestProperty("User-Agent", "ALLORA-Android/1.0")
    try {
      check(connection.responseCode in 200..299) { "Model metadata request failed (${connection.responseCode})" }
      return connection.inputStream.bufferedReader().use { it.readText() }
    } finally { connection.disconnect() }
  }
  private fun download(url: String, target: File, expectedSize: Long, progress: (Long) -> Unit) {
    val connection = URL(url).openConnection() as HttpURLConnection
    connection.connectTimeout = 20_000
    connection.readTimeout = 60_000
    connection.instanceFollowRedirects = true
    connection.setRequestProperty("User-Agent", "ALLORA-Android/1.0")
    val part = File(target.parentFile, target.name + ".part")
    try {
      check(connection.responseCode in 200..299) { "Model download failed (${connection.responseCode})" }
      val responseSize = connection.contentLengthLong
      if (responseSize > 0) require(responseSize == expectedSize) { "Unexpected download size for ${target.name}" }
      connection.inputStream.use { input ->
        FileOutputStream(part).use { output ->
          val buffer = ByteArray(64 * 1024)
          var total = 0L
          while (true) {
            val count = input.read(buffer)
            if (count == -1) break
            total += count
            require(total <= MAX_FILE_BYTES && total <= expectedSize) { "Download exceeded expected size" }
            output.write(buffer, 0, count)
            progress(total)
          }
          output.fd.sync()
          require(total == expectedSize) { "Incomplete model file: ${target.name}" }
        }
      }
      check(part.renameTo(target)) { "Cannot finalize ${target.name}" }
    } finally { part.delete(); connection.disconnect() }
  }
  private fun sha256(file: File) = digest(file, "SHA-256", null)
  private fun gitBlobSha1(file: File) =
    digest(file, "SHA-1", "blob ${file.length()}\u0000".toByteArray(Charsets.UTF_8))
  private fun digest(file: File, algorithm: String, prefix: ByteArray?): String {
    val digest = MessageDigest.getInstance(algorithm)
    prefix?.let(digest::update)
    file.inputStream().buffered().use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        val count = input.read(buffer)
        if (count == -1) break
        digest.update(buffer, 0, count)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }
}
