package com.surakshak.womensafety

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.sqrt

data class MotionSnapshot(
    val state: String, // "walking" | "running" | "stationary" | "unknown"
    val confidence: Double,
    val cadenceHz: Double,
    val rmsAccel: Double,
    val sensorAvailable: Boolean,
    val isVehicleLikely: Boolean,
    val timestamp: Long
)

class SurakshakMotionDetector(
    context: Context,
    private val onUpdate: (MotionSnapshot) -> Unit
) : SensorEventListener {

    private val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    private val accelerometer: Sensor? = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    private val stepDetector: Sensor? = sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR)

    private var isRunning = false
    private var gravity = floatArrayOf(0f, 0f, 9.81f)
    private val accelSamples = ArrayDeque<Pair<Long, Double>>()
    private val stepTimestamps = ArrayDeque<Long>()
    private var lastEmitMs = 0L
    private var lastPeakMs = 0L
    private var prevMag = 0.0
    private var rising = false
    private var latestGpsSpeedMps: Double? = null

    fun isSensorAvailable(): Boolean = accelerometer != null

    fun updateGpsSpeed(speedMps: Double?) {
        latestGpsSpeedMps = speedMps
    }

    fun start(): Boolean {
        if (isRunning) return true
        if (sensorManager == null || accelerometer == null) {
            onUpdate(
                MotionSnapshot(
                    state = "unknown",
                    confidence = 0.0,
                    cadenceHz = 0.0,
                    rmsAccel = 0.0,
                    sensorAvailable = false,
                    isVehicleLikely = false,
                    timestamp = System.currentTimeMillis()
                )
            )
            return false
        }
        accelSamples.clear()
        stepTimestamps.clear()
        lastEmitMs = 0L
        lastPeakMs = 0L
        sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_UI)
        if (stepDetector != null) {
            sensorManager.registerListener(this, stepDetector, SensorManager.SENSOR_DELAY_UI)
        }
        isRunning = true
        return true
    }

    fun stop() {
        if (!isRunning) return
        sensorManager?.unregisterListener(this)
        isRunning = false
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
        // No-op
    }

    override fun onSensorChanged(event: SensorEvent) {
        val now = System.currentTimeMillis()
        if (event.sensor.type == Sensor.TYPE_STEP_DETECTOR) {
            stepTimestamps.addLast(now)
            pruneOld(now)
            return
        }
        if (event.sensor.type != Sensor.TYPE_ACCELEROMETER) return

        // Low-pass filter to isolate gravity, then subtract to get linear acceleration
        val alpha = 0.8f
        gravity[0] = alpha * gravity[0] + (1 - alpha) * event.values[0]
        gravity[1] = alpha * gravity[1] + (1 - alpha) * event.values[1]
        gravity[2] = alpha * gravity[2] + (1 - alpha) * event.values[2]

        val lx = event.values[0] - gravity[0]
        val ly = event.values[1] - gravity[1]
        val lz = event.values[2] - gravity[2]
        val mag = sqrt((lx * lx + ly * ly + lz * lz).toDouble())

        accelSamples.addLast(now to mag)

        // Peak detection for cadence estimation when hardware step detector is absent
        if (stepDetector == null) {
            if (mag > prevMag && mag > 1.2) {
                rising = true
            } else if (rising && mag < prevMag) {
                rising = false
                if (now - lastPeakMs >= 260L) {
                    lastPeakMs = now
                    stepTimestamps.addLast(now)
                }
            }
            prevMag = mag
        }

        pruneOld(now)

        if (now - lastEmitMs >= 1000L) {
            lastEmitMs = now
            onUpdate(classify(now))
        }
    }

    private fun pruneOld(now: Long) {
        val windowMs = 2500L
        while (accelSamples.isNotEmpty() && now - accelSamples.first().first > windowMs) {
            accelSamples.removeFirst()
        }
        while (stepTimestamps.isNotEmpty() && now - stepTimestamps.first() > windowMs) {
            stepTimestamps.removeFirst()
        }
    }

    private fun classify(now: Long): MotionSnapshot {
        if (accelSamples.size < 5) {
            return MotionSnapshot("unknown", 0.2, 0.0, 0.0, true, false, now)
        }
        var sumSq = 0.0
        for ((_, v) in accelSamples) {
            sumSq += v * v
        }
        val rms = sqrt(sumSq / accelSamples.size)
        val cadenceHz = stepTimestamps.size / 2.5
        val gpsSpeed = latestGpsSpeedMps

        // Vehicle filter: moving faster than typical walking/jogging (> 4.5 m/s ~ 16.2 km/h) without running cadence
        val isVehicleLikely = gpsSpeed != null && gpsSpeed > 4.5 && cadenceHz < 2.0
        if (isVehicleLikely) {
            return MotionSnapshot("unknown", 0.75, cadenceHz, rms, true, true, now)
        }

        if (rms < 0.45 && cadenceHz < 0.5) {
            val conf = min(0.95, 0.7 + (0.45 - rms) * 0.5)
            return MotionSnapshot("stationary", conf, cadenceHz, rms, true, false, now)
        }

        if (cadenceHz >= 2.5 || rms >= 3.2) {
            val conf = min(0.95, 0.6 + abs(cadenceHz - 2.5) * 0.15)
            return MotionSnapshot("running", conf, cadenceHz, rms, true, false, now)
        }

        if (cadenceHz >= 0.8 && rms >= 0.7) {
            val conf = min(0.95, 0.65 + (cadenceHz * 0.12))
            return MotionSnapshot("walking", conf, cadenceHz, rms, true, false, now)
        }

        // Brief phone shake/handling without sustained step cadence
        return MotionSnapshot("stationary", 0.55, cadenceHz, rms, true, false, now)
    }
}
