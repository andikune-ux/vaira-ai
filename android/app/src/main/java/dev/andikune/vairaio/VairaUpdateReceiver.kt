package dev.andikune.vairaio

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.widget.Toast
import java.io.File
import java.security.MessageDigest
import java.util.zip.ZipFile

class VairaUpdateReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
    val completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
    val prefs = context.getSharedPreferences("vaira_update", Context.MODE_PRIVATE)
    if (completedId == -1L || completedId != prefs.getLong("pending_download_id", -2L)) return
    try {
      val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
      val query = DownloadManager.Query().setFilterById(completedId)
      manager.query(query).use { cursor ->
        if (!cursor.moveToFirst()) error("Data unduhan tidak ditemukan.")
        val status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
        if (status != DownloadManager.STATUS_SUCCESSFUL) {
          val reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
          error("Unduhan VAIRA AI gagal (kode $reason).")
        }
      }
      val apkUri: Uri = manager.getUriForDownloadedFile(completedId) ?: error("File APK hasil unduhan tidak ditemukan.")
      val temp = File(context.cacheDir, "vaira-update-${completedId}.apk")
      context.contentResolver.openInputStream(apkUri)?.use { input ->
        temp.outputStream().use { output -> input.copyTo(output) }
      } ?: error("APK hasil unduhan tidak dapat dibaca.")
      try {
        val expectedSize = prefs.getLong("expected_size", -1L)
        check(expectedSize > 0 && temp.length() == expectedSize) { "Ukuran APK tidak cocok. APK ditolak." }
        check(sha256(temp) == prefs.getString("expected_sha256", null)) { "Checksum SHA-256 tidak cocok. APK ditolak." }
        val abi = prefs.getString("expected_abi", null) ?: error("Metadata ABI hilang.")
        val archive = context.packageManager.getPackageArchiveInfo(temp.absolutePath, signingFlags()) ?: error("APK tidak valid.")
        check(archive.packageName == context.packageName) { "Package ID APK tidak cocok." }
        val build = if (Build.VERSION.SDK_INT >= 28) archive.longVersionCode else {
          @Suppress("DEPRECATION") archive.versionCode.toLong()
        }
        check(build == prefs.getLong("expected_build", -1L)) { "Nomor build APK tidak cocok dengan metadata rilis." }
        val hasAbi = ZipFile(temp).use { zip ->
          zip.entries().asSequence().any { it.name.startsWith("lib/$abi/") && it.name.endsWith(".so") }
        }
        check(hasAbi) { "APK bukan varian $abi." }
        val installed = context.packageManager.getPackageInfo(context.packageName, signingFlags())
        check(signers(archive) == signers(installed)) { "Sertifikat APK berbeda dari aplikasi terpasang." }
      } finally {
        temp.delete()
      }
      val install = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(apkUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      context.startActivity(install)
      prefs.edit().clear().apply()
    } catch (error: Exception) {
      prefs.edit().clear().apply()
      Toast.makeText(context, error.message ?: "APK VAIRA AI gagal diverifikasi.", Toast.LENGTH_LONG).show()
    }
  }

  @Suppress("DEPRECATION")
  private fun signingFlags(): Int = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES

  @Suppress("DEPRECATION")
  private fun signers(info: PackageInfo): Set<String> {
    val signatures = if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners?.toList().orEmpty()
      else info.signatures?.toList().orEmpty()
    check(signatures.isNotEmpty()) { "Sertifikat APK tidak terbaca." }
    return signatures.map { sha256(it.toByteArray()) }.toSet()
  }

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().buffered().use { input ->
      val buffer = ByteArray(128 * 1024)
      while (true) { val count = input.read(buffer); if (count < 0) break; digest.update(buffer, 0, count) }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun sha256(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
}
