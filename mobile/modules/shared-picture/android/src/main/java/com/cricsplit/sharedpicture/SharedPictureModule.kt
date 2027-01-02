package com.cricsplit.sharedpicture

import android.content.Context
import android.net.Uri
import android.util.Log
import com.google.mlkit.common.MlKit
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Four small things for a screenshot shared into CricSplit (src/lib/shared-picture.ts):
 *  - isRedelivered: Android is opening an old share again, not a new one.
 *  - shareNumber: each share has its own, so one he finished never opens twice.
 *  - returnToSender: back to the app he shared from.
 *  - readText: the words in the picture, read on the phone. Empty when it can't; it never fails.
 * Google's reader is started here, on first use, and not with the app (app.config.ts takes out its automatic start),
 * so it runs only for someone who shares a picture.
 */
class SharedPictureModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SharedPicture")

    Function("isRedelivered") { ShareArrival.redelivered }

    Function("shareNumber") { ShareArrival.number }

    // Back after a share: CricSplit's own window goes behind, and the app he shared from is in front again.
    Function("returnToSender") { appContext.currentActivity?.moveTaskToBack(true) }

    AsyncFunction("readText") { uri: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve("")
        return@AsyncFunction
      }
      try {
        startReader(context)
        val image = InputImage.fromFilePath(context, Uri.parse(uri))
        val reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        reader.process(image)
          .addOnSuccessListener { promise.resolve(it.text) }
          .addOnFailureListener {
            // Only why it failed, for a phone plugged into a computer; never anything from the picture.
            Log.w("SharedPicture", "The reader couldn't read it", it)
            promise.resolve("")
          }
          .addOnCompleteListener { reader.close() }
      } catch (e: Throwable) {
        // A picture too big for this phone's memory, or a phone the reader can't run on: he types the amount himself.
        Log.w("SharedPicture", "The reader couldn't start", e)
        promise.resolve("")
      }
    }
  }

  companion object {
    private var started = false

    @Synchronized
    private fun startReader(context: Context) {
      if (started) return
      MlKit.initialize(context.applicationContext)
      started = true
    }
  }
}
