package dev.andikune.vairaio

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class VairaUpdateModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "VairaUpdateInstaller"

  @ReactMethod
  fun downloadAndInstall(url: String, version: String, promise: Promise) {
    try {
      val uri = Uri.parse(url)
      if (uri.scheme != "https" || uri.host !in setOf("github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")) {
        promise.reject("INVALID_UPDATE_URL", "Tautan APK bukan berasal dari GitHub Releases.")
        return
      }
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O &&
        !context.packageManager.canRequestPackageInstalls()) {
        val intent = android.content.Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES)
        intent.data = Uri.parse("package:${context.packageName}")
        intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        promise.reject("INSTALL_PERMISSION_REQUIRED", "Izinkan pemasangan aplikasi dari sumber ini, lalu tekan Update kembali.")
        return
      }
      val request = DownloadManager.Request(uri)
        .setTitle("V A I R A  A I · v$version")
        .setDescription("Mengunduh pembaruan aplikasi…")
        .setMimeType("application/vnd.android.package-archive")
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        .setAllowedOverMetered(true)
        .setAllowedOverRoaming(false)
        .setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, "VAIRA-AI-v$version.apk")
      val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
      val downloadId = manager.enqueue(request)
      context.getSharedPreferences("vaira_update", Context.MODE_PRIVATE)
        .edit().putLong("pending_download_id", downloadId).apply()
      promise.resolve(downloadId.toDouble())
    } catch (error: Exception) {
      promise.reject("UPDATE_DOWNLOAD_FAILED", error.message ?: "Unduhan pembaruan gagal.", error)
    }
  }
}
