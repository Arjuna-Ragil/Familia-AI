package com.example.familia_android.data.ai

import android.util.Log
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Content
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.ModelInfo
import com.google.ai.edge.litertlm.SamplerConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File

object LiteRtNativeRunner {
    private const val TAG = "LiteRtNativeRunner"
    private var activeEngine: Engine? = null
    private var currentLoadedPath: String? = null
    var activeBackendName: String = "GPU"
        private set

    private val _supportsVision = MutableStateFlow(false)
    val supportsVision: StateFlow<Boolean> = _supportsVision.asStateFlow()

    private val inferenceMutex = Mutex()

    @Volatile
    private var activeBackgroundConversation: Conversation? = null

    var lastError: String? = null
        private set

    fun cancelBackgroundInference() {
        runCatching { activeBackgroundConversation?.cancelProcess() }
    }

    suspend fun loadModel(filePath: String): Boolean = withContext(Dispatchers.Default) {
        if (filePath == currentLoadedPath && activeEngine != null) {
            return@withContext true
        }
        val file = File(filePath)
        if (!file.exists()) {
            lastError = "File not found at $filePath"
            return@withContext false
        }

        try {
            release()
            val cacheDir = file.parentFile?.absolutePath
            val modelSupportsVision = runCatching {
                ModelInfo.from(filePath).use { it.inputModalities().vision }
            }.getOrDefault(false)
            Log.i(TAG, "Inspecting LiteRT-LM model capabilities: vision=$modelSupportsVision")

            val (gpuOk, gpuErrorChain) = tryInitializeBackend(
                filePath = filePath,
                backend = Backend.GPU(),
                visionBackend = if (modelSupportsVision) Backend.GPU() else null,
                modelSupportsVision = modelSupportsVision,
                cacheDir = cacheDir,
                backendLabel = "GPU"
            )
            if (gpuOk) return@withContext true

            val (cpuOk, cpuErrorChain) = tryInitializeBackend(
                filePath = filePath,
                backend = Backend.CPU(),
                visionBackend = if (modelSupportsVision) Backend.CPU() else null,
                modelSupportsVision = modelSupportsVision,
                cacheDir = cacheDir,
                backendLabel = "CPU"
            )
            if (cpuOk) return@withContext true

            lastError = buildString {
                if (!gpuErrorChain.isNullOrBlank()) append("GPU Init: $gpuErrorChain")
                if (!cpuErrorChain.isNullOrBlank()) {
                    if (isNotEmpty()) append(" | ")
                    append("CPU Fallback: $cpuErrorChain")
                }
            }.ifBlank { "Failed to initialize LiteRT-LM model" }
            Log.e(TAG, "Both GPU and CPU backend failed to initialize: $lastError")
            false
        } catch (e: Throwable) {
            val rootCause = generateCauseChain(e)
            lastError = rootCause
            Log.e(TAG, "loadModel failed: $lastError", e)
            false
        }
    }

    private fun tryInitializeBackend(
        filePath: String,
        backend: Backend,
        visionBackend: Backend?,
        modelSupportsVision: Boolean,
        cacheDir: String?,
        backendLabel: String
    ): Pair<Boolean, String?> {
        return try {
            Log.i(TAG, "Initializing LiteRT-LM Engine on $backendLabel: $filePath")
            val config = EngineConfig(
                modelPath = filePath,
                backend = backend,
                visionBackend = visionBackend,
                maxNumImages = if (modelSupportsVision) 1 else null,
                cacheDir = cacheDir
            )
            val engine = Engine(config)
            engine.initialize()
            activeEngine = engine
            currentLoadedPath = filePath
            activeBackendName = backendLabel
            _supportsVision.value = modelSupportsVision
            lastError = null
            Log.i(TAG, "Successfully initialized LiteRT-LM model on $backendLabel: $filePath")
            true to null
        } catch (err: Throwable) {
            val chain = generateCauseChain(err)
            Log.w(TAG, "$backendLabel Backend failed ($chain)")
            false to chain
        }
    }

    suspend fun complete(
        prompt: String,
        systemPrompt: String,
        imageBytes: ByteArray? = null
    ): String? = withContext(Dispatchers.Default) {
        val engine = activeEngine
        if (engine == null) {
            lastError = "LiteRT-LM Engine not initialized in memory"
            return@withContext null
        }
        if (imageBytes != null && !_supportsVision.value) {
            lastError = "Model lokal aktif tidak mendukung input gambar (vision)"
            return@withContext null
        }

        inferenceMutex.withLock {
            try {
                val text = runConversation(
                    engine = engine,
                    prompt = prompt,
                    systemPrompt = systemPrompt,
                    imageBytes = imageBytes,
                    temperature = 0.7,
                    isBackground = false
                )
                if (text.isBlank()) {
                    lastError = "Model returned empty response"
                    return@withLock null
                }
                lastError = null
                text
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                val rootCause = generateCauseChain(e)
                lastError = rootCause
                Log.e(TAG, "complete failed: $lastError", e)
                null
            }
        }
    }

    suspend fun completeBackground(
        prompt: String,
        systemPrompt: String
    ): Result<String> = withContext(Dispatchers.Default) {
        val engine = activeEngine
            ?: return@withContext Result.failure(IllegalStateException("Local LiteRT-LM model is not loaded in memory"))

        inferenceMutex.withLock {
            try {
                val text = runConversation(
                    engine = engine,
                    prompt = prompt,
                    systemPrompt = systemPrompt,
                    imageBytes = null,
                    temperature = 0.2,
                    isBackground = true
                )
                if (text.isBlank()) {
                    Result.failure(IllegalStateException("Local model returned empty summary"))
                } else {
                    Result.success(text)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                val rootCause = generateCauseChain(e)
                Result.failure(IllegalStateException(rootCause, e))
            }
        }
    }

    private suspend fun runConversation(
        engine: Engine,
        prompt: String,
        systemPrompt: String,
        imageBytes: ByteArray?,
        temperature: Double,
        isBackground: Boolean
    ): String {
        val startTime = System.currentTimeMillis()
        val conversationConfig = ConversationConfig(
            systemInstruction = Contents.of(systemPrompt),
            samplerConfig = SamplerConfig(
                topK = 40,
                topP = 0.9,
                temperature = temperature
            )
        )

        return engine.createConversation(conversationConfig).use { conversation ->
            if (isBackground) {
                activeBackgroundConversation = conversation
            }
            try {
                val sb = StringBuilder()
                if (imageBytes != null) {
                    val contents = Contents.of(
                        Content.ImageBytes(imageBytes),
                        Content.Text(prompt)
                    )
                    conversation.sendMessageAsync(contents).collect { chunk ->
                        sb.append(chunk.toString())
                    }
                } else {
                    conversation.sendMessageAsync(prompt).collect { chunk ->
                        sb.append(chunk.toString())
                    }
                }
                val elapsedMs = System.currentTimeMillis() - startTime
                Log.i(TAG, "LiteRT-LM ($activeBackendName, bg=$isBackground) completed in ${elapsedMs}ms")
                sb.toString().trim()
            } finally {
                if (isBackground && activeBackgroundConversation === conversation) {
                    activeBackgroundConversation = null
                }
            }
        }
    }

    private fun generateCauseChain(t: Throwable): String {
        var current: Throwable? = t
        val chain = mutableListOf<String>()
        while (current != null && chain.size < 3) {
            val msg = current.message ?: current.javaClass.simpleName
            if (msg.isNotBlank() && !chain.contains(msg)) {
                chain.add(msg)
            }
            current = current.cause
        }
        return chain.joinToString(" -> ")
    }

    fun release() {
        activeEngine?.let { engine ->
            try {
                engine.close()
            } catch (e: Exception) {
                Log.w(TAG, "Error closing LiteRT-LM engine: ${e.message}")
            }
        }
        activeEngine = null
        currentLoadedPath = null
        _supportsVision.value = false
    }
}
