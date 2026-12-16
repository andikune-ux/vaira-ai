package dev.andikune.vairaio

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast

class VairaUpdateReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
    val completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
    val prefs = context.getSharedPreferences("vaira_update", Context.MODE_PRIVATE)
    if (completedId == -1L || completedId != prefs.getLong("pending_download_id", -2L)) return

    val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    val query = DownloadManager.Query().setFilterById(completedId)
    manager.query(query).use { cursor ->
      if (!cursor.moveToFirst()) return
      val status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
      if (status != DownloadManager.STATUS_SUCCESSFUL) {
        val reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
        Toast.makeText(context, "Unduhan VAIRA AI gagal (kode $reason). Coba unduh kembali.", Toast.LENGTH_LONG).show()
        prefs.edit().remove("pending_download_id").apply()
        return
      }
    }
    val apkUri: Uri = manager.getUriForDownloadedFile(completedId) ?: return
    val install = Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(apkUri, "application/vnd.android.package-archive")
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    try {
      context.startActivity(install)
      prefs.edit().remove("pending_download_id").apply()
    } catch (error: Exception) {
      Toast.makeText(context, "APK selesai diunduh. Buka notifikasi unduhan untuk memasangnya.", Toast.LENGTH_LONG).show()
    }
  }
}
