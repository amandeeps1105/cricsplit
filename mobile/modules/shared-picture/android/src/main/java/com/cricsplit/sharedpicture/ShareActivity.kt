package com.cricsplit.sharedpicture

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import java.util.UUID

internal const val SHARE_NUMBER = "com.cricsplit.SHARE_NUMBER"

/**
 * The door a shared picture comes in by. Nothing is shown: it hands the share to CricSplit's own window and closes, so the payment
 * app gets its screen back at once and Back from CricSplit returns to it.
 */
class ShareActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    try {
      val main = packageManager.getLaunchIntentForPackage(packageName)?.component
      if (main != null && (intent.action == Intent.ACTION_SEND || intent.action == Intent.ACTION_SEND_MULTIPLE)) {
        // Only what was shared, nothing else the other app may have put in.
        val share = Intent(intent.action).setComponent(main).setType(intent.type)
        val pictures = pictures()
        if (intent.action == Intent.ACTION_SEND) pictures.firstOrNull()?.let { share.putExtra(Intent.EXTRA_STREAM, it) }
        else share.putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(pictures))
        // Its own number, so a share he finished never opens a second time.
        share.putExtra(SHARE_NUMBER, UUID.randomUUID().toString())
        // The right to read the pictures, passed on.
        if (pictures.isNotEmpty()) {
          share.clipData = ClipData.newRawUri(null, pictures[0]).apply { pictures.drop(1).forEach { addItem(ClipData.Item(it)) } }
        }
        share.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        startActivity(share)
      }
    } catch (e: Exception) {
      Log.w("SharedPicture", "The share couldn't be handed over", e)
    }
    finish()
  }

  @Suppress("DEPRECATION")
  private fun pictures(): List<Uri> = if (intent.action == Intent.ACTION_SEND) {
    listOfNotNull(if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else intent.getParcelableExtra(Intent.EXTRA_STREAM))
  } else {
    (if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) else intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)) ?: emptyList()
  }
}
