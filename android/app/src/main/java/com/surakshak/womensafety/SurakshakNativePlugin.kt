package com.surakshak.womensafety

import android.app.NotificationManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.media.ToneGenerator
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.IntentFilter
import android.telephony.SmsManager
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.os.ParcelUuid
import java.util.UUID
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.MediaRecorder
import java.io.File
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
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
import java.util.Locale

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
            strings = [
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_ADVERTISE
            ]
        ),
        Permission(
            alias = "microphone",
            strings = [Manifest.permission.RECORD_AUDIO]
        ),
        Permission(
            alias = "sms",
            strings = [Manifest.permission.SEND_SMS]
        ),
        Permission(
            alias = "call",
            strings = [Manifest.permission.CALL_PHONE]
        )
    ]
)
class SurakshakNativePlugin : Plugin(), TextToSpeech.OnInitListener {

    private val mainHandler = Handler(Looper.getMainLooper())
    private var watchLocationManager: LocationManager? = null
    private var watchListener: LocationListener? = null
    private var motionDetector: SurakshakMotionDetector? = null

    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var pendingSpeechText: String? = null
    private var pendingSpeechLang: String = "en"
    private var pendingSpeechRate: Float = 1.0f
    private var pendingSpeechPitch: Float = 1.0f
    private var pendingSpeechGender: String = "female"
    private var pendingSpeechVolume: Float = 1.0f
    private var speechRecognizer: SpeechRecognizer? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private var mediaRecorder: MediaRecorder? = null
    private var activeRecordingFile: File? = null
    private var activeRecordingId: String? = null
    private var activeRecordingStartedAt: Long = 0L
    private var mediaPlayer: MediaPlayer? = null
    private var ringtonePlayer: MediaPlayer? = null
    private var activeRingtone: Ringtone? = null
    private var ringtoneToneGenerator: ToneGenerator? = null
    private var ringtoneBurstRunnable: Runnable? = null
    private var bleScanner: BluetoothLeScanner? = null
    private var bleScanCallback: ScanCallback? = null
    private var bleScanTimeoutRunnable: Runnable? = null
    private var bleAdvertiser: BluetoothLeAdvertiser? = null
    private var bleAdvertiseCallback: AdvertiseCallback? = null
    private var bleGattServer: BluetoothGattServer? = null
    private var bleGattChar: BluetoothGattCharacteristic? = null
    private val subscribedBleClients = java.util.concurrent.ConcurrentHashMap<String, BluetoothDevice>()
    private var bluetoothStateReceiver: BroadcastReceiver? = null
    private var batteryStateReceiver: BroadcastReceiver? = null
    private var lastBatteryLevel: Int? = null
    private var lastBatteryCharging: Boolean? = null
    private var lastPowerSaveMode: Boolean? = null
    private val discoveredBleDevices = mutableMapOf<String, BluetoothDevice>()
    private val discoveredBleTimestamps = mutableMapOf<String, Long>()
    private val receivedBleAlertHashes = mutableSetOf<Int>()
    private val bleChunkBuffers = mutableMapOf<String, MutableMap<Int, String>>()
    private val dispatchedSmsKeys = mutableSetOf<String>()
    private val retriedSmsKeys = mutableSetOf<String>()
    private val pendingSmsBodies = mutableMapOf<String, String>()
    private val dispatchedCallIncidents = mutableSetOf<String>()
    private var smsStatusReceiver: BroadcastReceiver? = null

    override fun load() {
        super.load()
        motionDetector = SurakshakMotionDetector(context) { snap ->
            val payload = JSObject()
                .put("state", snap.state)
                .put("confidence", snap.confidence)
                .put("cadenceHz", snap.cadenceHz)
                .put("rmsAccel", snap.rmsAccel)
                .put("sensorAvailable", snap.sensorAvailable)
                .put("isVehicleLikely", snap.isVehicleLikely)
                .put("timestamp", snap.timestamp)
            notifyListeners("onMotionState", payload)
        }
        val btReceiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                if (intent?.action != BluetoothAdapter.ACTION_STATE_CHANGED) return
                val state = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR)
                if (state == BluetoothAdapter.STATE_OFF || state == BluetoothAdapter.STATE_TURNING_OFF) {
                    stopBleScanInternal()
                    stopBleAdvertisingInternal()
                    discoveredBleDevices.clear()
                    discoveredBleTimestamps.clear()
                }
                val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
                val adapter = bm?.adapter
                notifyListeners(
                    "onBluetoothStateChanged",
                    JSObject()
                        .put("supported", adapter != null)
                        .put("enabled", adapter?.isEnabled ?: false)
                )
            }
        }
        try {
            context.registerReceiver(btReceiver, IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED))
            bluetoothStateReceiver = btReceiver
        } catch (_: Exception) {}

        val batReceiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                val snap = readBatteryState(intent)
                if (snap.levelPercent == lastBatteryLevel &&
                    snap.isCharging == lastBatteryCharging &&
                    snap.isPowerSaveMode == lastPowerSaveMode
                ) {
                    return
                }
                lastBatteryLevel = snap.levelPercent
                lastBatteryCharging = snap.isCharging
                lastPowerSaveMode = snap.isPowerSaveMode
                notifyListeners(
                    "onBatteryStateChanged",
                    JSObject()
                        .put("levelPercent", snap.levelPercent ?: org.json.JSONObject.NULL)
                        .put("isCharging", snap.isCharging)
                        .put("isPowerSaveMode", snap.isPowerSaveMode)
                        .put("batteryHealth", snap.batteryHealth)
                        .put("temperatureCelsius", snap.temperatureCelsius ?: org.json.JSONObject.NULL)
                        .put("deviceManufacturer", snap.deviceManufacturer)
                        .put("deviceModel", snap.deviceModel)
                        .put("supported", true)
                )
            }
        }
        try {
            val batFilter = IntentFilter(Intent.ACTION_BATTERY_CHANGED).apply {
                addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
            }
            context.registerReceiver(batReceiver, batFilter)
            batteryStateReceiver = batReceiver
        } catch (_: Exception) {}
    }

    private data class BatterySnapshot(
        val levelPercent: Int?,
        val isCharging: Boolean,
        val isPowerSaveMode: Boolean,
        val batteryHealth: String,
        val temperatureCelsius: Double?,
        val deviceManufacturer: String,
        val deviceModel: String
    )

    private fun mapBatteryHealth(health: Int): String {
        return when (health) {
            BatteryManager.BATTERY_HEALTH_GOOD -> "GOOD"
            BatteryManager.BATTERY_HEALTH_OVERHEAT -> "OVERHEAT"
            BatteryManager.BATTERY_HEALTH_DEAD -> "DEAD"
            BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> "OVER_VOLTAGE"
            BatteryManager.BATTERY_HEALTH_COLD -> "COLD"
            BatteryManager.BATTERY_HEALTH_UNSPECIFIED_FAILURE -> "UNSPECIFIED_FAILURE"
            else -> "UNAVAILABLE"
        }
    }

    private fun readBatteryState(batteryIntent: Intent? = null): BatterySnapshot {
        val intent = batteryIntent ?: try {
            context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        } catch (_: Exception) { null }
        val rawLevel = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val rawScale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        val levelPercent = if (rawLevel >= 0 && rawScale > 0) {
            ((rawLevel * 100f) / rawScale).toInt().coerceIn(0, 100)
        } else {
            val bm = context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
            val prop = bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
            if (prop in 0..100) prop else null
        }
        val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val isPowerSaveMode = pm?.isPowerSaveMode ?: false
        val rawHealth = intent?.getIntExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_UNKNOWN)
            ?: BatteryManager.BATTERY_HEALTH_UNKNOWN
        val rawTemp = intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1) ?: -1
        val tempC = if (rawTemp > 0) rawTemp / 10.0 else null
        return BatterySnapshot(
            levelPercent = levelPercent,
            isCharging = isCharging,
            isPowerSaveMode = isPowerSaveMode,
            batteryHealth = mapBatteryHealth(rawHealth),
            temperatureCelsius = tempC,
            deviceManufacturer = android.os.Build.MANUFACTURER ?: "",
            deviceModel = android.os.Build.MODEL ?: ""
        )
    }

    @PluginMethod
    fun getBatteryStatus(call: PluginCall) {
        val snap = readBatteryState(null)
        call.resolve(
            JSObject()
                .put("supported", true)
                .put("levelPercent", snap.levelPercent ?: org.json.JSONObject.NULL)
                .put("isCharging", snap.isCharging)
                .put("isPowerSaveMode", snap.isPowerSaveMode)
                .put("batteryHealth", snap.batteryHealth)
                .put("temperatureCelsius", snap.temperatureCelsius ?: org.json.JSONObject.NULL)
                .put("deviceManufacturer", snap.deviceManufacturer)
                .put("deviceModel", snap.deviceModel)
        )
    }

    @PluginMethod
    fun showEmergencyNotification(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                call.resolve(JSObject().put("shown", false).put("status", "permission_denied"))
                return
            }
        }
        val sosEventId = call.getString("sosEventId") ?: "sos_${System.currentTimeMillis()}"
        val title = call.getString("title") ?: "Surakshak Emergency Alert"
        val preview = call.getString("preview") ?: "A nearby Surakshak user needs help. Open app to view."
        val channelId = "surakshak_sos_alerts"
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? android.app.NotificationManager
        if (nm == null) {
            call.resolve(JSObject().put("shown", false).put("status", "unavailable"))
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = android.app.NotificationChannel(
                channelId,
                "Surakshak Emergency Alerts",
                android.app.NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Nearby Surakshak emergency SOS alerts"
                lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
            }
            nm.createNotificationChannel(channel)
        }
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("sosEventId", sosEventId)
        }
        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pendingIntent = if (launchIntent != null) {
            PendingIntent.getActivity(context, sosEventId.hashCode(), launchIntent, pendingFlags)
        } else null

        val notification = androidx.core.app.NotificationCompat.Builder(context, channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(preview)
            .setPriority(androidx.core.app.NotificationCompat.PRIORITY_HIGH)
            .setVisibility(androidx.core.app.NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .apply {
                if (pendingIntent != null) setContentIntent(pendingIntent)
            }
            .build()
        nm.notify(sosEventId.hashCode(), notification)
        call.resolve(JSObject().put("shown", true).put("status", "shown"))
    }

    override fun handleOnDestroy() {
        stopLocationWatchInternal()
        stopBleScanInternal()
        stopBleAdvertisingInternal()
        motionDetector?.stop()
        releaseAudioInternal()
        batteryStateReceiver?.let {
            try { context.unregisterReceiver(it) } catch (_: Exception) {}
        }
        batteryStateReceiver = null
        bluetoothStateReceiver?.let {
            try { context.unregisterReceiver(it) } catch (_: Exception) {}
        }
        bluetoothStateReceiver = null
        smsStatusReceiver?.let {
            try { context.unregisterReceiver(it) } catch (_: Exception) {}
        }
        smsStatusReceiver = null
        super.handleOnDestroy()
    }

    @PluginMethod
    fun moveTaskToBack(call: PluginCall) {
        activity?.moveTaskToBack(true)
        call.resolve(JSObject().put("moved", true))
    }

    @PluginMethod
    fun getTelephonyPermissionStatus(call: PluginCall) {
        val hasTelephony = context.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)
        val sendSmsGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED
        val callPhoneGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED
        call.resolve(
            JSObject()
                .put("telephonySupported", hasTelephony)
                .put("sendSmsGranted", sendSmsGranted)
                .put("callPhoneGranted", callPhoneGranted)
        )
    }

    @PluginMethod
    fun requestSmsPermission(call: PluginCall) {
        if (getPermissionState("sms") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("sms", call, "smsPermCallback")
    }

    @PermissionCallback
    private fun smsPermCallback(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState("sms") == PermissionState.GRANTED))
    }

    @PluginMethod
    fun requestCallPermission(call: PluginCall) {
        if (getPermissionState("call") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("call", call, "callPermCallback")
    }

    @PermissionCallback
    private fun callPermCallback(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState("call") == PermissionState.GRANTED))
    }

    private fun ensureSmsReceiverRegistered() {
        if (smsStatusReceiver != null) return
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                val action = intent?.action ?: return
                val incidentId = intent.getStringExtra("incidentId") ?: ""
                val phone = intent.getStringExtra("phone") ?: ""
                if (action == "SURAKSHAK_SMS_SENT") {
                    if (resultCode == Activity.RESULT_OK) {
                        notifyListeners(
                            "onSmsDeliveryStatus",
                            JSObject()
                                .put("incidentId", incidentId)
                                .put("phone", phone)
                                .put("status", "SENT")
                                .put("resultCode", resultCode)
                        )
                    } else {
                        val dedupeKey = "$incidentId::$phone"
                        val isTransient = resultCode == SmsManager.RESULT_ERROR_GENERIC_FAILURE ||
                            resultCode == SmsManager.RESULT_ERROR_NO_SERVICE
                        val body = pendingSmsBodies[dedupeKey]
                        if (isTransient && body != null && !retriedSmsKeys.contains(dedupeKey)) {
                            retriedSmsKeys.add(dedupeKey)
                            mainHandler.postDelayed({
                                dispatchSingleSmsInternal(incidentId, phone, body, 999)
                            }, 2000L)
                        } else {
                            notifyListeners(
                                "onSmsDeliveryStatus",
                                JSObject()
                                    .put("incidentId", incidentId)
                                    .put("phone", phone)
                                    .put("status", "FAILED")
                                    .put("resultCode", resultCode)
                            )
                        }
                    }
                } else if (action == "SURAKSHAK_SMS_DELIVERED") {
                    val status = if (resultCode == Activity.RESULT_OK) "DELIVERY_CONFIRMED" else "FAILED"
                    notifyListeners(
                        "onSmsDeliveryStatus",
                        JSObject()
                            .put("incidentId", incidentId)
                            .put("phone", phone)
                            .put("status", status)
                            .put("resultCode", resultCode)
                    )
                }
            }
        }
        val filter = IntentFilter().apply {
            addAction("SURAKSHAK_SMS_SENT")
            addAction("SURAKSHAK_SMS_DELIVERED")
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            context.registerReceiver(receiver, filter)
        }
        smsStatusReceiver = receiver
    }

    private fun dispatchSingleSmsInternal(incidentId: String, phone: String, message: String, idx: Int): Boolean {
        return try {
            val smsManager: SmsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                context.getSystemService(SmsManager::class.java)
            } else {
                @Suppress("DEPRECATION")
                SmsManager.getDefault()
            }
            val parts = smsManager.divideMessage(message)
            val reqCodeBase = ((incidentId.hashCode() and 0xFFFF) + idx * 2) and 0x7FFFFFFF
            val sentIntent = PendingIntent.getBroadcast(
                context,
                reqCodeBase,
                Intent("SURAKSHAK_SMS_SENT").setPackage(context.packageName)
                    .putExtra("incidentId", incidentId)
                    .putExtra("phone", phone),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val deliveredIntent = PendingIntent.getBroadcast(
                context,
                reqCodeBase + 1,
                Intent("SURAKSHAK_SMS_DELIVERED").setPackage(context.packageName)
                    .putExtra("incidentId", incidentId)
                    .putExtra("phone", phone),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            if (parts.size > 1) {
                val sentIntents = ArrayList<PendingIntent>(parts.size).apply {
                    for (pIdx in parts.indices) add(sentIntent)
                }
                val deliveredIntents = ArrayList<PendingIntent>(parts.size).apply {
                    for (pIdx in parts.indices) add(deliveredIntent)
                }
                smsManager.sendMultipartTextMessage(phone, null, parts, sentIntents, deliveredIntents)
            } else {
                smsManager.sendTextMessage(phone, null, message, sentIntent, deliveredIntent)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    @PluginMethod
    fun sendDirectSms(call: PluginCall) {
        val incidentId = call.getString("incidentId") ?: "sos_${System.currentTimeMillis()}"
        val message = call.getString("message") ?: ""
        val recipientsArr = call.getArray("recipients") ?: JSArray()
        val phones = mutableListOf<String>()
        for (i in 0 until recipientsArr.length()) {
            val p = recipientsArr.optString(i, "").trim()
            if (p.isNotEmpty()) phones.add(p)
        }
        if (phones.isEmpty() || message.isBlank()) {
            call.resolve(JSObject().put("status", "FAILED").put("error", "missing_recipients_or_message"))
            return
        }
        val hasTelephony = context.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)
        if (!hasTelephony) {
            call.resolve(JSObject().put("status", "FAILED").put("error", "telephony_unsupported"))
            return
        }
        val hasSmsPerm = ContextCompat.checkSelfPermission(context, Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED
        if (!hasSmsPerm) {
            call.resolve(JSObject().put("status", "PERMISSION_REQUIRED").put("error", "send_sms_permission_denied"))
            return
        }

        ensureSmsReceiverRegistered()

        val sentList = JSArray()
        val skippedList = JSArray()
        val failedList = JSArray()

        for ((idx, phone) in phones.withIndex()) {
            val dedupeKey = "$incidentId::$phone"
            if (dispatchedSmsKeys.contains(dedupeKey)) {
                skippedList.put(phone)
                continue
            }
            pendingSmsBodies[dedupeKey] = message
            if (dispatchSingleSmsInternal(incidentId, phone, message, idx)) {
                dispatchedSmsKeys.add(dedupeKey)
                sentList.put(phone)
            } else {
                failedList.put(phone)
            }
        }

        val status = when {
            sentList.length() > 0 -> "SENDING"
            skippedList.length() > 0 -> "SENT"
            else -> "FAILED"
        }
        call.resolve(
            JSObject()
                .put("status", status)
                .put("sentRecipients", sentList)
                .put("deduplicatedRecipients", skippedList)
                .put("failedRecipients", failedList)
        )
    }

    @PluginMethod
    fun placeDirectCall(call: PluginCall) {
        val phone = call.getString("phone")?.trim() ?: ""
        val incidentId = call.getString("incidentId") ?: ""
        val allowDialerFallback = call.getBoolean("allowDialerFallback", true) ?: true
        if (phone.isEmpty()) {
            call.resolve(JSObject().put("opened", false).put("status", "FAILED").put("error", "Phone number is empty."))
            return
        }
        if (incidentId.isNotEmpty() && dispatchedCallIncidents.contains(incidentId)) {
            call.resolve(JSObject().put("opened", false).put("status", "DEDUPLICATED").put("target", phone))
            return
        }
        val hasTelephony = context.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)
        if (!hasTelephony) {
            call.resolve(JSObject().put("opened", false).put("status", "DEVICE_UNSUPPORTED").put("target", phone).put("error", "Device does not support cellular calling."))
            return
        }

        val hasCallPerm = ContextCompat.checkSelfPermission(context, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED
        if (!hasCallPerm && !allowDialerFallback) {
            call.resolve(JSObject().put("opened", false).put("status", "PERMISSION_REQUIRED").put("target", phone).put("error", "CALL_PHONE permission denied."))
            return
        }
        val action = if (hasCallPerm) Intent.ACTION_CALL else Intent.ACTION_DIAL
        val intent = Intent(action, Uri.parse("tel:$phone")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (intent.resolveActivity(context.packageManager) == null) {
            call.resolve(JSObject().put("opened", false).put("status", "FAILED").put("error", "No phone app available."))
            return
        }
        try {
            context.startActivity(intent)
            if (incidentId.isNotEmpty()) {
                dispatchedCallIncidents.add(incidentId)
            }
            call.resolve(
                JSObject()
                    .put("opened", true)
                    .put("status", if (hasCallPerm) "CALL_INITIATED" else "DIALER_OPENED")
                    .put("target", phone)
            )
        } catch (e: Exception) {
            call.resolve(
                JSObject()
                    .put("opened", false)
                    .put("status", if (hasCallPerm) "FAILED" else "PERMISSION_REQUIRED")
                    .put("error", e.message ?: "Unable to initiate call.")
            )
        }
    }

    @PluginMethod
    fun openDialer(call: PluginCall) {
        val phone = call.getString("phone")?.trim() ?: ""
        if (phone.isEmpty()) {
            call.resolve(
                JSObject()
                    .put("opened", false)
                    .put("status", "invalid_number")
                    .put("error", "Phone number is empty.")
            )
            return
        }
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val canHandle = intent.resolveActivity(context.packageManager) != null
        if (!canHandle) {
            call.resolve(
                JSObject()
                    .put("opened", false)
                    .put("status", "dialer_unavailable")
                    .put("error", "No dialer application found on this device.")
            )
            return
        }
        try {
            context.startActivity(intent)
            call.resolve(
                JSObject()
                    .put("opened", true)
                    .put("status", "dialer_opened")
                    .put("target", phone)
            )
        } catch (e: Exception) {
            call.resolve(
                JSObject()
                    .put("opened", false)
                    .put("status", "dialer_unavailable")
                    .put("error", e.message ?: "Unable to launch dialer.")
            )
        }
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
    fun shareText(call: PluginCall) {
        val title = call.getString("title") ?: "Share Location"
        val text = call.getString("text") ?: ""
        if (text.isEmpty()) {
            call.reject("Share text is required.")
            return
        }
        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            // Text-only share by contract: never attach files, images, or
            // profile/Get-Up media. EXTRA_STREAM is explicitly absent.
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, text)
        }
        val chooser = Intent.createChooser(sendIntent, title).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(chooser)
            call.resolve(JSObject().put("shared", true))
        } catch (e: Exception) {
            call.resolve(JSObject().put("shared", false).put("error", e.message ?: "Share failed"))
        }
    }

    @PluginMethod
    fun getPermissionStatus(call: PluginCall) {
        val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val bg = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED
        } else true
        val notif = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else true
        val mic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val ignoringBattery = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pm?.isIgnoringBatteryOptimizations(context.packageName) ?: false
        } else true
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        val gpsEnabled = lm?.isProviderEnabled(LocationManager.GPS_PROVIDER) ?: false
        val networkEnabled = lm?.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ?: false

        call.resolve(
            JSObject()
                .put("fineLocation", fine)
                .put("coarseLocation", coarse)
                .put("backgroundLocation", bg)
                .put("notifications", notif)
                .put("microphone", mic)
                .put("ignoringBatteryOptimizations", ignoringBattery)
                .put("gpsEnabled", gpsEnabled)
                .put("networkLocationEnabled", networkEnabled)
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
    fun requestMicrophonePermission(call: PluginCall) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("microphone", call, "micCallback")
    }

    @PermissionCallback
    private fun micCallback(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState("microphone") == PermissionState.GRANTED))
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
    fun openAppSettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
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
        val gpsEnabled = lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
        val netEnabled = lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
        if (!gpsEnabled && !netEnabled) {
            call.reject("Device GPS/Location services are disabled.")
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

        val now = System.currentTimeMillis()
        if (best != null && now - best.time <= 15_000L) {
            call.resolve(locationToJs(best, "last_known"))
            return
        }

        // Request a fresh live fix with a 8s timeout
        var settled = false
        val activeProvider = if (gpsEnabled) LocationManager.GPS_PROVIDER else LocationManager.NETWORK_PROVIDER
        val singleListener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                if (settled) return
                settled = true
                try {
                    lm.removeUpdates(this)
                } catch (_: Exception) {
                }
                call.resolve(locationToJs(location, "live_gps"))
            }

            override fun onProviderDisabled(provider: String) {
                // Handled by timeout
            }
        }

        mainHandler.post {
            try {
                lm.requestLocationUpdates(activeProvider, 0L, 0f, singleListener, Looper.getMainLooper())
                mainHandler.postDelayed({
                    if (settled) return@postDelayed
                    settled = true
                    try {
                        lm.removeUpdates(singleListener)
                    } catch (_: Exception) {
                    }
                    if (best != null) {
                        call.resolve(locationToJs(best, "last_known"))
                    } else {
                        call.reject("GPS fix timed out. Move to an open area and try again.")
                    }
                }, 8000L)
            } catch (e: SecurityException) {
                if (!settled) {
                    settled = true
                    call.reject("Location permission denied.")
                }
            }
        }
    }

    @PluginMethod
    fun startLocationWatch(call: PluginCall) {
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
        stopLocationWatchInternal()
        watchLocationManager = lm
        val listener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                motionDetector?.updateGpsSpeed(if (location.hasSpeed()) location.speed.toDouble() else null)
                notifyListeners("onNativeLocation", locationToJs(location, "live_gps"))
            }

            override fun onProviderDisabled(provider: String) {
                notifyListeners(
                    "onNativeLocationError",
                    JSObject().put("status", "disabled").put("message", "Provider $provider disabled.")
                )
            }
        }
        watchListener = listener
        mainHandler.post {
            try {
                if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                    lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 4000L, 3f, listener, Looper.getMainLooper())
                }
                if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 6000L, 5f, listener, Looper.getMainLooper())
                }
                call.resolve(JSObject().put("watching", true))
            } catch (e: SecurityException) {
                call.reject("Location permission denied.")
            }
        }
    }

    @PluginMethod
    fun stopLocationWatch(call: PluginCall) {
        stopLocationWatchInternal()
        call.resolve(JSObject().put("watching", false))
    }

    private fun stopLocationWatchInternal() {
        val listener = watchListener ?: return
        try {
            watchLocationManager?.removeUpdates(listener)
        } catch (_: Exception) {
        }
        watchListener = null
    }

    private fun locationToJs(loc: Location, source: String): JSObject {
        return JSObject()
            .put("latitude", loc.latitude)
            .put("longitude", loc.longitude)
            .put("accuracy", if (loc.hasAccuracy()) loc.accuracy.toDouble() else null)
            .put("speed", if (loc.hasSpeed()) loc.speed.toDouble() else null)
            .put("timestamp", loc.time)
            .put("provider", loc.provider ?: "unknown")
            .put("source", source)
    }

    // --- Safe Check-In Foreground Service ---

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

    // --- Walking / Motion Detection ---

    @PluginMethod
    fun getMotionCapabilities(call: PluginCall) {
        call.resolve(JSObject().put("sensorAvailable", motionDetector?.isSensorAvailable() ?: false))
    }

    @PluginMethod
    fun startMotionDetection(call: PluginCall) {
        val started = motionDetector?.start() ?: false
        call.resolve(JSObject().put("started", started).put("sensorAvailable", motionDetector?.isSensorAvailable() ?: false))
    }

    @PluginMethod
    fun stopMotionDetection(call: PluginCall) {
        motionDetector?.stop()
        call.resolve(JSObject().put("stopped", true))
    }

    @PluginMethod
    fun updateMotionGpsSpeed(call: PluginCall) {
        val speed = call.getDouble("speedMps")
        motionDetector?.updateGpsSpeed(speed)
        call.resolve(JSObject().put("updated", true))
    }

    // --- Interactive Fake Call: TTS & Speech Recognition ---

    private fun resolveTtsLocale(lang: String): Locale {
        return when {
            lang.startsWith("te") -> Locale("te", "IN")
            lang.startsWith("hi") -> Locale("hi", "IN")
            lang.startsWith("mr") -> Locale("mr", "IN")
            else -> Locale("en", "IN")
        }
    }

    private fun requestTransientAudioFocus() {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                .build()
            audioFocusRequest = req
            am.requestAudioFocus(req)
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        }
    }

    private fun abandonTransientAudioFocus() {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
            audioFocusRequest = null
        } else {
            @Suppress("DEPRECATION")
            am.abandonAudioFocus(null)
        }
    }

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
        if (ttsReady) {
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    notifyListeners("onTtsState", JSObject().put("state", "speaking").put("utteranceId", utteranceId))
                }

                override fun onDone(utteranceId: String?) {
                    abandonTransientAudioFocus()
                    notifyListeners("onTtsState", JSObject().put("state", "done").put("utteranceId", utteranceId))
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    abandonTransientAudioFocus()
                    notifyListeners("onTtsState", JSObject().put("state", "error").put("utteranceId", utteranceId))
                }
            })
            val pendingText = pendingSpeechText
            if (!pendingText.isNullOrBlank()) {
                val lang = pendingSpeechLang
                val rate = pendingSpeechRate
                val pitch = pendingSpeechPitch
                val gender = pendingSpeechGender
                val vol = pendingSpeechVolume
                pendingSpeechText = null
                val locale = resolveTtsLocale(lang)
                tts?.language = locale
                applyTtsVoiceForGender(locale, gender)
                tts?.setSpeechRate(rate.coerceIn(0.5f, 2.0f))
                tts?.setPitch(pitch.coerceIn(0.6f, 1.6f))
                val params = Bundle().apply {
                    putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, vol.coerceIn(0.0f, 1.0f))
                }
                requestTransientAudioFocus()
                tts?.speak(pendingText, TextToSpeech.QUEUE_FLUSH, params, "surakshak_utt_${System.currentTimeMillis()}")
            }
        }
    }

    @PluginMethod
    fun checkTtsAvailability(call: PluginCall) {
        mainHandler.post {
            if (tts == null) {
                tts = TextToSpeech(context, this)
            }
            val langs = JSObject()
            val codes = listOf("en", "te", "hi", "mr")
            for (code in codes) {
                val res = tts?.isLanguageAvailable(resolveTtsLocale(code)) ?: TextToSpeech.LANG_NOT_SUPPORTED
                langs.put(code, res >= TextToSpeech.LANG_AVAILABLE)
            }
            val voiceCount = try {
                tts?.voices?.size ?: 0
            } catch (_: Exception) {
                0
            }
            call.resolve(
                JSObject()
                    .put("available", tts != null)
                    .put("initialized", ttsReady)
                    .put("languages", langs)
                    .put("voiceCount", voiceCount)
            )
        }
    }

    private fun applyTtsVoiceForGender(locale: Locale, gender: String) {
        val engine = tts ?: return
        try {
            val voices = engine.voices ?: return
            val langMatches = voices.filter { v ->
                v.locale?.language == locale.language && !v.isNetworkConnectionRequired
            }
            val pool = if (langMatches.isNotEmpty()) langMatches else voices.filter { it.locale?.language == locale.language }
            if (pool.isEmpty()) return
            val targetFemale = gender.lowercase() != "male"
            val matched = pool.firstOrNull { v ->
                val name = v.name.lowercase()
                val feats = v.features?.joinToString(" ")?.lowercase() ?: ""
                if (targetFemale) {
                    name.contains("female") || name.contains("-f-") || name.endsWith("f") || feats.contains("female")
                } else {
                    name.contains("male") || name.contains("-m-") || name.endsWith("m") || feats.contains("male")
                }
            }
            if (matched != null) {
                engine.voice = matched
            }
        } catch (_: Exception) {
            // Gracefully fall back to default engine voice + pitch adjustment
        }
    }

    @PluginMethod
    fun speakText(call: PluginCall) {
        val text = call.getString("text") ?: ""
        val lang = call.getString("lang") ?: "en"
        val rate = call.getFloat("rate") ?: 1.0f
        val pitch = call.getFloat("pitch") ?: 1.0f
        val voiceGender = call.getString("voiceGender") ?: "female"
        val volume = call.getFloat("volume") ?: 1.0f
        val queueMode = call.getString("queueMode") ?: "flush"
        val utteranceId = call.getString("utteranceId") ?: "surakshak_utt_${System.currentTimeMillis()}"
        if (text.isBlank()) {
            call.reject("Text is required.")
            return
        }
        mainHandler.post {
            if (tts == null) {
                pendingSpeechText = text
                pendingSpeechLang = lang
                pendingSpeechRate = rate
                pendingSpeechPitch = pitch
                pendingSpeechGender = voiceGender
                pendingSpeechVolume = volume
                tts = TextToSpeech(context, this)
                call.resolve(JSObject().put("queued", true).put("initializing", true))
                return@post
            }
            if (!ttsReady) {
                pendingSpeechText = text
                pendingSpeechLang = lang
                pendingSpeechRate = rate
                pendingSpeechPitch = pitch
                pendingSpeechGender = voiceGender
                pendingSpeechVolume = volume
                call.resolve(JSObject().put("queued", true).put("initializing", true))
                return@post
            }
            val locale = resolveTtsLocale(lang)
            val langStatus = tts?.setLanguage(locale) ?: TextToSpeech.LANG_NOT_SUPPORTED
            val fallbackUsed = langStatus < TextToSpeech.LANG_AVAILABLE
            if (fallbackUsed) {
                tts?.setLanguage(Locale("en", "IN"))
            }
            applyTtsVoiceForGender(locale, voiceGender)
            tts?.setSpeechRate(rate.coerceIn(0.5f, 2.0f))
            tts?.setPitch(pitch.coerceIn(0.6f, 1.6f))
            val params = Bundle().apply {
                putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume.coerceIn(0.0f, 1.0f))
            }
            val mode = if (queueMode == "add") TextToSpeech.QUEUE_ADD else TextToSpeech.QUEUE_FLUSH
            requestTransientAudioFocus()
            val result = tts?.speak(text, mode, params, utteranceId)
            call.resolve(
                JSObject()
                    .put("queued", result == TextToSpeech.SUCCESS)
                    .put("fallbackUsed", fallbackUsed)
                    .put("utteranceId", utteranceId)
            )
        }
    }

    @PluginMethod
    fun stopSpeaking(call: PluginCall) {
        mainHandler.post {
            tts?.stop()
            abandonTransientAudioFocus()
            call.resolve(JSObject().put("stopped", true))
        }
    }

    @PluginMethod
    fun startSpeechRecognition(call: PluginCall) {
        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (!hasMic) {
            call.resolve(JSObject().put("started", false).put("error", "microphone_permission_denied"))
            return
        }
        val lang = call.getString("lang") ?: "en"
        mainHandler.post {
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                call.resolve(JSObject().put("started", false).put("error", "speech_recognition_unavailable"))
                return@post
            }
            speechRecognizer?.destroy()
            speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
                setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onError(error: Int) {
                        notifyListeners("onSpeechError", JSObject().put("code", error))
                    }

                    override fun onResults(results: Bundle?) {
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull() ?: ""
                        notifyListeners("onSpeechResult", JSObject().put("text", text).put("isFinal", true))
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull() ?: ""
                        if (text.isNotEmpty()) {
                            notifyListeners("onSpeechResult", JSObject().put("text", text).put("isFinal", false))
                        }
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
            }
            val recognitionLocale = when {
                lang.startsWith("te") -> "te-IN"
                lang.startsWith("hi") -> "hi-IN"
                lang.startsWith("mr") -> "mr-IN"
                else -> "en-IN"
            }
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, recognitionLocale)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }
            speechRecognizer?.startListening(intent)
            call.resolve(JSObject().put("started", true))
        }
    }

    @PluginMethod
    fun stopSpeechRecognition(call: PluginCall) {
        mainHandler.post {
            speechRecognizer?.stopListening()
            call.resolve(JSObject().put("stopped", true))
        }
    }

    @PluginMethod
    fun setSpeakerphoneOn(call: PluginCall) {
        val enabled = call.getBoolean("enabled") ?: true
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        if (am != null) {
            am.mode = if (enabled) AudioManager.MODE_NORMAL else AudioManager.MODE_IN_COMMUNICATION
            @Suppress("DEPRECATION")
            am.isSpeakerphoneOn = enabled
        }
        call.resolve(JSObject().put("speaker", enabled))
    }

    @PluginMethod
    fun releaseAudioResources(call: PluginCall) {
        releaseAudioInternal()
        call.resolve(JSObject().put("released", true))
    }

    private fun getRecordingsDir(): File {
        val dir = File(context.filesDir, "surakshak_recordings")
        if (!dir.exists()) {
            dir.mkdirs()
        }
        return dir
    }

    private fun isSafeRecordingPath(path: String): File? {
        return try {
            val dir = getRecordingsDir().canonicalFile
            val target = File(path).canonicalFile
            if (target.path.startsWith(dir.path + File.separator)) target else null
        } catch (_: Exception) {
            null
        }
    }

    @PluginMethod
    fun startAudioRecording(call: PluginCall) {
        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (!hasMic) {
            call.resolve(JSObject().put("started", false).put("error", "microphone_permission_denied"))
            return
        }
        mainHandler.post {
            try {
                mediaRecorder?.apply {
                    try { stop() } catch (_: Exception) {}
                    release()
                }
                mediaRecorder = null
                val recId = "rec_${System.currentTimeMillis()}"
                val filename = "$recId.m4a"
                val file = File(getRecordingsDir(), filename)
                val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    MediaRecorder(context)
                } else {
                    @Suppress("DEPRECATION")
                    MediaRecorder()
                }
                recorder.setAudioSource(MediaRecorder.AudioSource.MIC)
                recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                recorder.setAudioEncodingBitRate(96000)
                recorder.setAudioSamplingRate(44100)
                recorder.setOutputFile(file.absolutePath)
                recorder.prepare()
                recorder.start()
                mediaRecorder = recorder
                activeRecordingFile = file
                activeRecordingId = recId
                activeRecordingStartedAt = System.currentTimeMillis()
                call.resolve(
                    JSObject()
                        .put("started", true)
                        .put("recordingId", recId)
                        .put("filename", filename)
                        .put("localPath", file.absolutePath)
                        .put("mimeType", "audio/mp4")
                )
            } catch (e: Exception) {
                mediaRecorder = null
                activeRecordingFile = null
                call.resolve(JSObject().put("started", false).put("error", e.message ?: "recording_start_failed"))
            }
        }
    }

    @PluginMethod
    fun stopAudioRecording(call: PluginCall) {
        mainHandler.post {
            val file = activeRecordingFile
            val recId = activeRecordingId
            val startedAt = activeRecordingStartedAt
            try {
                mediaRecorder?.stop()
            } catch (_: Exception) {
                // ignore short-stop exception
            }
            try {
                mediaRecorder?.release()
            } catch (_: Exception) {}
            mediaRecorder = null
            activeRecordingFile = null
            activeRecordingId = null
            val durationMs = if (startedAt > 0L) (System.currentTimeMillis() - startedAt).coerceAtLeast(1000L) else 0L
            val sizeBytes = if (file != null && file.exists()) file.length() else 0L
            call.resolve(
                JSObject()
                    .put("stopped", true)
                    .put("recordingId", recId ?: "")
                    .put("filename", file?.name ?: "")
                    .put("localPath", file?.absolutePath ?: "")
                    .put("sizeBytes", sizeBytes)
                    .put("durationMs", durationMs)
                    .put("mimeType", "audio/mp4")
            )
        }
    }

    @PluginMethod
    fun playAudioFile(call: PluginCall) {
        val localPath = call.getString("localPath") ?: ""
        val positionMs = call.getInt("positionMs") ?: 0
        val file = isSafeRecordingPath(localPath)
        if (file == null || !file.exists()) {
            call.resolve(JSObject().put("playing", false).put("error", "file_not_found"))
            return
        }
        mainHandler.post {
            try {
                mediaPlayer?.apply {
                    try { stop() } catch (_: Exception) {}
                    release()
                }
                mediaPlayer = null
                requestTransientAudioFocus()
                val mp = MediaPlayer().apply {
                    setDataSource(file.absolutePath)
                    prepare()
                    if (positionMs > 0 && positionMs < duration) {
                        seekTo(positionMs)
                    }
                    setOnCompletionListener {
                        abandonTransientAudioFocus()
                        notifyListeners("onAudioPlaybackState", JSObject().put("state", "completed").put("localPath", file.absolutePath))
                    }
                    setOnErrorListener { _, what, extra ->
                        abandonTransientAudioFocus()
                        notifyListeners("onAudioPlaybackState", JSObject().put("state", "error").put("code", what).put("extra", extra))
                        true
                    }
                    start()
                }
                mediaPlayer = mp
                notifyListeners("onAudioPlaybackState", JSObject().put("state", "playing").put("localPath", file.absolutePath).put("durationMs", mp.duration))
                call.resolve(JSObject().put("playing", true).put("durationMs", mp.duration))
            } catch (e: Exception) {
                abandonTransientAudioFocus()
                call.resolve(JSObject().put("playing", false).put("error", e.message ?: "playback_failed"))
            }
        }
    }

    @PluginMethod
    fun pauseAudioPlayback(call: PluginCall) {
        mainHandler.post {
            val mp = mediaPlayer
            if (mp != null && mp.isPlaying) {
                mp.pause()
                abandonTransientAudioFocus()
                notifyListeners("onAudioPlaybackState", JSObject().put("state", "paused").put("positionMs", mp.currentPosition))
                call.resolve(JSObject().put("paused", true).put("positionMs", mp.currentPosition))
            } else {
                call.resolve(JSObject().put("paused", false))
            }
        }
    }

    @PluginMethod
    fun resumeAudioPlayback(call: PluginCall) {
        mainHandler.post {
            val mp = mediaPlayer
            if (mp != null && !mp.isPlaying) {
                requestTransientAudioFocus()
                mp.start()
                notifyListeners("onAudioPlaybackState", JSObject().put("state", "playing").put("positionMs", mp.currentPosition))
                call.resolve(JSObject().put("playing", true).put("positionMs", mp.currentPosition))
            } else {
                call.resolve(JSObject().put("playing", false))
            }
        }
    }

    @PluginMethod
    fun seekAudioPlayback(call: PluginCall) {
        val positionMs = call.getInt("positionMs") ?: 0
        mainHandler.post {
            val mp = mediaPlayer
            if (mp != null) {
                val clamped = positionMs.coerceIn(0, mp.duration.coerceAtLeast(0))
                mp.seekTo(clamped)
                call.resolve(JSObject().put("seeked", true).put("positionMs", clamped).put("durationMs", mp.duration))
            } else {
                call.resolve(JSObject().put("seeked", false))
            }
        }
    }

    @PluginMethod
    fun stopAudioPlayback(call: PluginCall) {
        mainHandler.post {
            mediaPlayer?.apply {
                try { stop() } catch (_: Exception) {}
                release()
            }
            mediaPlayer = null
            abandonTransientAudioFocus()
            notifyListeners("onAudioPlaybackState", JSObject().put("state", "stopped"))
            call.resolve(JSObject().put("stopped", true))
        }
    }

    @PluginMethod
    fun getAudioPlaybackState(call: PluginCall) {
        mainHandler.post {
            val mp = mediaPlayer
            call.resolve(
                JSObject()
                    .put("isPlaying", mp?.isPlaying ?: false)
                    .put("positionMs", mp?.currentPosition ?: 0)
                    .put("durationMs", mp?.duration ?: 0)
            )
        }
    }

    @PluginMethod
    fun deleteAudioFile(call: PluginCall) {
        val localPath = call.getString("localPath") ?: ""
        val file = isSafeRecordingPath(localPath)
        if (file == null) {
            call.resolve(JSObject().put("deleted", false).put("error", "invalid_path"))
            return
        }
        val deleted = if (file.exists()) file.delete() else true
        call.resolve(JSObject().put("deleted", deleted))
    }

    @PluginMethod
    fun getStorageInfo(call: PluginCall) {
        val dir = getRecordingsDir()
        val files = dir.listFiles()?.size ?: 0
        call.resolve(
            JSObject()
                .put("recordingsDir", dir.absolutePath)
                .put("recordingFileCount", files)
                .put("usableSpaceBytes", context.filesDir.usableSpace)
                .put("totalSpaceBytes", context.filesDir.totalSpace)
        )
    }

    @PluginMethod
    fun startFakeCallRingtone(call: PluginCall) {
        val requestedVol = (call.getDouble("volume") ?: 0.95).toFloat().coerceIn(0.0f, 1.0f)
        mainHandler.post {
            stopFakeCallRingtoneInternal()
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            val ringerMode = am?.ringerMode ?: AudioManager.RINGER_MODE_NORMAL
            val ringerLabel = when (ringerMode) {
                AudioManager.RINGER_MODE_SILENT -> "silent"
                AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
                else -> "normal"
            }
            if (ringerMode == AudioManager.RINGER_MODE_SILENT || ringerMode == AudioManager.RINGER_MODE_VIBRATE) {
                call.resolve(
                    JSObject()
                        .put("started", false)
                        .put("ringerMode", ringerLabel)
                        .put("dndActive", false)
                        .put("reason", "device_$ringerLabel")
                )
                return@post
            }
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val filter = nm.currentInterruptionFilter
                if (filter == NotificationManager.INTERRUPTION_FILTER_NONE ||
                    filter == NotificationManager.INTERRUPTION_FILTER_ALARMS ||
                    filter == NotificationManager.INTERRUPTION_FILTER_PRIORITY
                ) {
                    call.resolve(
                        JSObject()
                            .put("started", false)
                            .put("ringerMode", ringerLabel)
                            .put("dndActive", true)
                            .put("reason", "dnd_active")
                    )
                    return@post
                }
            }

            requestTransientAudioFocus()

            val candidateUris = listOfNotNull(
                try { RingtoneManager.getActualDefaultRingtoneUri(context, RingtoneManager.TYPE_RINGTONE) } catch (_: Exception) { null },
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ).distinct()

            // 1. Primary: MediaPlayer with USAGE_NOTIFICATION_RINGTONE
            for (uri in candidateUris) {
                try {
                    val player = MediaPlayer().apply {
                        setAudioAttributes(
                            AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                        )
                        setDataSource(context, uri)
                        isLooping = true
                        setVolume(requestedVol, requestedVol)
                        setOnErrorListener { _, _, _ ->
                            stopFakeCallRingtoneInternal()
                            true
                        }
                        prepare()
                        start()
                    }
                    ringtonePlayer = player
                    call.resolve(
                        JSObject()
                            .put("started", true)
                            .put("ringerMode", ringerLabel)
                            .put("dndActive", false)
                            .put("backend", "media_player")
                    )
                    return@post
                } catch (_: Exception) {
                    stopFakeCallRingtoneInternal()
                }
            }

            // 2. Fallback for Redmi/MIUI scoped ringtone URIs: RingtoneManager.getRingtone
            for (uri in candidateUris) {
                try {
                    val rt = RingtoneManager.getRingtone(context, uri) ?: continue
                    rt.audioAttributes = AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        rt.isLooping = true
                        rt.volume = requestedVol
                    }
                    rt.play()
                    activeRingtone = rt
                    call.resolve(
                        JSObject()
                            .put("started", true)
                            .put("ringerMode", ringerLabel)
                            .put("dndActive", false)
                            .put("backend", "ringtone_manager")
                    )
                    return@post
                } catch (_: Exception) {
                    stopFakeCallRingtoneInternal()
                }
            }

            // 3. Final native fallback when ringer is NORMAL: ToneGenerator on STREAM_RING
            try {
                val volPct = (requestedVol * 100f).toInt().coerceIn(15, 100)
                val tg = ToneGenerator(AudioManager.STREAM_RING, volPct)
                ringtoneToneGenerator = tg
                val runnable = object : Runnable {
                    override fun run() {
                        if (ringtoneToneGenerator == null) return
                        try {
                            ringtoneToneGenerator?.startTone(ToneGenerator.TONE_SUP_RINGTONE, 1200)
                        } catch (_: Exception) {}
                        mainHandler.postDelayed(this, 2200L)
                    }
                }
                ringtoneBurstRunnable = runnable
                mainHandler.post(runnable)
                call.resolve(
                    JSObject()
                        .put("started", true)
                        .put("ringerMode", ringerLabel)
                        .put("dndActive", false)
                        .put("backend", "tone_generator")
                )
            } catch (e: Exception) {
                stopFakeCallRingtoneInternal()
                call.resolve(
                    JSObject()
                        .put("started", false)
                        .put("ringerMode", ringerLabel)
                        .put("reason", e.message ?: "ringtone_error")
                )
            }
        }
    }

    @PluginMethod
    fun stopFakeCallRingtone(call: PluginCall) {
        mainHandler.post {
            stopFakeCallRingtoneInternal()
            call.resolve(JSObject().put("stopped", true))
        }
    }

    private fun stopFakeCallRingtoneInternal() {
        ringtoneBurstRunnable?.let { mainHandler.removeCallbacks(it) }
        ringtoneBurstRunnable = null
        try { ringtoneToneGenerator?.stopTone() } catch (_: Exception) {}
        try { ringtoneToneGenerator?.release() } catch (_: Exception) {}
        ringtoneToneGenerator = null
        try { activeRingtone?.stop() } catch (_: Exception) {}
        activeRingtone = null
        try { ringtonePlayer?.stop() } catch (_: Exception) {}
        try { ringtonePlayer?.release() } catch (_: Exception) {}
        ringtonePlayer = null
    }

    private fun releaseAudioInternal() {
        mainHandler.post {
            stopFakeCallRingtoneInternal()
            tts?.stop()
            tts?.shutdown()
            tts = null
            ttsReady = false
            pendingSpeechText = null
            speechRecognizer?.cancel()
            speechRecognizer?.destroy()
            speechRecognizer = null
            try { mediaRecorder?.stop() } catch (_: Exception) {}
            try { mediaRecorder?.release() } catch (_: Exception) {}
            mediaRecorder = null
            try { mediaPlayer?.stop() } catch (_: Exception) {}
            try { mediaPlayer?.release() } catch (_: Exception) {}
            mediaPlayer = null
            abandonTransientAudioFocus()
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            if (am != null) {
                am.mode = AudioManager.MODE_NORMAL
                @Suppress("DEPRECATION")
                am.isSpeakerphoneOn = false
            }
        }
    }

    // --- Bluetooth & Keystore ---

    @PluginMethod
    fun getBluetoothStatus(call: PluginCall) {
        val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter: BluetoothAdapter? = bm?.adapter
        val supported = adapter != null
        val enabled = adapter?.isEnabled ?: false
        val scanGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED &&
                ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
        } else {
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        }
        val advertiseGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_ADVERTISE) == PackageManager.PERMISSION_GRANTED
        } else scanGranted
        val locationPermissionGranted =
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        val locationServicesEnabled = try {
            lm != null && (lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER))
        } catch (_: Exception) { false }
        val leCodedPhySupported = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            adapter?.isLeCodedPhySupported ?: false
        } else false
        val le2MPhySupported = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            adapter?.isLe2MPhySupported ?: false
        } else false
        call.resolve(
            JSObject()
                .put("supported", supported)
                .put("enabled", enabled)
                .put("permissionGranted", scanGranted)
                .put("advertisePermissionGranted", advertiseGranted)
                .put("scannerAvailable", adapter?.bluetoothLeScanner != null)
                .put("blePeripheralSupported", adapter?.bluetoothLeAdvertiser != null)
                .put("multipleAdvSupported", adapter?.isMultipleAdvertisementSupported ?: false)
                .put("leCodedPhySupported", leCodedPhySupported)
                .put("le2MPhySupported", le2MPhySupported)
                .put("locationPermissionGranted", locationPermissionGranted)
                .put("locationServicesEnabled", locationServicesEnabled)
        )
    }

    @PluginMethod
    fun requestBluetoothPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (getPermissionState("bluetooth") == PermissionState.GRANTED) {
                call.resolve(JSObject().put("granted", true))
                return
            }
            requestPermissionForAlias("bluetooth", call, "bluetoothPermCallback")
        } else {
            if (getPermissionState("location") == PermissionState.GRANTED) {
                call.resolve(JSObject().put("granted", true))
                return
            }
            requestPermissionForAlias("location", call, "locationPermCallback")
        }
    }

    @PermissionCallback
    private fun bluetoothPermCallback(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState("bluetooth") == PermissionState.GRANTED))
    }

    @PluginMethod
    fun startBleRadarScan(call: PluginCall) {
        val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter = bm?.adapter
        if (adapter == null) {
            call.resolve(JSObject().put("started", false).put("status", "unsupported"))
            return
        }
        if (!adapter.isEnabled) {
            call.resolve(JSObject().put("started", false).put("status", "disabled"))
            return
        }
        val hasScan = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED
        } else {
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        }
        if (!hasScan) {
            call.resolve(JSObject().put("started", false).put("status", "permission_denied"))
            return
        }

        val scanner = adapter.bluetoothLeScanner
        if (scanner == null) {
            call.resolve(JSObject().put("started", false).put("status", "unsupported"))
            return
        }

        stopBleScanInternal()
        val nowMs = System.currentTimeMillis()
        val staleAddrs = discoveredBleTimestamps.filterValues { nowMs - it > 60_000L }.keys.toList()
        for (stale in staleAddrs) {
            discoveredBleTimestamps.remove(stale)
            discoveredBleDevices.remove(stale)
        }
        bleScanner = scanner

        val serviceUuid = ParcelUuid(UUID.fromString("6b8e5f10-4d3a-4e12-9f50-574f4d454e53"))
        val scanModeParam = call.getString("scanMode") ?: "low_latency"
        val androidScanMode = when (scanModeParam) {
            "low_power" -> ScanSettings.SCAN_MODE_LOW_POWER
            "balanced" -> ScanSettings.SCAN_MODE_BALANCED
            else -> ScanSettings.SCAN_MODE_LOW_LATENCY
        }
        val scanWindowMs = (call.getInt("scanWindowMs") ?: 25000).toLong().coerceIn(8000L, 30000L)
        val settings = ScanSettings.Builder()
            .setScanMode(androidScanMode)
            .setCallbackType(ScanSettings.CALLBACK_TYPE_ALL_MATCHES)
            .setMatchMode(ScanSettings.MATCH_MODE_AGGRESSIVE)
            .setNumOfMatches(ScanSettings.MATCH_NUM_MAX_ADVERTISEMENT)
            .build()
        val lastEmittedAt = java.util.concurrent.ConcurrentHashMap<String, Long>()
        val surakshakManufacturerId = 0x5352

        fun anonymizeAddress(addr: String): String {
            return try {
                val digest = java.security.MessageDigest.getInstance("SHA-256")
                    .digest(addr.toByteArray(Charsets.UTF_8))
                val hex = digest.take(3).joinToString("") { "%02X".format(it) }
                "BT-$hex"
            } catch (_: Exception) {
                "BT-${addr.replace(":", "").takeLast(6).uppercase()}"
            }
        }

        fun handleScanResult(result: ScanResult?) {
            val dev = result?.device ?: return
            val addr = dev.address ?: return
            val now = System.currentTimeMillis()
            val prevEmit = lastEmittedAt[addr] ?: 0L
            if (now - prevEmit < 1500L) {
                return
            }
            lastEmittedAt[addr] = now

            val record = result.scanRecord
            val serviceData = record?.getServiceData(serviceUuid)
            val mfgData = record?.getManufacturerSpecificData(surakshakManufacturerId)
            val mfgToken = mfgData?.let { String(it, Charsets.UTF_8).trim() }
                ?.takeIf { it.startsWith("SR1|") }
                ?.removePrefix("SR1|")
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
            val hasServiceUuid = record?.serviceUuids?.contains(serviceUuid) == true
            val isSurakshak = hasServiceUuid || serviceData != null || mfgToken != null

            if (isSurakshak) {
                discoveredBleDevices[addr] = dev
                discoveredBleTimestamps[addr] = now
                val rawAdvId = serviceData?.let { String(it, Charsets.UTF_8).trim() }?.removePrefix("WS1|")?.trim()
                val advertisedId = mfgToken ?: rawAdvId?.takeIf { it.isNotEmpty() }
                val suffix = addr.replace(":", "").takeLast(8).uppercase()
                val participantId = advertisedId ?: "WS-$suffix"
                notifyListeners(
                    "onBlePeerDiscovered",
                    JSObject()
                        .put("participantId", participantId)
                        .put("address", addr)
                        .put("rssi", result.rssi)
                        .put("deviceCategory", "surakshak_user")
                        .put("bleToken", advertisedId ?: org.json.JSONObject.NULL)
                )
            } else {
                // Normal Bluetooth LE device: strictly anonymized, never stored for GATT messaging
                val anonId = anonymizeAddress(addr)
                notifyListeners(
                    "onBlePeerDiscovered",
                    JSObject()
                        .put("participantId", anonId)
                        .put("address", "")
                        .put("rssi", result.rssi)
                        .put("deviceCategory", "normal_bluetooth")
                )
            }
        }

        val cb = object : ScanCallback() {
            override fun onScanResult(callbackType: Int, result: ScanResult?) {
                handleScanResult(result)
            }

            override fun onBatchScanResults(results: MutableList<ScanResult>?) {
                results?.forEach { handleScanResult(it) }
            }

            override fun onScanFailed(errorCode: Int) {
                notifyListeners("onBleScanError", JSObject().put("code", errorCode))
            }
        }
        bleScanCallback = cb
        try {
            scanner.startScan(null, settings, cb)
            // Respect Android background scanning limits with a 25s scan window
            val timeoutRun = Runnable {
                if (bleScanCallback === cb) {
                    stopBleScanInternal()
                    notifyListeners("onBleScanTimeout", JSObject().put("timedOut", true))
                }
            }
            bleScanTimeoutRunnable = timeoutRun
            mainHandler.postDelayed(timeoutRun, scanWindowMs)
            call.resolve(JSObject().put("started", true).put("status", "active"))
        } catch (e: SecurityException) {
            call.resolve(JSObject().put("started", false).put("status", "permission_denied").put("error", e.message))
        } catch (e: Exception) {
            call.resolve(JSObject().put("started", false).put("status", "error").put("error", e.message))
        }
    }

    @PluginMethod
    fun stopBleRadarScan(call: PluginCall) {
        stopBleScanInternal()
        call.resolve(JSObject().put("stopped", true))
    }

    private fun stopBleScanInternal() {
        bleScanTimeoutRunnable?.let { mainHandler.removeCallbacks(it) }
        bleScanTimeoutRunnable = null
        val cb = bleScanCallback
        val scanner = bleScanner
        if (cb != null && scanner != null) {
            try {
                scanner.stopScan(cb)
            } catch (_: Exception) {
            }
        }
        bleScanCallback = null
        bleScanner = null
    }

    @PluginMethod
    fun startBleAdvertising(call: PluginCall) {
        val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter = bm?.adapter
        if (adapter == null) {
            call.resolve(JSObject().put("advertising", false).put("status", "unsupported"))
            return
        }
        if (!adapter.isEnabled) {
            call.resolve(JSObject().put("advertising", false).put("status", "disabled"))
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val hasAdv = ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_ADVERTISE) == PackageManager.PERMISSION_GRANTED
            val hasConn = ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
            if (!hasAdv || !hasConn) {
                call.resolve(JSObject().put("advertising", false).put("status", "permission_denied"))
                return
            }
        }
        val advertiser = adapter.bluetoothLeAdvertiser
        if (advertiser == null) {
            call.resolve(JSObject().put("advertising", false).put("status", "unsupported").put("error", "ble_peripheral_unsupported"))
            return
        }

        stopBleAdvertisingInternal()
        val serviceUuid = UUID.fromString("6b8e5f10-4d3a-4e12-9f50-574f4d454e53")
        val charUuid = UUID.fromString("6b8e5f11-4d3a-4e12-9f50-574f4d454e53")
        val cccdUuid = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")

        try {
            val gattServer = bm.openGattServer(context, object : BluetoothGattServerCallback() {
                override fun onConnectionStateChange(device: BluetoothDevice, status: Int, newState: Int) {
                    if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                        subscribedBleClients.remove(device.address)
                    }
                }

                override fun onDescriptorWriteRequest(
                    device: BluetoothDevice,
                    requestId: Int,
                    descriptor: BluetoothGattDescriptor,
                    preparedWrite: Boolean,
                    responseNeeded: Boolean,
                    offset: Int,
                    value: ByteArray?
                ) {
                    if (descriptor.uuid == cccdUuid) {
                        val enabled = value != null && value.isNotEmpty() && value[0].toInt() != 0
                        if (enabled) {
                            subscribedBleClients[device.address] = device
                        } else {
                            subscribedBleClients.remove(device.address)
                        }
                        if (responseNeeded) {
                            bleGattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null)
                        }
                    } else if (responseNeeded) {
                        bleGattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_REQUEST_NOT_SUPPORTED, 0, null)
                    }
                }

                override fun onCharacteristicWriteRequest(
                    device: BluetoothDevice,
                    requestId: Int,
                    characteristic: BluetoothGattCharacteristic,
                    preparedWrite: Boolean,
                    responseNeeded: Boolean,
                    offset: Int,
                    value: ByteArray?
                ) {
                    if (characteristic.uuid == charUuid && value != null) {
                        val rawFrame = String(value, Charsets.UTF_8)
                        var assembledPayload: String? = null
                        if (rawFrame.startsWith("CHK|")) {
                            val parts = rawFrame.split("|", limit = 4)
                            if (parts.size == 4) {
                                val msgId = "${device.address}:${parts[1]}"
                                val idxTotal = parts[2].split("/")
                                val idx = idxTotal.getOrNull(0)?.toIntOrNull()
                                val total = idxTotal.getOrNull(1)?.toIntOrNull()
                                if (idx != null && total != null && total > 0 && idx in 0 until total) {
                                    val map = bleChunkBuffers.getOrPut(msgId) { mutableMapOf() }
                                    map[idx] = parts[3]
                                    if (map.size == total) {
                                        assembledPayload = (0 until total).joinToString("") { map[it] ?: "" }
                                        bleChunkBuffers.remove(msgId)
                                    }
                                }
                            }
                        } else {
                            assembledPayload = rawFrame
                        }

                        if (assembledPayload != null) {
                            val payloadHash = assembledPayload.hashCode()
                            if (receivedBleAlertHashes.add(payloadHash)) {
                                if (receivedBleAlertHashes.size > 50) {
                                    receivedBleAlertHashes.clear()
                                    receivedBleAlertHashes.add(payloadHash)
                                }
                                notifyListeners(
                                    "onBleAlertReceived",
                                    JSObject()
                                        .put("fromAddress", device.address ?: "unknown")
                                        .put("payload", assembledPayload)
                                        .put("receivedAt", System.currentTimeMillis())
                                )
                            }
                            val ackId = try {
                                org.json.JSONObject(assembledPayload).optString("alertId", "ok")
                            } catch (_: Exception) { "ok" }
                            val ackBytes = "ACK|$ackId".toByteArray(Charsets.UTF_8)
                            val srv = bleGattServer
                            val ch = bleGattChar
                            if (srv != null && ch != null) {
                                try {
                                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                        srv.notifyCharacteristicChanged(device, ch, false, ackBytes)
                                    } else {
                                        @Suppress("DEPRECATION")
                                        ch.value = ackBytes
                                        @Suppress("DEPRECATION")
                                        srv.notifyCharacteristicChanged(device, ch, false)
                                    }
                                } catch (_: Exception) {}
                            }
                        }
                        if (responseNeeded) {
                            bleGattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null)
                        }
                    } else if (responseNeeded) {
                        bleGattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_FAILURE, 0, null)
                    }
                }
            })
            if (gattServer != null) {
                val service = BluetoothGattService(serviceUuid, BluetoothGattService.SERVICE_TYPE_PRIMARY)
                val charac = BluetoothGattCharacteristic(
                    charUuid,
                    BluetoothGattCharacteristic.PROPERTY_WRITE or BluetoothGattCharacteristic.PROPERTY_READ or BluetoothGattCharacteristic.PROPERTY_NOTIFY,
                    BluetoothGattCharacteristic.PERMISSION_WRITE or BluetoothGattCharacteristic.PERMISSION_READ
                )
                val cccd = BluetoothGattDescriptor(
                    cccdUuid,
                    BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE
                )
                charac.addDescriptor(cccd)
                service.addCharacteristic(charac)
                gattServer.addService(service)
                bleGattChar = charac
                bleGattServer = gattServer
            }

            val settings = AdvertiseSettings.Builder()
                .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
                .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM)
                .setConnectable(true)
                .build()
            val tokenStr = (call.getString("participantId") ?: "WS-PEER").take(11)
            val rawPid = "WS1|$tokenStr".take(13).toByteArray(Charsets.UTF_8)
            val compactMfgPayload = "SR1|${tokenStr.take(8)}".toByteArray(Charsets.UTF_8)
            val data = AdvertiseData.Builder()
                .setIncludeDeviceName(false)
                .addServiceUuid(ParcelUuid(serviceUuid))
                .addManufacturerData(0x5352, compactMfgPayload)
                .build()
            val scanResponse = AdvertiseData.Builder()
                .setIncludeDeviceName(false)
                .addServiceData(ParcelUuid(serviceUuid), rawPid)
                .build()
            val advResolved = java.util.concurrent.atomic.AtomicBoolean(false)
            val advCb = object : AdvertiseCallback() {
                override fun onStartSuccess(settingsInEffect: AdvertiseSettings?) {
                    if (advResolved.compareAndSet(false, true)) {
                        call.resolve(JSObject().put("advertising", true).put("status", "active"))
                    }
                }

                override fun onStartFailure(errorCode: Int) {
                    if (errorCode == ADVERTISE_FAILED_DATA_TOO_LARGE) {
                        try {
                            advertiser.startAdvertising(settings, data, this)
                            return
                        } catch (_: Exception) {}
                    }
                    if (advResolved.compareAndSet(false, true)) {
                        call.resolve(JSObject().put("advertising", false).put("status", "error").put("error", "advertise_error_$errorCode"))
                    }
                }
            }
            bleAdvertiser = advertiser
            bleAdvertiseCallback = advCb
            advertiser.startAdvertising(settings, data, scanResponse, advCb)
        } catch (e: SecurityException) {
            call.resolve(JSObject().put("advertising", false).put("status", "permission_denied").put("error", e.message))
        } catch (e: Exception) {
            call.resolve(JSObject().put("advertising", false).put("status", "error").put("error", e.message))
        }
    }

    @PluginMethod
    fun stopBleAdvertising(call: PluginCall) {
        stopBleAdvertisingInternal()
        call.resolve(JSObject().put("stopped", true))
    }

    private fun stopBleAdvertisingInternal() {
        val adv = bleAdvertiser
        val cb = bleAdvertiseCallback
        if (adv != null && cb != null) {
            try { adv.stopAdvertising(cb) } catch (_: Exception) {}
        }
        bleAdvertiseCallback = null
        bleAdvertiser = null
        subscribedBleClients.clear()
        bleGattChar = null
        try { bleGattServer?.close() } catch (_: Exception) {}
        bleGattServer = null
    }

    private fun chunkPayloadForBle(payload: String, maxChunkBytes: Int): List<ByteArray> {
        val rawBytes = payload.toByteArray(Charsets.UTF_8)
        if (rawBytes.size <= maxChunkBytes) {
            return listOf(rawBytes)
        }
        val msgId = (System.currentTimeMillis() and 0xFFFF).toString(16).uppercase()
        val sliceChars = (maxChunkBytes - 24).coerceAtLeast(8)
        val slices = payload.chunked(sliceChars)
        return slices.mapIndexed { idx, part ->
            "CHK|$msgId|$idx/${slices.size}|$part".toByteArray(Charsets.UTF_8)
        }
    }

    @PluginMethod
    fun sendBleRadarPacket(call: PluginCall) {
        val address = call.getString("address") ?: ""
        val payload = call.getString("payload") ?: ""
        if (address.isBlank() || payload.isBlank()) {
            call.resolve(JSObject().put("sent", false).put("status", "failed").put("error", "no_peer_selected"))
            return
        }
        val dev = discoveredBleDevices[address]
        if (dev == null) {
            call.resolve(JSObject().put("sent", false).put("status", "failed").put("error", "peer_not_found"))
            return
        }
        val hasConnect = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
        } else true
        if (!hasConnect) {
            call.resolve(JSObject().put("sent", false).put("status", "permission_denied"))
            return
        }

        val serviceUuid = UUID.fromString("6b8e5f10-4d3a-4e12-9f50-574f4d454e53")
        val charUuid = UUID.fromString("6b8e5f11-4d3a-4e12-9f50-574f4d454e53")
        val cccdUuid = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
        val resolved = java.util.concurrent.atomic.AtomicBoolean(false)
        fun finishOnce(obj: JSObject, gatt: BluetoothGatt? = null) {
            if (resolved.compareAndSet(false, true)) {
                try { gatt?.disconnect() } catch (_: Exception) {}
                try { gatt?.close() } catch (_: Exception) {}
                call.resolve(obj)
            }
        }

        fun attemptGattSend(attempt: Int) {
            var negotiatedMtu = 23
            var chunks: List<ByteArray> = emptyList()
            var chunkIndex = 0
            var targetChar: BluetoothGattCharacteristic? = null
            var writesCompleted = false
            var ackWaitRunnable: Runnable? = null

            fun writeNextChunk(gatt: BluetoothGatt): Boolean {
                val ch = targetChar ?: return false
                if (chunkIndex >= chunks.size) return true
                val bytes = chunks[chunkIndex]
                return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    gatt.writeCharacteristic(ch, bytes, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == android.bluetooth.BluetoothStatusCodes.SUCCESS
                } else {
                    @Suppress("DEPRECATION")
                    ch.value = bytes
                    @Suppress("DEPRECATION")
                    gatt.writeCharacteristic(ch)
                }
            }

            fun startChunkWrites(gatt: BluetoothGatt) {
                val maxChunkPayload = (negotiatedMtu - 3).coerceAtLeast(20)
                chunks = chunkPayloadForBle(payload, maxChunkPayload)
                chunkIndex = 0
                if (!writeNextChunk(gatt)) {
                    finishOnce(JSObject().put("sent", false).put("status", "failed").put("error", "gatt_write_failed"), gatt)
                }
            }

            try {
                val gattRef = dev.connectGatt(context, false, object : BluetoothGattCallback() {
                    override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
                        if (newState == BluetoothProfile.STATE_CONNECTED) {
                            if (!gatt.requestMtu(256)) {
                                gatt.discoverServices()
                            }
                        } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                            ackWaitRunnable?.let { mainHandler.removeCallbacks(it) }
                            gatt.close()
                            if (status == 133 && attempt == 0 && !resolved.get()) {
                                mainHandler.postDelayed({ attemptGattSend(1) }, 350L)
                            } else if (writesCompleted) {
                                finishOnce(
                                    JSObject()
                                        .put("sent", true)
                                        .put("status", "received")
                                        .put("ack", false)
                                        .put("receivedByPeerApp", false)
                                        .put("chunks", chunks.size)
                                        .put("mtu", negotiatedMtu),
                                    gatt
                                )
                            } else {
                                finishOnce(JSObject().put("sent", false).put("status", "failed").put("error", "gatt_disconnected"), gatt)
                            }
                        }
                    }

                    override fun onMtuChanged(gatt: BluetoothGatt, mtu: Int, status: Int) {
                        if (status == BluetoothGatt.GATT_SUCCESS && mtu > 23) {
                            negotiatedMtu = mtu
                        }
                        gatt.discoverServices()
                    }

                    override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
                        if (status != BluetoothGatt.GATT_SUCCESS) {
                            finishOnce(JSObject().put("sent", false).put("status", "failed").put("error", "service_discovery_failed"), gatt)
                            return
                        }
                        val characteristic = gatt.getService(serviceUuid)?.getCharacteristic(charUuid)
                        if (characteristic == null) {
                            finishOnce(JSObject().put("sent", false).put("status", "failed").put("error", "gatt_service_missing"), gatt)
                            return
                        }
                        targetChar = characteristic
                        gatt.setCharacteristicNotification(characteristic, true)
                        val cccd = characteristic.getDescriptor(cccdUuid)
                        if (cccd != null) {
                            val ok = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                gatt.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == android.bluetooth.BluetoothStatusCodes.SUCCESS
                            } else {
                                @Suppress("DEPRECATION")
                                cccd.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                                @Suppress("DEPRECATION")
                                gatt.writeDescriptor(cccd)
                            }
                            if (!ok) {
                                startChunkWrites(gatt)
                            }
                        } else {
                            startChunkWrites(gatt)
                        }
                    }

                    override fun onDescriptorWrite(
                        gatt: BluetoothGatt,
                        descriptor: BluetoothGattDescriptor,
                        status: Int
                    ) {
                        startChunkWrites(gatt)
                    }

                    override fun onCharacteristicWrite(
                        gatt: BluetoothGatt,
                        characteristic: BluetoothGattCharacteristic,
                        status: Int
                    ) {
                        if (status != BluetoothGatt.GATT_SUCCESS) {
                            finishOnce(
                                JSObject().put("sent", false).put("status", "failed").put("ack", false).put("error", "gatt_write_status_$status"),
                                gatt
                            )
                            return
                        }
                        chunkIndex += 1
                        if (chunkIndex < chunks.size) {
                            if (!writeNextChunk(gatt)) {
                                finishOnce(JSObject().put("sent", false).put("status", "failed").put("error", "gatt_chunk_write_failed"), gatt)
                            }
                            return
                        }
                        writesCompleted = true
                        // Wait briefly for peer app-level ACK notification; if none arrives, report "received" (GATT write only)
                        val waitRun = Runnable {
                            finishOnce(
                                JSObject()
                                    .put("sent", true)
                                    .put("status", "received")
                                    .put("ack", false)
                                    .put("receivedByPeerApp", false)
                                    .put("chunks", chunks.size)
                                    .put("mtu", negotiatedMtu),
                                gatt
                            )
                        }
                        ackWaitRunnable = waitRun
                        mainHandler.postDelayed(waitRun, 2_500L)
                    }

                    @Suppress("DEPRECATION")
                    override fun onCharacteristicChanged(
                        gatt: BluetoothGatt,
                        characteristic: BluetoothGattCharacteristic
                    ) {
                        val value = characteristic.value ?: return
                        handleCharacteristicAck(gatt, value)
                    }

                    override fun onCharacteristicChanged(
                        gatt: BluetoothGatt,
                        characteristic: BluetoothGattCharacteristic,
                        value: ByteArray
                    ) {
                        handleCharacteristicAck(gatt, value)
                    }

                    private fun handleCharacteristicAck(gatt: BluetoothGatt, value: ByteArray) {
                        val msg = String(value, Charsets.UTF_8)
                        if (msg.startsWith("ACK|")) {
                            ackWaitRunnable?.let { mainHandler.removeCallbacks(it) }
                            finishOnce(
                                JSObject()
                                    .put("sent", true)
                                    .put("status", "acknowledged")
                                    .put("ack", true)
                                    .put("receivedByPeerApp", true)
                                    .put("chunks", chunks.size)
                                    .put("mtu", negotiatedMtu),
                                gatt
                            )
                        }
                    }
                }, BluetoothDevice.TRANSPORT_LE)
                if (attempt == 0) {
                    mainHandler.postDelayed({
                        finishOnce(JSObject().put("sent", false).put("status", "failed").put("error", "gatt_timeout"), gattRef)
                    }, 12_000L)
                }
            } catch (e: SecurityException) {
                finishOnce(JSObject().put("sent", false).put("status", "permission_denied").put("error", e.message))
            } catch (e: Exception) {
                finishOnce(JSObject().put("sent", false).put("status", "failed").put("error", e.message))
            }
        }

        attemptGattSend(0)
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

    @PluginMethod
    fun fetchNearbyPlacesNative(call: PluginCall) {
        val lat = call.getDouble("latitude")
        val lng = call.getDouble("longitude")
        val radiusMeters = (call.getInt("radiusMeters") ?: 10000).coerceIn(1000, 25000)
        if (lat == null || lng == null || lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) {
            call.reject("Valid latitude and longitude are required.")
            return
        }

        Thread {
            val ua = "SurakshakWomenSafety/1.0 (Android; emergency-nearby)"
            val fullQuery = "[out:json][timeout:22];(" +
                "node[\"amenity\"~\"^(police|hospital|clinic|doctors|fire_station|pharmacy|social_facility|fuel|bus_station|restaurant|cafe|fast_food)$\"](around:$radiusMeters,$lat,$lng);" +
                "way[\"amenity\"~\"^(police|hospital|clinic|fire_station|pharmacy|social_facility|fuel|bus_station|restaurant)$\"](around:$radiusMeters,$lat,$lng);" +
                "node[\"shop\"~\"^(supermarket|convenience|grocery|greengrocer|dairy|bakery|confectionery|pastry|chemist|department_store|mall|general)$\"](around:$radiusMeters,$lat,$lng);" +
                "way[\"shop\"~\"^(supermarket|convenience|bakery|department_store|mall)$\"](around:$radiusMeters,$lat,$lng);" +
                "node[\"highway\"=\"bus_stop\"](around:$radiusMeters,$lat,$lng);" +
                "node[\"public_transport\"~\"^(platform|station)$\"](around:$radiusMeters,$lat,$lng);" +
                "node[\"railway\"~\"^(station|subway_entrance)$\"](around:$radiusMeters,$lat,$lng);" +
                "node[\"emergency\"=\"ambulance_station\"](around:$radiusMeters,$lat,$lng);" +
                ");out center 300;"

            val overpassMirrors = listOf(
                "https://lz4.overpass-api.de/api/interpreter",
                "https://z.overpass-api.de/api/interpreter",
                "https://overpass-api.de/api/interpreter",
                "https://overpass.private.coffee/api/interpreter"
            )
            var lastStatus = 0
            fun queryOverpass(endpoint: String, q: String): org.json.JSONArray? {
                val conn = (java.net.URL(endpoint).openConnection() as java.net.HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 10000
                    readTimeout = 45000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/x-www-form-urlencoded;charset=UTF-8")
                    setRequestProperty("User-Agent", ua)
                    setRequestProperty("Accept", "application/json")
                }
                try {
                    val body = "data=${java.net.URLEncoder.encode(q, "UTF-8")}"
                    conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                    lastStatus = conn.responseCode
                    if (lastStatus == 200) {
                        val text = conn.inputStream.bufferedReader(Charsets.UTF_8).readText().trim()
                        if (text.startsWith("{")) {
                            val json = org.json.JSONObject(text)
                            val elements = json.optJSONArray("elements")
                            if (!json.has("error") && elements != null && elements.length() > 0) {
                                return elements
                            }
                        }
                    }
                } finally {
                    conn.disconnect()
                }
                return null
            }

            for (endpoint in overpassMirrors) {
                try {
                    val elements = queryOverpass(endpoint, fullQuery)
                    if (elements != null && elements.length() > 0) {
                        val wrapper = org.json.JSONObject().put("elements", elements)
                        call.resolve(
                            JSObject()
                                .put("source", "overpass")
                                .put("rawJson", wrapper.toString())
                        )
                        return@Thread
                    }
                } catch (_: Exception) {
                    // try next Overpass mirror
                }
            }

            // Batched Overpass fallback (smaller emergency + essential queries if full query timed out)
            val batchQueries = listOf(
                "[out:json][timeout:15];(node[\"amenity\"~\"^(police|hospital|clinic|doctors|fire_station|pharmacy|social_facility)$\"](around:$radiusMeters,$lat,$lng);way[\"amenity\"~\"^(police|hospital|clinic|fire_station|pharmacy|social_facility)$\"](around:$radiusMeters,$lat,$lng);node[\"emergency\"=\"ambulance_station\"](around:$radiusMeters,$lat,$lng););out center 150;",
                "[out:json][timeout:15];(node[\"shop\"~\"^(supermarket|convenience|grocery|bakery|chemist|department_store|mall)$\"](around:$radiusMeters,$lat,$lng);node[\"amenity\"~\"^(restaurant|cafe|fast_food|fuel|bus_station)$\"](around:$radiusMeters,$lat,$lng);node[\"highway\"=\"bus_stop\"](around:$radiusMeters,$lat,$lng););out center 150;"
            )
            val mergedElements = org.json.JSONArray()
            for (bq in batchQueries) {
                for (endpoint in overpassMirrors) {
                    try {
                        val batchEls = queryOverpass(endpoint, bq)
                        if (batchEls != null && batchEls.length() > 0) {
                            for (i in 0 until batchEls.length()) {
                                mergedElements.put(batchEls.get(i))
                            }
                            break
                        }
                    } catch (_: Exception) {
                    }
                }
            }
            if (mergedElements.length() > 0) {
                val wrapper = org.json.JSONObject().put("elements", mergedElements)
                call.resolve(
                    JSObject()
                        .put("source", "overpass_batched")
                        .put("rawJson", wrapper.toString())
                )
                return@Thread
            }

            call.resolve(
                JSObject()
                    .put("source", "none")
                    .put("places", JSArray())
                    .put("lastHttpStatus", lastStatus)
            )
        }.start()
    }
}
