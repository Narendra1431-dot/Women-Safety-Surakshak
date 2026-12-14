package com.surakshak.womensafety

import android.Manifest
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

@CapacitorPlugin(
    name = "SurakshakNative",
    permissions = [
        Permission(
            alias = "location",
            strings = [Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION]
        ),
        Permission(
            alias = "backgroundLocation",
            strings = [Manifest.permission.ACCESS_BACKGROUND_LOCATION]
        ),
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS]
        ),
        Permission(
            alias = "bluetooth",
            strings = [Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT]
        )
    ]
)
class SurakshakNativePlugin : Plugin() {

    @PluginMethod
    fun openDialer(call: PluginCall) {
        val phone = call.getString("phone")?.trim() ?: ""
        if (phone.isEmpty()) {
            call.reject("Phone number is required.")
            return
        }
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("opened", true).put("target", phone))
    }

    @PluginMethod
    fun openSmsComposer(call: PluginCall) {
        val recipientsArr = call.getArray("recipients") ?: JSArray()
        val body = call.getString("body") ?: ""
        val phones = mutableListOf<String>()
        for (i in 0 until recipientsArr.length()) {
            val item = recipientsArr.optString(i, "").trim()
            if (item.isNotEmpty()) phones.add(item)
        }
        if (phones.isEmpty()) {
            call.reject("At least one recipient phone is required.")
            return
        }
        val uri = Uri.parse("smsto:${phones.joinToString(",")}")
        val intent = Intent(Intent.ACTION_SENDTO, uri).apply {
            putExtra("sms_body", body)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(intent)
            call.resolve(
                JSObject()
                    .put("opened", true)
                    .put("status", "handoff_opened")
                    .put("recipientCount", phones.size)
            )
        } catch (e: Exception) {
            call.resolve(
                JSObject()
                    .put("opened", false)
                    .put("status", "failed")
                    .put("error", e.message ?: "No SMS app available")
            )
        }
    }

    @PluginMethod
    fun getPermissionStatus(call: PluginCall) {
        val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val bg = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED
        } else true
        val notif = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else true
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val ignoringBattery = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pm?.isIgnoringBatteryOptimizations(context.packageName) ?: false
        } else true

        call.resolve(
            JSObject()
                .put("fineLocation", fine)
                .put("backgroundLocation", bg)
                .put("notifications", notif)
                .put("ignoringBatteryOptimizations", ignoringBattery)
        )
    }

    @PluginMethod
    fun requestLocationPermissions(call: PluginCall) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("location", call, "locationPermCallback")
    }

    @PermissionCallback
    private fun locationPermCallback(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState("location") == PermissionState.GRANTED))
    }

    @PluginMethod
    fun requestBackgroundLocationPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        if (getPermissionState("backgroundLocation") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("backgroundLocation", call, "bgLocationCallback")
    }

    @PermissionCallback
    private fun bgLocationCallback(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState("backgroundLocation") == PermissionState.GRANTED))
    }

    @PluginMethod
    fun requestNotificationPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("notifications", call, "notifCallback")
    }

    @PermissionCallback
    private fun notifCallback(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState("notifications") == PermissionState.GRANTED))
    }

    @PluginMethod
    fun openBatteryOptimizationSettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("opened", true))
    }

    @PluginMethod
    fun getCurrentLocation(call: PluginCall) {
        val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) {
            call.reject("Location permission denied.")
            return
        }
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (lm == null) {
            call.reject("LocationManager unavailable.")
            return
        }
        var best: Location? = null
        for (provider in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)) {
            try {
                val loc = lm.getLastKnownLocation(provider)
                if (loc != null && (best == null || loc.time > best.time)) {
                    best = loc
                }
            } catch (_: SecurityException) {
            }
        }
        if (best == null) {
            call.reject("No recent GPS fix available.")
            return
        }
        call.resolve(
            JSObject()
                .put("latitude", best.latitude)
                .put("longitude", best.longitude)
                .put("accuracy", best.accuracy.toDouble())
                .put("timestamp", best.time)
        )
    }

    @PluginMethod
    fun startSafeCheckinService(call: PluginCall) {
        val sessionId = call.getString("sessionId") ?: "chk_native"
        val intervalMinutes = call.getInt("intervalMinutes") ?: 30
        val stationaryEnabled = call.getBoolean("stationaryEnabled") ?: true
        val autoEscalateConsent = call.getBoolean("autoEscalateConsent") ?: false
        val repeatSeconds = call.getInt("repeatSeconds") ?: 60

        val intent = Intent(context, SafeCheckinForegroundService::class.java).apply {
            putExtra(SafeCheckinForegroundService.EXTRA_SESSION_ID, sessionId)
            putExtra(SafeCheckinForegroundService.EXTRA_INTERVAL_MINUTES, intervalMinutes)
            putExtra(SafeCheckinForegroundService.EXTRA_STATIONARY_ENABLED, stationaryEnabled)
            putExtra(SafeCheckinForegroundService.EXTRA_AUTO_ESCALATE_CONSENT, autoEscalateConsent)
            putExtra(SafeCheckinForegroundService.EXTRA_REPEAT_SECONDS, repeatSeconds)
        }
        try {
            ContextCompat.startForegroundService(context, intent)
            call.resolve(JSObject().put("started", true))
        } catch (e: Exception) {
            call.resolve(JSObject().put("started", false).put("error", e.message ?: "Failed to start foreground service"))
        }
    }

    @PluginMethod
    fun stopSafeCheckinService(call: PluginCall) {
        context.stopService(Intent(context, SafeCheckinForegroundService::class.java))
        call.resolve(JSObject().put("stopped", true))
    }

    @PluginMethod
    fun getCheckinServiceState(call: PluginCall) {
        val prefs = context.getSharedPreferences(SafeCheckinForegroundService.PREFS_NAME, Context.MODE_PRIVATE)
        val pendingAction = prefs.getString(SafeCheckinForegroundService.KEY_PENDING_ACTION, null)
        if (pendingAction != null) {
            prefs.edit().remove(SafeCheckinForegroundService.KEY_PENDING_ACTION).apply()
        }
        call.resolve(
            JSObject()
                .put("isRunning", prefs.getBoolean(SafeCheckinForegroundService.KEY_IS_RUNNING, false))
                .put("sessionId", prefs.getString(SafeCheckinForegroundService.KEY_SESSION_ID, null))
                .put("stationaryDurationMs", prefs.getLong(SafeCheckinForegroundService.KEY_STATIONARY_DURATION_MS, 0L))
                .put("pendingAction", pendingAction)
        )
    }

    @PluginMethod
    fun getBluetoothStatus(call: PluginCall) {
        val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter: BluetoothAdapter? = bm?.adapter
        val supported = adapter != null
        val enabled = adapter?.isEnabled ?: false
        val scanGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED
        } else true
        call.resolve(
            JSObject()
                .put("supported", supported)
                .put("enabled", enabled)
                .put("permissionGranted", scanGranted)
        )
    }

    @PluginMethod
    fun saveSecureItem(call: PluginCall) {
        val key = call.getString("key") ?: return call.reject("Key required")
        val value = call.getString("value") ?: ""
        SurakshakKeystore.put(context, key, value)
        call.resolve(JSObject().put("saved", true))
    }

    @PluginMethod
    fun getSecureItem(call: PluginCall) {
        val key = call.getString("key") ?: return call.reject("Key required")
        val value = SurakshakKeystore.get(context, key)
        call.resolve(JSObject().put("value", value))
    }

    @PluginMethod
    fun removeSecureItem(call: PluginCall) {
        val key = call.getString("key") ?: return call.reject("Key required")
        SurakshakKeystore.remove(context, key)
        call.resolve(JSObject().put("removed", true))
    }
}
