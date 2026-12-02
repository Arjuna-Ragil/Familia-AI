package com.example.familia_android.data.ai

import android.util.Log
import com.example.familia_android.data.local.GgufModelInfo
import com.example.familia_android.data.local.ModelFileManager
import com.example.familia_android.data.model.CharacterPersona
import com.example.familia_android.data.model.CloudModelPreset
import com.example.familia_android.data.model.LlmRunnerMode
import com.example.familia_android.data.model.Message
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import java.io.File

object LlmEngine {

    private const val TAG = "LlmEngine"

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
        val systemPrompt = PromptBuilder.getSystemPromptWithTools(
            persona = persona,
            includeLocalMemory = includeLocalMemory
        )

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

                val conversationPrompt = PromptBuilder.formatChatPromptForModel(chatHistory, userPrompt, persona)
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

        // Check if model requested a tool call
        val toolCall = LlmResponseParser.extractToolCall(initialResponse)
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
            val followUpSystemPrompt = PromptBuilder.buildFullSystemPrompt(
                persona = persona,
                includeLocalMemory = includeLocalMemory
            )

            val followUpAnswer = when (runnerMode) {
                LlmRunnerMode.CLOUD -> {
                    CloudLlmClient.complete(
                        preset = cloudPreset!!,
                        systemPrompt = followUpSystemPrompt,
                        chatHistory = emptyList(),
                        userPrompt = followUpPrompt
                    ).getOrNull()
                }
                LlmRunnerMode.LOCAL -> {
                    LiteRtNativeRunner.complete(
                        prompt = followUpPrompt,
                        systemPrompt = followUpSystemPrompt
                    )
                }
            }
            followUpAnswer ?: toolResult
        } else {
            initialResponse
        }

        val cleaned = LlmResponseParser.cleanSpokenResponse(finalResponse)
        return@withContext cleaned.ifBlank { "Hey ${persona.userName}, what's on your mind?" }
    }
}
