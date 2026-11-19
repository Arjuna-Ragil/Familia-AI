package com.example.charlottemobile.data.audio

import android.media.MediaPlayer
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.min
import kotlin.math.sqrt

object NativeAudioPlayer {

    private const val TAG = "NativeAudioPlayer"

    private val _mouthOpen = MutableStateFlow(0f)
    val mouthOpen: StateFlow<Float> = _mouthOpen.asStateFlow()

    private val _isSpeaking = MutableStateFlow(false)
    val isSpeaking: StateFlow<Boolean> = _isSpeaking.asStateFlow()

    private var mediaPlayer: MediaPlayer? = null
    private var lipSyncJob: Job? = null

    fun playWavWithLipSync(
        scope: CoroutineScope,
        wavFile: File,
        volume: Float = 1.0f,
        onStarted: () -> Unit = {},
        onCompleted: () -> Unit = {}
    ) {
        stopPlayback()

        scope.launch(Dispatchers.IO) {
            val envelope = extractWavAmplitudeEnvelope(wavFile, windowMs = 33)

            withContext(Dispatchers.Main) {
                try {
                    val mp = MediaPlayer().apply {
                        setDataSource(wavFile.absolutePath)
                        setOnPreparedListener { player ->
                            _isSpeaking.value = true
                            player.setVolume(volume, volume)
                            onStarted()
                            player.start()
                            startEnvelopeTracking(scope, player, envelope)
                        }
                        setOnCompletionListener {
                            finishPlayback(onCompleted)
                        }
                        setOnErrorListener { _, what, extra ->
                            Log.e(TAG, "MediaPlayer error: what=$what extra=$extra")
                            finishPlayback(onCompleted)
                            true
                        }
                        prepareAsync()
                    }
                    mediaPlayer = mp
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to play WAV file: ${e.message}", e)
                    onStarted()
                    finishPlayback(onCompleted)
                }
            }
        }
    }

    private fun startEnvelopeTracking(
        scope: CoroutineScope,
        player: MediaPlayer,
        envelope: FloatArray
    ) {
        lipSyncJob?.cancel()
        lipSyncJob = scope.launch(Dispatchers.Main) {
            while (isActive && _isSpeaking.value) {
                val posMs = runCatching {
                    if (player.isPlaying) player.currentPosition else -1
                }.getOrDefault(-1)

                if (posMs >= 0 && envelope.isNotEmpty()) {
                    val frameIdx = (posMs / 33).coerceIn(0, envelope.lastIndex)
                    _mouthOpen.value = envelope[frameIdx]
                } else {
                    _mouthOpen.value = 0f
                }
                delay(33)
            }
            _mouthOpen.value = 0f
        }
    }

    private fun finishPlayback(onCompleted: () -> Unit) {
        lipSyncJob?.cancel()
        lipSyncJob = null
        _mouthOpen.value = 0f
        _isSpeaking.value = false
        runCatching {
            mediaPlayer?.release()
        }
        mediaPlayer = null
        onCompleted()
    }

    fun stopPlayback() {
        lipSyncJob?.cancel()
        lipSyncJob = null
        _mouthOpen.value = 0f
        _isSpeaking.value = false
        runCatching {
            mediaPlayer?.stop()
        }
        runCatching {
            mediaPlayer?.release()
        }
        mediaPlayer = null
    }

    /**
     * Parses 16-bit PCM WAV data and computes a normalized [0.0..1.0] RMS amplitude envelope
     * at [windowMs] intervals for crash-free, hardware-independent 3D mouth lip-sync.
     */
    private fun extractWavAmplitudeEnvelope(wavFile: File, windowMs: Int = 33): FloatArray {
        return try {
            val bytes = wavFile.readBytes()
            if (bytes.size <= 44) return FloatArray(0)

            val headerBuf = ByteBuffer.wrap(bytes, 0, 44).order(ByteOrder.LITTLE_ENDIAN)
            val sampleRate = headerBuf.getInt(24).coerceIn(8000, 96000)
            val channels = headerBuf.getShort(22).toInt().coerceIn(1, 2)
            val bitsPerSample = headerBuf.getShort(34).toInt()

            if (bitsPerSample != 16) {
                // Fallback synthetic oscillation if non-16-bit WAV
                return FloatArray(120) { i -> if (i % 4 < 2) 0.55f else 0.15f }
            }

            // Find "data" chunk offset
            var dataOffset = 44
            for (i in 12..(bytes.size - 8).coerceAtMost(256)) {
                if (bytes[i] == 'd'.code.toByte() &&
                    bytes[i + 1] == 'a'.code.toByte() &&
                    bytes[i + 2] == 't'.code.toByte() &&
                    bytes[i + 3] == 'a'.code.toByte()
                ) {
                    dataOffset = i + 8
                    break
                }
            }

            val samplesPerWindow = ((sampleRate * windowMs) / 1000) * channels
            val bytesPerWindow = (samplesPerWindow * 2).coerceAtLeast(2)
            val pcmLength = (bytes.size - dataOffset).coerceAtLeast(0)
            val numWindows = (pcmLength / bytesPerWindow).coerceAtLeast(1)

            val envelope = FloatArray(numWindows)
            val pcmBuf = ByteBuffer.wrap(bytes, dataOffset, pcmLength).order(ByteOrder.LITTLE_ENDIAN)

            for (w in 0 until numWindows) {
                val startByte = w * bytesPerWindow
                val endByte = min(startByte + bytesPerWindow, pcmLength - 2)
                var sumSquares = 0.0
                var count = 0
                var pos = startByte
                while (pos <= endByte) {
                    val sample = pcmBuf.getShort(dataOffset + pos).toDouble() / 32768.0
                    sumSquares += sample * sample
                    count++
                    pos += 2
                }
                val rms = if (count > 0) sqrt(sumSquares / count).toFloat() else 0f
                // Scale RMS sensitivity for anime mouth open morph target ('aa')
                envelope[w] = (rms * 4.2f).coerceIn(0f, 1f)
            }
            envelope
        } catch (e: Exception) {
            Log.w(TAG, "Envelope extraction fallback: ${e.message}")
            FloatArray(90) { i -> if (i % 3 == 0) 0.5f else 0.15f }
        }
    }
}

