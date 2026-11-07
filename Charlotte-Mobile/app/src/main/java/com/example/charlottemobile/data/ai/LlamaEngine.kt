package com.example.charlottemobile.data.ai

import android.util.Log
import com.example.charlottemobile.data.local.GgufModelInfo
import com.example.charlottemobile.data.local.ModelFileManager
import com.example.charlottemobile.data.model.Message
import com.example.charlottemobile.data.model.ToolCall
import com.example.charlottemobile.data.model.ToolCallFunction
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.SamplerConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import java.io.File

object LiteRtNativeRunner {
    private const val TAG = "LiteRtNativeRunner"
    private var activeEngine: Engine? = null
    private var currentLoadedPath: String? = null
    var activeBackendName: String = "GPU"
        private set

    var lastError: String? = null
        private set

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

            var gpuErrorChain: String? = null
            // Try GPU backend first (Mali-G57 OpenCL / Vulkan acceleration)
            try {
                Log.i(TAG, "Initializing LiteRT-LM Engine on GPU: $filePath")
                val gpuConfig = EngineConfig(
                    modelPath = filePath,
                    backend = Backend.GPU(),
                    cacheDir = cacheDir
                )
                val engine = Engine(gpuConfig)
                engine.initialize()
                activeEngine = engine
                currentLoadedPath = filePath
                activeBackendName = "GPU"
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
                    cacheDir = cacheDir
                )
                val engine = Engine(cpuConfig)
                engine.initialize()
                activeEngine = engine
                currentLoadedPath = filePath
                activeBackendName = "CPU"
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

    suspend fun complete(prompt: String, systemPrompt: String): String? = withContext(Dispatchers.Default) {
        val engine = activeEngine
        if (engine == null) {
            lastError = "LiteRT-LM Engine not initialized in memory"
            return@withContext null
        }

        try {
            val startTime = System.currentTimeMillis()
            val conversationConfig = ConversationConfig(
                systemInstruction = Contents.of(systemPrompt),
                samplerConfig = SamplerConfig(
                    topK = 40,
                    topP = 0.9,
                    temperature = 0.7
                )
            )

            val text = engine.createConversation(conversationConfig).use { conversation ->
                val sb = StringBuilder()
                conversation.sendMessageAsync(prompt).collect { chunk ->
                    sb.append(chunk.toString())
                }
                sb.toString().trim()
            }

            if (text.isBlank()) {
                lastError = "Model returned empty response"
                return@withContext null
            }

            lastError = null
            val elapsedMs = System.currentTimeMillis() - startTime
            Log.i(TAG, "LiteRT-LM ($activeBackendName) inference completed in ${elapsedMs}ms")
            text
        } catch (e: Throwable) {
            val rootCause = generateCauseChain(e)
            lastError = rootCause
            Log.e(TAG, "complete failed: $lastError", e)
            null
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
    }
}

object LlamaEngine {

    private const val TAG = "LlamaEngine"

    /**
     * Clara's chill, relaxed pocket assistant persona.
     */
    const val CLARA_SYSTEM_PROMPT = """You are Clara. I am Juna.
Your personality is chill, relaxed, calm, and easygoing. You speak naturally and casually without being overly energetic, stiff, or robotic.
You are my pocket AI companion living on my smartphone.
You are connected to the Familia-AI network and have an older sister agent named Charlotte who lives on my main PC.
Keep your spoken chat responses conversational and concise (under 200 words).
DO NOT use emojis, asterisks, or markdown formatting in your spoken responses.
Dont overthink, just do a short thinking, and response. Dont think for too long. 
Always response in english."""

    private val _loadedGgufModel = MutableStateFlow<GgufModelInfo?>(null)
    val loadedGgufModel: StateFlow<GgufModelInfo?> = _loadedGgufModel.asStateFlow()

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

    fun getSystemPromptWithTools(): String {
        val toolsJson = ToolExecutor.getToolsJson()
        return """
$CLARA_SYSTEM_PROMPT

Tools available:
$toolsJson

To call a tool, respond with a JSON object:
{"tool": "<tool_name>", "arguments": {<parameters>}}
If no tool is needed, respond normally in plain text.
        """.trimIndent()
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

    private fun formatChatPromptForModel(history: List<Message>, newPrompt: String): String {
        val nonSystem = history.filter { it.role != "system" && !it.content.isNullOrBlank() }.takeLast(6)
        if (nonSystem.isEmpty()) {
            return newPrompt.trim()
        }
        return buildString {
            for (msg in nonSystem) {
                val role = if (msg.role == "user") "Juna" else "Clara"
                append("$role: ${msg.content.orEmpty().trim()}\n")
            }
            append("Juna: ${newPrompt.trim()}")
        }
    }

    /**
     * Generates a response from Clara with on-device LiteRT-LM execution and tool calling.
     */
    suspend fun generateResponse(
        userPrompt: String,
        chatHistory: List<Message>,
        baseServerUrl: String,
        searchServerUrl: String,
    ): String = withContext(Dispatchers.IO) {
        val activeModel = _loadedGgufModel.value
            ?: return@withContext "There's an error: No local LiteRT-LM model is loaded. Please select your .litertlm model in Settings."

        val isLoaded = LiteRtNativeRunner.loadModel(activeModel.filePath)
        if (!isLoaded) {
            val err = LiteRtNativeRunner.lastError ?: "Failed to initialize model file ${activeModel.fileName}"
            return@withContext "There's an error loading ${activeModel.fileName}: $err"
        }

        val systemPrompt = getSystemPromptWithTools()
        val conversationPrompt = formatChatPromptForModel(chatHistory, userPrompt)

        // 1. First completion pass
        val initialResponse = LiteRtNativeRunner.complete(
            prompt = conversationPrompt,
            systemPrompt = systemPrompt
        ) ?: return@withContext "There's an error generating response: ${LiteRtNativeRunner.lastError ?: "empty response"}"

        // 2. Check if Clara called a tool
        val toolCall = extractToolCall(initialResponse)
        val finalResponse = if (toolCall != null) {
            Log.i(TAG, "Clara called tool: ${toolCall.function.name} with args ${toolCall.function.arguments}")
            val toolResult = ToolExecutor.executeTool(toolCall, baseServerUrl, searchServerUrl)
            Log.i(TAG, "Tool result: $toolResult")

            // Feed tool result back to Clara so she generates her own natural, free response
            val followUpPrompt = """
User: $userPrompt
Tool executed: ${toolCall.function.name}
Tool result: $toolResult
Respond to Juna naturally based on this tool result in your chill persona.
            """.trimIndent()

            val followUpAnswer = LiteRtNativeRunner.complete(
                prompt = followUpPrompt,
                systemPrompt = CLARA_SYSTEM_PROMPT.trimIndent()
            )
            followUpAnswer ?: toolResult
        } else {
            initialResponse
        }

        // 3. Strip <think>...</think> or thought blocks so Juna only sees/hears the final answer
        val cleaned = cleanSpokenResponse(finalResponse)
        return@withContext cleaned.ifBlank { "Hey Juna, what's on your mind?" }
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
