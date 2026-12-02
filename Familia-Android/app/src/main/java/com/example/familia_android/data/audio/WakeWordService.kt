package com.example.familia_android.data.audio

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.ToneGenerator
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.vosk.Recognizer
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

enum class VoiceListeningState {
    IDLE,
    LISTENING_WAKE_WORD,
    RECORDING_SPEECH,
    PROCESSING_STT
}

object WakeWordService {
    private const val TAG = "WakeWordService"
    private const val SAMPLE_RATE = 16000

    private val _listeningState = MutableStateFlow(VoiceListeningState.IDLE)
    val listeningState: StateFlow<VoiceListeningState> = _listeningState.asStateFlow()

    private var activeJob: Job? = null
    private var recognizer: Recognizer? = null
    private var audioRecord: AudioRecord? = null

    private var toneGenerator: ToneGenerator? = null

    private fun playWakeBeep() {
        try {
            if (toneGenerator == null) {
                toneGenerator = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 65)
            }
            toneGenerator?.startTone(ToneGenerator.TONE_PROP_BEEP, 150)
        } catch (e: Exception) {
            Log.w(TAG, "Failed to play wake beep: ${e.message}")
        }
    }

    fun startListening(
        context: Context,
        scope: CoroutineScope,
        effectiveWakeWord: String,
        sensitivity: Float = 0.85f,
        onSpeechRecognized: (ByteArray) -> Unit
    ) {
        stopListening()

        activeJob = scope.launch(Dispatchers.IO) {
            try {
                _listeningState.value = VoiceListeningState.IDLE

                // 1. Ensure Vosk Model is ready
                val modelResult = VoskManager.initModel(context)
                if (modelResult.isFailure) {
                    Log.e(TAG, "Cannot start WakeWordService: model failed to load")
                    return@launch
                }

                // 2. Prepare dynamic grammar recognizer
                val grammarWords = listOf(effectiveWakeWord.lowercase().trim())
                recognizer = VoskManager.createRecognizer(SAMPLE_RATE.toFloat(), grammarWords)
                if (recognizer == null) {
                    Log.e(TAG, "Failed to create Vosk Recognizer")
                    return@launch
                }

                // 3. Initialize AudioRecord
                val minBufSize = AudioRecord.getMinBufferSize(
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
                ).coerceAtLeast(4096)

                @SuppressLint("MissingPermission")
                val record = AudioRecord(
                    MediaRecorder.AudioSource.VOICE_RECOGNITION,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    minBufSize * 2
                )

                if (record.state != AudioRecord.STATE_INITIALIZED) {
                    Log.e(TAG, "AudioRecord failed to initialize")
                    return@launch
                }

                audioRecord = record
                record.startRecording()
                Log.i(TAG, "WakeWordService started listening for: '$effectiveWakeWord'")
                _listeningState.value = VoiceListeningState.LISTENING_WAKE_WORD

                val shortBuffer = ShortArray(1024)
                val byteBuffer = ByteArray(2048)

                var state = VoiceListeningState.LISTENING_WAKE_WORD
                val speechPcmStream = ByteArrayOutputStream()

                var hasStartedSpeaking = false
                var consecutiveSilenceMs = 0L
                var speechDurationMs = 0L
                val chunkDurationMs = (1024L * 1000L) / SAMPLE_RATE

                // Dynamic silence threshold based on sensitivity
                // Higher sensitivity means it triggers speech easier and allows quieter voice
                val silenceRmsThreshold = (0.015f * (1.2f - (sensitivity * 0.4f))).coerceAtLeast(0.005f)

                while (isActive) {
                    val readShorts = record.read(shortBuffer, 0, shortBuffer.size)
                    if (readShorts <= 0) continue

                    // Convert short buffer to byte buffer (little endian)
                    ByteBuffer.wrap(byteBuffer).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(shortBuffer, 0, readShorts)
                    val readBytes = readShorts * 2

                    when (_listeningState.value) {
                        VoiceListeningState.LISTENING_WAKE_WORD -> {
                            // If Clara is currently speaking out loud, ignore mic audio to prevent self-triggering
                            if (NativeAudioPlayer.isSpeaking.value) {
                                recognizer?.reset()
                                continue
                            }

                            val accepted = recognizer!!.acceptWaveForm(shortBuffer, readShorts)
                            val resultJsonStr = if (accepted) {
                                recognizer!!.result
                            } else {
                                recognizer!!.partialResult
                            }

                            val matchedText = parseTextFromJson(resultJsonStr)
                            if (matchedText.contains(effectiveWakeWord, ignoreCase = true)) {
                                Log.i(TAG, "✓ Wake Word Triggered: '$matchedText'")
                                playWakeBeep()

                                recognizer!!.reset()
                                speechPcmStream.reset()
                                hasStartedSpeaking = false
                                consecutiveSilenceMs = 0L
                                speechDurationMs = 0L

                                _listeningState.value = VoiceListeningState.RECORDING_SPEECH
                            }
                        }

                        VoiceListeningState.RECORDING_SPEECH -> {
                            speechPcmStream.write(byteBuffer, 0, readBytes)
                            speechDurationMs += chunkDurationMs

                            val rms = WavUtils.calculateRms(shortBuffer, readShorts)

                            if (rms >= silenceRmsThreshold) {
                                hasStartedSpeaking = true
                                consecutiveSilenceMs = 0L
                            } else {
                                if (hasStartedSpeaking) {
                                    consecutiveSilenceMs += chunkDurationMs
                                }
                            }

                            // Stop conditions:
                            // 1. User spoke and then paused for >= 1400ms
                            // 2. Timeout: 8 seconds max speech
                            // 3. User never spoke for 4 seconds after wake word
                            val isSilenceAfterSpeech = hasStartedSpeaking && consecutiveSilenceMs >= 1400L
                            val isMaxDurationReached = speechDurationMs >= 8000L
                            val isIdleTimeout = !hasStartedSpeaking && speechDurationMs >= 4000L

                            if (isSilenceAfterSpeech || isMaxDurationReached || isIdleTimeout) {
                                val recordedBytes = speechPcmStream.toByteArray()
                                speechPcmStream.reset()
                                recognizer?.reset()

                                if (hasStartedSpeaking && recordedBytes.size > (SAMPLE_RATE * 0.5 * 2)) {
                                    // Lock state into PROCESSING_STT so no wake words can be detected while processing
                                    _listeningState.value = VoiceListeningState.PROCESSING_STT

                                    val wavBytes = WavUtils.pcmToWav(recordedBytes, sampleRate = SAMPLE_RATE)
                                    withContext(Dispatchers.Main) {
                                        onSpeechRecognized(wavBytes)
                                    }
                                } else {
                                    // Idle timeout or short noise: reset and listen again
                                    _listeningState.value = VoiceListeningState.LISTENING_WAKE_WORD
                                }
                            }
                        }

                        VoiceListeningState.PROCESSING_STT -> {
                            // In this state (or during LLM/TTS), mic audio is drained to avoid buffer build-up,
                            // but NOT fed into recognizer. Wake word CANNOT trigger here.
                        }

                        else -> Unit
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error in WakeWordService audio loop: ${e.message}", e)
            } finally {
                cleanUp()
            }
        }
    }

    fun resumeListening() {
        recognizer?.reset()
        _listeningState.value = VoiceListeningState.LISTENING_WAKE_WORD
        Log.d(TAG, "WakeWordService resumed listening for wake word")
    }

    fun stopListening() {
        activeJob?.cancel()
        activeJob = null
        cleanUp()
    }

    private fun cleanUp() {
        try {
            audioRecord?.let {
                if (it.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
                    it.stop()
                }
                it.release()
            }
        } catch (_: Exception) {}
        audioRecord = null

        recognizer?.close()
        recognizer = null

        _listeningState.value = VoiceListeningState.IDLE
    }

    private fun parseTextFromJson(jsonStr: String?): String {
        if (jsonStr.isNullOrBlank()) return ""
        return try {
            val json = JSONObject(jsonStr)
            json.optString("text", json.optString("partial", ""))
        } catch (_: Exception) {
            ""
        }
    }
}

