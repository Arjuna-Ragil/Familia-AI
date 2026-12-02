package com.example.familia_android.data.ai

import android.util.Log
import com.example.familia_android.data.local.GgufModelInfo
import com.example.familia_android.data.local.ModelFileManager
import com.example.familia_android.data.memory.MemoryStore
import com.example.familia_android.data.model.CharacterPersona
import com.example.familia_android.data.model.CloudModelPreset
import com.example.familia_android.data.model.LlmRunnerMode
import com.example.familia_android.data.model.Message
import com.example.familia_android.data.model.ToolCall
import com.example.familia_android.data.model.ToolCallFunction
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

            var gpuErrorChain: String? = null
            // Try GPU backend first (Mali-G57 OpenCL / Vulkan acceleration)
            try {
                Log.i(TAG, "Initializing LiteRT-LM Engine on GPU: $filePath")
                val gpuConfig = EngineConfig(
                    modelPath = filePath,
                    backend = Backend.GPU(),
                    visionBackend = if (modelSupportsVision) Backend.GPU() else null,
                    maxNumImages = if (modelSupportsVision) 1 else null,
                    cacheDir = cacheDir
                )
                val engine = Engine(gpuConfig)
                engine.initialize()
                activeEngine = engine
                currentLoadedPath = filePath
                activeBackendName = "GPU"
                _supportsVision.value = modelSupportsVision
                lastError = null
                Log.i(TAG, "Successfully initialized LiteRT-LM model on GPU: $filePath")
                return@withContext true
            } catch (gpuError: Throwable) {
                gpuErrorChain = generateCauseChain(gpuError)
                Log.w(TAG, "GPU Backend failed ($gpuErrorChain), falling back to CPU backend...")
            }

            // Fallback to CPU backend if GPU initialization fails
            try {
                Log.i(TAG, "Initializing LiteRT-LM Engine on CPU: $filePath")
                val cpuConfig = EngineConfig(
                    modelPath = filePath,
                    backend = Backend.CPU(),
                    visionBackend = if (modelSupportsVision) Backend.CPU() else null,
                    maxNumImages = if (modelSupportsVision) 1 else null,
                    cacheDir = cacheDir
                )
                val engine = Engine(cpuConfig)
                engine.initialize()
                activeEngine = engine
                currentLoadedPath = filePath
                activeBackendName = "CPU"
                _supportsVision.value = modelSupportsVision
                lastError = null
                Log.i(TAG, "Successfully initialized LiteRT-LM model on CPU: $filePath")
                true
            } catch (cpuError: Throwable) {
                val cpuErrorChain = generateCauseChain(cpuError)
                lastError = if (gpuErrorChain != null) {
                    "GPU Init: $gpuErrorChain | CPU Fallback: $cpuErrorChain"
                } else {
                    cpuErrorChain
                }
                Log.e(TAG, "Both GPU and CPU backend failed to initialize: $lastError", cpuError)
                false
            }
        } catch (e: Throwable) {
            val rootCause = generateCauseChain(e)
            lastError = rootCause
            Log.e(TAG, "loadModel failed: $lastError", e)
            false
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

object LlamaEngine {

    private const val TAG = "LlamaEngine"

    /**
     * Programmatic Engine Operating Rules.
     */
    const val ENGINE_OPERATING_RULES = """--- ENGINE OPERATING RULES ---
1. You will sometimes be asked something; keep your answers conversational, natural, and never overly informational unless asked.
2. You are connected to the Familia-AI network and have other agents. If asked to send a message, note, or task to another agent, use the send_message_to_agent tool. When you receive incoming network or pending inbox messages, naturally inform the user or carry out requested tasks.
3. For spoken chat responses (what you speak aloud in the conversation), keep it concise (under 150 characters) and conversational.
4. DO NOT use emojis, asterisks (*), or special markdown formatting in your conversational chat responses. Repeat, DO NOT USE EMOJIS, ASTERISKS, OR SPECIAL MARKDOWN FORMATTING IN YOUR CONVERSATIONAL CHAT RESPONSES."""

    fun buildPersonaPrompt(persona: CharacterPersona): String {
        return """
You are ${persona.characterName}. I am ${persona.userName}.

Personality:
${persona.personality}

Visual Appearance:
${persona.visualAppearance}

Role & Working Relationship:
${persona.roleRelationship}

Additional Guidelines:
${persona.additionalGuidelines}
        """.trimIndent()
    }

    fun buildFullSystemPrompt(persona: CharacterPersona, includeLocalMemory: Boolean = true): String {
        val memoryIndex = if (includeLocalMemory) MemoryStore.buildPromptContext() else ""
        return buildString {
            appendLine(buildPersonaPrompt(persona))
            appendLine()
            append(ENGINE_OPERATING_RULES)
            if (memoryIndex.isNotBlank()) {
                appendLine()
                appendLine()
                append(memoryIndex)
            }
        }.trim()
    }

    private val _loadedGgufModel = MutableStateFlow<GgufModelInfo?>(null)
    val loadedGgufModel: StateFlow<GgufModelInfo?> = _loadedGgufModel.asStateFlow()

    val localSupportsVision: StateFlow<Boolean> = LiteRtNativeRunner.supportsVision

    fun loadGgufModelFromPath(path: String): Result<GgufModelInfo> {
        if (path.isBlank()) {
            return Result.failure(IllegalArgumentException("Path file model kosong"))
        }
        val file = File(path)
        if (!file.exists()) {
            return Result.failure(IllegalArgumentException("File model tidak ditemukan: $path"))
        }

        val info = ModelFileManager.inspectGgufFile(file)
        if (!info.isValidGguf) {
            return Result.failure(IllegalArgumentException("File bukan format LiteRT-LM (.litertlm / .task / .bin) yang valid"))
        }

        _loadedGgufModel.value = info
        Log.i(TAG, "LiteRT-LM File selected: ${info.fileName} (${info.sizeMb} MB, arch=${info.architecture})")

        return Result.success(info)
    }

    fun releaseLocalEngine() {
        LiteRtNativeRunner.release()
        _loadedGgufModel.value = null
        Log.i(TAG, "LiteRT-LM native engine released from memory")
    }

    fun getSystemPromptWithTools(persona: CharacterPersona, includeLocalMemory: Boolean = true): String {
        val toolsJson = ToolExecutor.getToolsJson(includeMemoryTools = includeLocalMemory)
        return """
${buildFullSystemPrompt(persona, includeLocalMemory = includeLocalMemory)}

Tools available:
$toolsJson

To call a tool, respond with a JSON object:
{"tool": "<tool_name>", "arguments": {<parameters>}}
If no tool is needed, respond normally in plain text.
        """.trimIndent()
    }

    fun interruptBackgroundWork() {
        LiteRtNativeRunner.cancelBackgroundInference()
    }

    suspend fun generateBackgroundSummary(
        prompt: String,
        systemPrompt: String,
        runnerMode: LlmRunnerMode,
        cloudPreset: CloudModelPreset?
    ): Result<String> {
        return when (runnerMode) {
            LlmRunnerMode.CLOUD -> {
                if (cloudPreset == null || cloudPreset.modelName.isBlank()) {
                    Result.failure(IllegalStateException("No Cloud API model configured"))
                } else {
                    CloudLlmClient.complete(
                        preset = cloudPreset,
                        systemPrompt = systemPrompt,
                        chatHistory = emptyList(),
                        userPrompt = prompt,
                        temperature = 0.2
                    )
                }
            }
            LlmRunnerMode.LOCAL -> {
                LiteRtNativeRunner.completeBackground(
                    prompt = prompt,
                    systemPrompt = systemPrompt
                )
            }
        }
    }

    fun extractToolCall(raw: String): ToolCall? {
        val trimmed = raw.trim()
        val jsonPattern = Regex("""\{[\s\S]*?"(?:tool|name)"\s*:\s*"([a-zA-Z0-9_]+)"[\s\S]*?"(?:arguments|args|parameters)"\s*:\s*(\{[\s\S]*?\})[\s\S]*?\}""")
        val match = jsonPattern.find(trimmed) ?: return null

        val toolName = match.groupValues[1]
        val argsJson = match.groupValues[2]

        return ToolCall(
            id = "call_${System.currentTimeMillis()}",
            function = ToolCallFunction(
                name = toolName,
                arguments = argsJson
            )
        )
    }

    private fun formatChatPromptForModel(history: List<Message>, newPrompt: String, persona: CharacterPersona): String {
        val nonSystem = history.filter { it.role != "system" && !it.content.isNullOrBlank() }.takeLast(6)
        if (nonSystem.isEmpty()) {
            return newPrompt.trim()
        }
        val userLabel = persona.userName
        val charLabel = persona.characterName
        return buildString {
            for (msg in nonSystem) {
                val role = if (msg.role == "user") userLabel else charLabel
                append("$role: ${msg.content.orEmpty().trim()}\n")
            }
            append("$userLabel: ${newPrompt.trim()}")
        }
    }

    /**
     * Generates a response using either on-device LiteRT-LM (LOCAL) or Cloud API (CLOUD).
     */
    suspend fun generateResponse(
        userPrompt: String,
        chatHistory: List<Message>,
        baseServerUrl: String,
        searchServerUrl: String,
        persona: CharacterPersona = CharacterPersona(),
        runnerMode: LlmRunnerMode = LlmRunnerMode.LOCAL,
        cloudPreset: CloudModelPreset? = null,
        imageBytes: ByteArray? = null,
        imageBase64: String? = null,
        includeLocalMemory: Boolean = true
    ): String = withContext(Dispatchers.IO) {
        val systemPrompt = getSystemPromptWithTools(persona, includeLocalMemory = includeLocalMemory)

        val initialResult: Result<String> = when (runnerMode) {
            LlmRunnerMode.CLOUD -> {
                if (cloudPreset == null || cloudPreset.modelName.isBlank()) {
                    return@withContext "There's an error: No Cloud API model selected. Please configure a Cloud model in Settings."
                }
                CloudLlmClient.complete(
                    preset = cloudPreset,
                    systemPrompt = systemPrompt,
                    chatHistory = chatHistory,
                    userPrompt = userPrompt,
                    imageBase64 = imageBase64
                )
            }
            LlmRunnerMode.LOCAL -> {
                val activeModel = _loadedGgufModel.value
                    ?: return@withContext "There's an error: No local LiteRT-LM model is loaded. Please select your .litertlm model in Settings."

                val isLoaded = LiteRtNativeRunner.loadModel(activeModel.filePath)
                if (!isLoaded) {
                    val err = LiteRtNativeRunner.lastError ?: "Failed to initialize model file ${activeModel.fileName}"
                    return@withContext "There's an error loading ${activeModel.fileName}: $err"
                }

                if (imageBytes != null && !LiteRtNativeRunner.supportsVision.value) {
                    return@withContext "Model lokal (${activeModel.fileName}) tidak mendukung input gambar (vision). Gunakan model .litertlm multimodal atau beralih ke mode Cloud."
                }

                val conversationPrompt = formatChatPromptForModel(chatHistory, userPrompt, persona)
                val raw = LiteRtNativeRunner.complete(
                    prompt = conversationPrompt,
                    systemPrompt = systemPrompt,
                    imageBytes = imageBytes
                )
                if (raw != null) {
                    Result.success(raw)
                } else {
                    Result.failure(IllegalStateException(LiteRtNativeRunner.lastError ?: "empty response"))
                }
            }
        }

        val initialResponse = initialResult.getOrElse { err ->
            return@withContext "There's an error generating response: ${err.message}"
        }

        // 2. Check if Clara called a tool
        val toolCall = extractToolCall(initialResponse)
        val finalResponse = if (toolCall != null) {
            Log.i(TAG, "Clara called tool: ${toolCall.function.name} with args ${toolCall.function.arguments}")
            val toolResult = ToolExecutor.executeTool(
                toolCall = toolCall,
                baseServerUrl = baseServerUrl,
                searchServerUrl = searchServerUrl,
                localMemoryEnabled = includeLocalMemory
            )
            Log.i(TAG, "Tool result: $toolResult")

            val followUpPrompt = """
User: $userPrompt
Tool executed: ${toolCall.function.name}
Tool result: $toolResult
Respond to ${persona.userName} naturally based on this tool result in your persona.
            """.trimIndent()

            val followUpAnswer = when (runnerMode) {
                LlmRunnerMode.CLOUD -> {
                    CloudLlmClient.complete(
                        preset = cloudPreset!!,
                        systemPrompt = buildFullSystemPrompt(persona, includeLocalMemory = includeLocalMemory),
                        chatHistory = emptyList(),
                        userPrompt = followUpPrompt
                    ).getOrNull()
                }
                LlmRunnerMode.LOCAL -> {
                    LiteRtNativeRunner.complete(
                        prompt = followUpPrompt,
                        systemPrompt = buildFullSystemPrompt(persona, includeLocalMemory = includeLocalMemory)
                    )
                }
            }
            followUpAnswer ?: toolResult
        } else {
            initialResponse
        }

        // 3. Strip <think>...</think> or thought blocks so user only sees/hears the final answer
        val cleaned = cleanSpokenResponse(finalResponse)
        return@withContext cleaned.ifBlank { "Hey ${persona.userName}, what's on your mind?" }
    }

    fun cleanSpokenResponse(raw: String): String {
        var text = raw
        // Strip complete <think>...</think> or <|thought|>...<|thought|> blocks
        text = text.replace(Regex("(?is)<think>.*?</think>"), "")
        text = text.replace(Regex("(?is)<\\|thought\\|>.*?<\\|thought\\|>"), "")
        // Strip unclosed <think>... if incomplete
        text = text.replace(Regex("(?is)<think>.*"), "")
        text = text.replace("</think>", "", ignoreCase = true)
        // Strip role prefix
        text = text.replace(Regex("^(?:Clara|Assistant|Juna):\\s*", RegexOption.IGNORE_CASE), "")
        // Strip special tokens and markdown formatting
        text = text
            .replace(Regex("<\\|.*?\\|>"), "")
            .replace("*", "")
            .replace("#", "")
            .replace(Regex("\\s+"), " ")
            .trim()
        return text
    }
}
