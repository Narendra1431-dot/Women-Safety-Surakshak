package com.surakshak.womensafety

import android.Manifest
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioManager
import android.net.Uri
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
            strings = [Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT]
        ),
        Permission(
            alias = "microphone",
            strings = [Manifest.permission.RECORD_AUDIO]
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
    private var speechRecognizer: SpeechRecognizer? = null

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
    }

    override fun handleOnDestroy() {
        stopLocationWatchInternal()
        motionDetector?.stop()
        releaseAudioInternal()
        super.handleOnDestroy()
    }

    @PluginMethod
    fun moveTaskToBack(call: PluginCall) {
        activity?.moveTaskToBack(true)
        call.resolve(JSObject().put("moved", true))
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

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
        if (ttsReady) {
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    notifyListeners("onTtsState", JSObject().put("state", "speaking"))
                }

                override fun onDone(utteranceId: String?) {
                    notifyListeners("onTtsState", JSObject().put("state", "done"))
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    notifyListeners("onTtsState", JSObject().put("state", "error"))
                }
            })
            val pendingText = pendingSpeechText
            if (!pendingText.isNullOrBlank()) {
                val lang = pendingSpeechLang
                pendingSpeechText = null
                val locale = if (lang.startsWith("te")) Locale("te", "IN") else Locale("en", "IN")
                tts?.language = locale
                tts?.speak(pendingText, TextToSpeech.QUEUE_FLUSH, null, "surakshak_utt_${System.currentTimeMillis()}")
            }
        }
    }

    @PluginMethod
    fun speakText(call: PluginCall) {
        val text = call.getString("text") ?: ""
        val lang = call.getString("lang") ?: "en"
        if (text.isBlank()) {
            call.reject("Text is required.")
            return
        }
        mainHandler.post {
            if (tts == null) {
                pendingSpeechText = text
                pendingSpeechLang = lang
                tts = TextToSpeech(context, this)
                call.resolve(JSObject().put("queued", true))
                return@post
            }
            if (!ttsReady) {
                pendingSpeechText = text
                pendingSpeechLang = lang
                call.resolve(JSObject().put("queued", true))
                return@post
            }
            val locale = if (lang.startsWith("te")) Locale("te", "IN") else Locale("en", "IN")
            tts?.language = locale
            val result = tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "surakshak_utt_${System.currentTimeMillis()}")
            call.resolve(JSObject().put("queued", result == TextToSpeech.SUCCESS))
        }
    }

    @PluginMethod
    fun stopSpeaking(call: PluginCall) {
        mainHandler.post {
            tts?.stop()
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
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (lang.startsWith("te")) "te-IN" else "en-IN")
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

    private fun releaseAudioInternal() {
        mainHandler.post {
            tts?.stop()
            tts?.shutdown()
            tts = null
            ttsReady = false
            pendingSpeechText = null
            speechRecognizer?.cancel()
            speechRecognizer?.destroy()
            speechRecognizer = null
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
