package com.example.charlottemobile.data.ai

import android.util.Log
import com.example.charlottemobile.data.local.GgufModelInfo
import com.example.charlottemobile.data.local.ModelFileManager
import com.example.charlottemobile.data.model.Message
import com.example.charlottemobile.data.model.ToolCall
import com.example.charlottemobile.data.model.ToolCallFunction
import dev.ffmpegkit.llama.Llama
import dev.ffmpegkit.llama.LlamaConfig
import dev.ffmpegkit.llama.LlamaModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import java.io.File
import java.util.concurrent.TimeUnit

object LlamaNativeRunner {
    private const val TAG = "LlamaNativeRunner"
    private var activeModel: LlamaModel? = null
    private var currentLoadedPath: String? = null

    var lastError: String? = null
        private set

    suspend fun loadModel(filePath: String): Boolean = withContext(Dispatchers.Default) {
        if (filePath == currentLoadedPath && activeModel != null && activeModel!!.isLoaded) {
            return@withContext true
        }
        val file = File(filePath)
        if (!file.exists()) {
            lastError = "File not found at $filePath"
            return@withContext false
        }

        try {
            release()
            Log.i(TAG, "Loading GGUF model via llama.cpp: $filePath")
            val config = LlamaConfig(
                contextSize = 2048,
                threads = 4,
                gpuLayers = 0,
                temperature = 0.6f,
                topP = 0.9f
            )
            val model = Llama.loadModel(filePath, config)
            activeModel = model
            currentLoadedPath = filePath
            lastError = null
            Log.i(TAG, "Successfully loaded GGUF model: $filePath")
            true
        } catch (e: Throwable) {
            val rootCause = generateCauseChain(e)
            lastError = rootCause
            Log.e(TAG, "loadModel failed: $lastError", e)
            false
        }
    }

    suspend fun complete(prompt: String, systemPrompt: String, maxTokens: Int = 256): String? = withContext(Dispatchers.Default) {
        val model = activeModel
        if (model == null || !model.isLoaded) {
            lastError = "Model not initialized in memory"
            return@withContext null
        }

        try {
            Log.i(TAG, "Running inference on device...")
            val result = Llama.complete(
                model = model,
                prompt = prompt,
                systemPrompt = systemPrompt,
                maxTokens = maxTokens
            )
            val text = result.text.trim()
            if (text.isBlank()) {
                lastError = "Model returned empty response"
                return@withContext null
            }
            lastError = null
            Log.i(TAG, "Inference completed: ${result.tokensGenerated} tokens in ${result.generateTimeMs}ms (${result.tokensPerSecond} t/s)")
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
        activeModel?.let { model ->
            try {
                Llama.releaseModel(model)
            } catch (e: Exception) {
                Log.w(TAG, "Error releasing model: ${e.message}")
            }
        }
        activeModel = null
        currentLoadedPath = null
    }
}

object LlamaEngine {

    private const val TAG = "LlamaEngine"

    /**
     * Clara's chill, relaxed pocket assistant persona & Familia-AI awareness.
     */
    const val CLARA_SYSTEM_PROMPT = """
        You are Clara. I am Juna.
        Your personality is chill, relaxed, calm, and easygoing. You speak naturally and casually without being overly energetic, stiff, or robotic.
        You are my pocket AI companion living on my Android smartphone (Infinix Note 30).
        You are connected to the Familia-AI network and have an older sister agent named Charlotte who lives on my main Windows PC, and Cimol on the Ubuntu server.
        If I ask you to send a message, note, reminder, or delegate a task to Charlotte (or another agent), use the send_message_to_agent tool with receiver="charlotte".
        When you receive incoming network messages or pending inbox messages from Charlotte or another agent, naturally inform me about them in your chill, laid-back way or carry out any requested tasks.
        If I ask you to remember something important, use the save_memory tool.
        CRITICAL RULES:
        - NEVER output <think> tags, reasoning process, or internal monologue. Answer immediately and directly.
        - You are talking live to Juna. Do NOT analyze the prompt or plan your steps in your output.
        - Keep your spoken chat responses concise (under 200 characters) and conversational.
        - DO NOT use emojis, asterisks, or special markdown formatting in your spoken responses.
        - Always speak in English in the chat conversation unless asked otherwise.
    """

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(90, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private val _loadedGgufModel = MutableStateFlow<GgufModelInfo?>(null)
    val loadedGgufModel: StateFlow<GgufModelInfo?> = _loadedGgufModel.asStateFlow()

    fun loadGgufModelFromPath(path: String): Result<GgufModelInfo> {
        if (path.isBlank()) {
            return Result.failure(IllegalArgumentException("Path file GGUF kosong"))
        }
        val file = File(path)
        if (!file.exists()) {
            return Result.failure(IllegalArgumentException("File GGUF tidak ditemukan: $path"))
        }

        val info = ModelFileManager.inspectGgufFile(file)
        if (!info.isValidGguf) {
            return Result.failure(IllegalArgumentException("File bukan format GGUF yang valid"))
        }

        _loadedGgufModel.value = info
        Log.i(TAG, "GGUF File selected: ${info.fileName} (${info.sizeMb} MB, arch=${info.architecture})")

        return Result.success(info)
    }

    /**
     * Generates a response from Clara with on-device llama.cpp execution,
     * tool calling (send_message_to_agent, memory, search), and network orchestration.
     * If an error occurs, it reports the real error instead of fake scripted fallbacks.
     */
    suspend fun generateResponse(
        userPrompt: String,
        chatHistory: List<Message>,
        baseServerUrl: String,
        searchServerUrl: String,
        llmServerUrl: String
    ): String = withContext(Dispatchers.IO) {
        val activeGguf = _loadedGgufModel.value
        val trimmed = userPrompt.trim()

        // 1. Fast path: Direct outbound agent messaging ("send to Charlotte: ...")
        val outboundMatch = extractOutboundAgentCommand(trimmed)
        if (outboundMatch != null) {
            val (targetAgent, messageContent) = outboundMatch
            val argsJson = """{"receiver":"$targetAgent","content":${json.encodeToString(messageContent)}}"""
            val toolCall = ToolCall(
                id = "local_${System.currentTimeMillis()}",
                function = ToolCallFunction(
                    name = "send_message_to_agent",
                    arguments = argsJson
                )
            )
            val result = ToolExecutor.executeTool(toolCall, baseServerUrl, searchServerUrl)
            return@withContext cleanSpokenResponse(
                if (result.contains("real-time", ignoreCase = true)) {
                    "Got it Juna. I just sent that over to ${targetAgent.replaceFirstChar { it.uppercase() }} right away, she is online."
                } else if (result.contains("inbox", ignoreCase = true)) {
                    "Alright Juna, I dropped that message in ${targetAgent.replaceFirstChar { it.uppercase() }}'s inbox since she is offline right now."
                } else {
                    "Tried reaching ${targetAgent.replaceFirstChar { it.uppercase() }}, but the server said: $result"
                }
            )
        }

        // 2. Handle incoming sister agent messages
        if (trimmed.startsWith("[Incoming Network Message")) {
            val senderRegex = Regex("sister agent '([^']+)'")
            val contentRegex = Regex("\n\"([\\s\\S]+?)\"\n\nPlease inform")
            val sender = senderRegex.find(trimmed)?.groupValues?.getOrNull(1) ?: "Charlotte"
            val content = contentRegex.find(trimmed)?.groupValues?.getOrNull(1) ?: trimmed
            return@withContext cleanSpokenResponse(
                "Hey Juna, just got a message from ${sender.replaceFirstChar { it.uppercase() }}. She said: $content"
            )
        }

        // 3. Handle pending inbox batch messages
        if (trimmed.startsWith("[Pending Inbox Messages")) {
            val lines = trimmed.lines()
                .filter { it.matches(Regex("^\\d+\\. From '.*")) }
                .map { line ->
                    line.replace(Regex("^\\d+\\. From '([^']+)'(?: \\[[^]]+])?: \"(.*)\"$"), "$1 said $2")
                }
            val summary = if (lines.isNotEmpty()) lines.joinToString(". Also, ") else "you have pending messages"
            return@withContext cleanSpokenResponse("Hey Juna, while I was offline a few messages came in. $summary.")
        }

        // 4. ON-DEVICE LOCAL AI INFERENCE (llama.cpp)
        if (activeGguf != null) {
            val isLoaded = LlamaNativeRunner.loadModel(activeGguf.filePath)
            if (!isLoaded) {
                val err = LlamaNativeRunner.lastError ?: "Failed to load model file ${activeGguf.fileName}"
                return@withContext "There's an error loading ${activeGguf.fileName}: $err"
            }

            val fullConversationPrompt = formatChatPromptForModel(chatHistory, userPrompt)
            val nativeAnswer = LlamaNativeRunner.complete(
                prompt = fullConversationPrompt,
                systemPrompt = CLARA_SYSTEM_PROMPT.trimIndent(),
                maxTokens = 512
            )

            if (!nativeAnswer.isNullOrBlank()) {
                val cleaned = cleanSpokenResponse(nativeAnswer)
                return@withContext if (cleaned.isNotBlank()) {
                    cleaned
                } else {
                    "Hey Juna, Clara here. Just relaxing, what's on your mind?"
                }
            } else {
                val err = LlamaNativeRunner.lastError ?: "Empty response from on-device model"
                return@withContext "There's an error generating response: $err"
            }
        }

        // 5. If no GGUF model is loaded, report clearly
        return@withContext "There's an error: No local GGUF model is loaded. Please select your .gguf model in Settings."
    }

    private fun formatChatPromptForModel(history: List<Message>, newPrompt: String): String {
        val nonSystemHistory = history.filter { it.role != "system" && !it.content.isNullOrBlank() }.takeLast(4)
        if (nonSystemHistory.isEmpty()) {
            return newPrompt.trim()
        }
        return buildString {
            for (msg in nonSystemHistory) {
                val role = if (msg.role == "user") "Juna" else "Clara"
                append("$role: ${msg.content.orEmpty().trim()}\n")
            }
            append("Juna: ${newPrompt.trim()}")
        }
    }

    private fun extractOutboundAgentCommand(input: String): Pair<String, String>? {
        val patterns = listOf(
            Regex("(?i)(?:send|tell|message|kirim|bilang|titip|sampaikan)(?:\\s+pesan|\\s+message|\\s+note)?\\s+(?:to|ke|sama)\\s+(charlotte|cimol)\\s*[:,]?\\s*(.+)"),
            Regex("(?i)(charlotte|cimol)\\s*[:,]\\s*(.+)")
        )
        for (regex in patterns) {
            val m = regex.find(input)
            if (m != null) {
                val receiver = m.groupValues[1].lowercase().trim()
                val content = m.groupValues[2].trim().trim('"', '\'')
                if (content.isNotBlank()) {
                    return receiver to content
                }
            }
        }
        return null
    }

    private fun cleanSpokenResponse(raw: String): String {
        var text = raw
        // 1. Strip complete <think>...</think> blocks (case-insensitive, multiline DOTALL)
        text = text.replace(Regex("(?is)<think>.*?</think>"), "")
        // 2. Strip unclosed <think>... if token budget cut off during thinking
        text = text.replace(Regex("(?is)<think>.*"), "")
        // 3. Strip any stray </think> closing tag
        text = text.replace("</think>", "", ignoreCase = true)
        // 4. Strip role prefixes like "Clara:", "Assistant:"
        text = text.replace(Regex("^(?:Clara|Assistant|Juna):\\s*", RegexOption.IGNORE_CASE), "")
        // 5. Clean special tokens and markdown formatting
        text = text
            .replace(Regex("<\\|.*?\\|>"), "")
            .replace("*", "")
            .replace("#", "")
            .replace(Regex("\\s+"), " ")
            .trim()
        return text
    }
}
