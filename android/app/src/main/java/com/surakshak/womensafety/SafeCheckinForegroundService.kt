package com.surakshak.womensafety

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import kotlin.math.max

class SafeCheckinActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        val prefs = context.getSharedPreferences(SafeCheckinForegroundService.PREFS_NAME, Context.MODE_PRIVATE)
        when (action) {
            SafeCheckinForegroundService.ACTION_SAFE -> {
                prefs.edit()
                    .putString(SafeCheckinForegroundService.KEY_PENDING_ACTION, "safe")
                    .putLong(SafeCheckinForegroundService.KEY_STATIONARY_SINCE, System.currentTimeMillis())
                    .putInt(SafeCheckinForegroundService.KEY_MISSED_COUNT, 0)
                    .apply()
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(SafeCheckinForegroundService.REMINDER_NOTIFICATION_ID)
            }
            SafeCheckinForegroundService.ACTION_HELP -> {
                prefs.edit()
                    .putString(SafeCheckinForegroundService.KEY_PENDING_ACTION, "help")
                    .apply()
                val launch = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                    putExtra("surakshak_action", "need_help")
                }
                context.startActivity(launch)
            }
            SafeCheckinForegroundService.ACTION_CANCEL -> {
                prefs.edit()
                    .putString(SafeCheckinForegroundService.KEY_PENDING_ACTION, "cancel")
                    .putBoolean(SafeCheckinForegroundService.KEY_IS_RUNNING, false)
                    .apply()
                context.stopService(Intent(context, SafeCheckinForegroundService::class.java))
            }
        }
    }
}

class SafeCheckinForegroundService : Service(), LocationListener {

    private var locationManager: LocationManager? = null
    private val handler = Handler(Looper.getMainLooper())
    private var sessionId: String = ""
    private var intervalMinutes: Int = 30
    private var stationaryEnabled: Boolean = true
    private var autoEscalateConsent: Boolean = false
    private var repeatSeconds: Int = 60

    private var anchorLocation: Location? = null
    private var stationarySinceMs: Long = 0L
    private var consecutiveValidFixes: Int = 0
    private var reminderSentForCurrentStop: Boolean = false

    private val tickRunnable = object : Runnable {
        override fun run() {
            val now = System.currentTimeMillis()
            val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val stationaryMs = if (stationarySinceMs > 0L) max(0L, now - stationarySinceMs) else 0L
            prefs.edit().putLong(KEY_STATIONARY_DURATION_MS, stationaryMs).apply()

            if (stationaryEnabled && consecutiveValidFixes >= 2 && stationaryMs >= STATIONARY_THRESHOLD_MS && !reminderSentForCurrentStop) {
                reminderSentForCurrentStop = true
                postReminderNotification("No movement detected for 5 minutes. Confirm you are safe.")
            }

            handler.postDelayed(this, 15_000L)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
        locationManager = getSystemService(Context.LOCATION_SERVICE) as? LocationManager
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        sessionId = intent?.getStringExtra(EXTRA_SESSION_ID) ?: "chk_native"
        intervalMinutes = intent?.getIntExtra(EXTRA_INTERVAL_MINUTES, 30) ?: 30
        stationaryEnabled = intent?.getBooleanExtra(EXTRA_STATIONARY_ENABLED, true) ?: true
        autoEscalateConsent = intent?.getBooleanExtra(EXTRA_AUTO_ESCALATE_CONSENT, false) ?: false
        repeatSeconds = intent?.getIntExtra(EXTRA_REPEAT_SECONDS, 60) ?: 60

        anchorLocation = null
        stationarySinceMs = System.currentTimeMillis()
        consecutiveValidFixes = 0
        reminderSentForCurrentStop = false

        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_IS_RUNNING, true)
            .putString(KEY_SESSION_ID, sessionId)
            .putLong(KEY_STATIONARY_SINCE, stationarySinceMs)
            .putLong(KEY_STATIONARY_DURATION_MS, 0L)
            .remove(KEY_PENDING_ACTION)
            .apply()

        startForeground(FOREGROUND_NOTIFICATION_ID, buildForegroundNotification())
        startLocationUpdates()
        handler.removeCallbacks(tickRunnable)
        handler.postDelayed(tickRunnable, 15_000L)

        return START_STICKY
    }

    private fun startLocationUpdates() {
        val hasFine = ContextCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) return

        try {
            if (locationManager?.isProviderEnabled(LocationManager.GPS_PROVIDER) == true) {
                locationManager?.requestLocationUpdates(LocationManager.GPS_PROVIDER, 15_000L, 5f, this, Looper.getMainLooper())
            }
            if (locationManager?.isProviderEnabled(LocationManager.NETWORK_PROVIDER) == true) {
                locationManager?.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 20_000L, 10f, this, Looper.getMainLooper())
            }
        } catch (_: SecurityException) {
            // Permission revoked while running
        }
    }

    override fun onLocationChanged(location: Location) {
        val now = System.currentTimeMillis()
        // Reject inaccurate or stale fixes (> 50m or > 120s)
        if (!location.hasAccuracy() || location.accuracy > MAX_ACCURACY_METERS) return
        if (now - location.time > STALE_MAX_AGE_MS) return

        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putString(KEY_LAST_LAT, location.latitude.toString())
            .putString(KEY_LAST_LNG, location.longitude.toString())
            .putFloat(KEY_LAST_ACCURACY, location.accuracy)
            .putLong(KEY_LAST_FIX_TIME, location.time)
            .apply()

        val prev = anchorLocation
        if (prev == null) {
            anchorLocation = location
            stationarySinceMs = now
            consecutiveValidFixes = 1
            return
        }

        val movedMeters = prev.distanceTo(location)
        val driftThreshold = max(MOVEMENT_THRESHOLD_METERS, location.accuracy * 0.5f)
        if (movedMeters > driftThreshold) {
            anchorLocation = location
            stationarySinceMs = now
            consecutiveValidFixes = 1
            reminderSentForCurrentStop = false
        } else {
            consecutiveValidFixes += 1
        }
    }

    override fun onDestroy() {
        handler.removeCallbacks(tickRunnable)
        try {
            locationManager?.removeUpdates(this)
        } catch (_: Exception) {
        }
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_IS_RUNNING, false)
            .apply()
        super.onDestroy()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val fgChannel = NotificationChannel(
                CHANNEL_MONITOR_ID,
                "Surakshak Safe Check-In",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Active Safe Check-In background monitoring"
            }
            val alertChannel = NotificationChannel(
                CHANNEL_REMINDER_ID,
                "Surakshak Check-In Reminders",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Prompts asking you to confirm you are safe"
            }
            nm.createNotificationChannel(fgChannel)
            nm.createNotificationChannel(alertChannel)
        }
    }

    private fun buildForegroundNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val cancelIntent = PendingIntent.getBroadcast(
            this,
            3,
            Intent(this, SafeCheckinActionReceiver::class.java).setAction(ACTION_CANCEL),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_MONITOR_ID)
            .setContentTitle("Surakshak Safe Check-In Active")
            .setContentText("Monitoring check-in (${intervalMinutes}m). Tap to manage.")
            .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(0, "Stop", cancelIntent)
            .build()
    }

    private fun postReminderNotification(message: String) {
        val safePending = PendingIntent.getBroadcast(
            this,
            1,
            Intent(this, SafeCheckinActionReceiver::class.java).setAction(ACTION_SAFE),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val helpPending = PendingIntent.getBroadcast(
            this,
            2,
            Intent(this, SafeCheckinActionReceiver::class.java).setAction(ACTION_HELP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val cancelPending = PendingIntent.getBroadcast(
            this,
            4,
            Intent(this, SafeCheckinActionReceiver::class.java).setAction(ACTION_CANCEL),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, CHANNEL_REMINDER_ID)
            .setContentTitle("Safe Check-In Reminder")
            .setContentText(message)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .addAction(0, "I AM SAFE", safePending)
            .addAction(0, "I NEED HELP", helpPending)
            .addAction(0, "CANCEL", cancelPending)
            .build()

        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(REMINDER_NOTIFICATION_ID, notification)
    }

    companion object {
        const val PREFS_NAME = "surakshak_checkin_prefs"
        const val KEY_IS_RUNNING = "is_running"
        const val KEY_SESSION_ID = "session_id"
        const val KEY_STATIONARY_SINCE = "stationary_since_ms"
        const val KEY_STATIONARY_DURATION_MS = "stationary_duration_ms"
        const val KEY_MISSED_COUNT = "missed_count"
        const val KEY_PENDING_ACTION = "pending_action"
        const val KEY_LAST_LAT = "last_lat"
        const val KEY_LAST_LNG = "last_lng"
        const val KEY_LAST_ACCURACY = "last_accuracy"
        const val KEY_LAST_FIX_TIME = "last_fix_time"

        const val EXTRA_SESSION_ID = "session_id"
        const val EXTRA_INTERVAL_MINUTES = "interval_minutes"
        const val EXTRA_STATIONARY_ENABLED = "stationary_enabled"
        const val EXTRA_AUTO_ESCALATE_CONSENT = "auto_escalate_consent"
        const val EXTRA_REPEAT_SECONDS = "repeat_seconds"

        const val ACTION_SAFE = "com.surakshak.womensafety.ACTION_SAFE"
        const val ACTION_HELP = "com.surakshak.womensafety.ACTION_HELP"
        const val ACTION_CANCEL = "com.surakshak.womensafety.ACTION_CANCEL"

        private const val CHANNEL_MONITOR_ID = "surakshak_checkin_monitor"
        private const val CHANNEL_REMINDER_ID = "surakshak_checkin_reminder"
        private const val FOREGROUND_NOTIFICATION_ID = 4101
        const val REMINDER_NOTIFICATION_ID = 4102

        private const val STATIONARY_THRESHOLD_MS = 5 * 60 * 1000L
        private const val MAX_ACCURACY_METERS = 50f
        private const val STALE_MAX_AGE_MS = 120_000L
        private const val MOVEMENT_THRESHOLD_METERS = 35f
    }
}
