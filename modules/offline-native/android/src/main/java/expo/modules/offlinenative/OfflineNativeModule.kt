package expo.modules.offlinenative

import android.app.ActivityManager
import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest

class OfflineNativeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("ERR_NO_CONTEXT", "React context is not available", null)

  override fun definition() = ModuleDefinition {
    Name("OfflineNative")

    // Free and total RAM as Android reports it. availBytes is what matters before loading a model.
    AsyncFunction("getMemoryInfo") {
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = ActivityManager.MemoryInfo()
      am.getMemoryInfo(info)
      mapOf(
        "totalBytes" to info.totalMem.toDouble(),
        "availBytes" to info.availMem.toDouble(),
        "thresholdBytes" to info.threshold.toDouble(),
        "lowMemory" to info.lowMemory
      )
    }

    // Streamed SHA-256 of a local file (accepts a plain path or file:// URI). Runs off the JS thread.
    AsyncFunction("sha256File") { pathOrUri: String ->
      val path = if (pathOrUri.startsWith("file://")) Uri.parse(pathOrUri).path ?: pathOrUri else pathOrUri
      val file = File(path)
      if (!file.exists()) {
        throw CodedException("ERR_FILE_NOT_FOUND", "File not found: $path", null)
      }
      val digest = MessageDigest.getInstance("SHA-256")
      val buffer = ByteArray(1024 * 1024)
      FileInputStream(file).use { input ->
        while (true) {
          val read = input.read(buffer)
          if (read < 0) break
          digest.update(buffer, 0, read)
        }
      }
      digest.digest().joinToString("") { "%02x".format(it) }
    }
  }
}
