package com.cricsplit.sharedpicture

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/** Whether the share the app was opened with is an old one. */
internal object ShareArrival {
  @Volatile
  var redelivered = false

  /** The number ShareActivity gave it. */
  @Volatile
  var number: String? = null
}

private fun isShare(intent: Intent?) = intent?.action == Intent.ACTION_SEND || intent?.action == Intent.ACTION_SEND_MULTIPLE

/**
 * Android keeps the share an app was opened with, and hands it over again when it reopens the app later (from Recents, or
 * after closing it to free memory). Expo's MainActivity drops the saved state that tells the two apart, so it's read one
 * step earlier, before the screen is made. Before Android 10 only the "from Recents" mark is there.
 */
class SharedPicturePackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) {
        application.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
          private fun note(activity: Activity, saved: Bundle?) {
            if (!isShare(activity.intent)) return
            ShareArrival.number = activity.intent.getStringExtra(SHARE_NUMBER)
            val fromRecents = activity.intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
            ShareArrival.redelivered = saved != null || fromRecents
          }

          override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) = note(activity, savedInstanceState)

          override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
            if (android.os.Build.VERSION.SDK_INT < 29) note(activity, savedInstanceState)
          }

          override fun onActivityStarted(activity: Activity) {}
          override fun onActivityResumed(activity: Activity) {}
          override fun onActivityPaused(activity: Activity) {}
          override fun onActivityStopped(activity: Activity) {}
          override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
          override fun onActivityDestroyed(activity: Activity) {}
        })
      }
    })

  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> =
    listOf(object : ReactActivityLifecycleListener {
      // Shared while the app was open: always a new one.
      override fun onNewIntent(intent: Intent?): Boolean {
        if (isShare(intent)) {
          ShareArrival.redelivered = false
          ShareArrival.number = intent?.getStringExtra(SHARE_NUMBER)
        }
        return false
      }
    })
}
