package com.example.charlottemobile.data.model

import kotlinx.serialization.Serializable
import java.util.UUID

enum class LlmRunnerMode {
    LOCAL,
    CLOUD
}

object LlmProviders {
    const val GROQ = "Groq"
    const val OPENROUTER = "OpenRouter"
    const val GEMINI = "Google Gemini"
    const val OPENAI = "OpenAI"
    const val DEEPSEEK = "DeepSeek"
    const val OTHER = "Other Provider"

    val all = listOf(
        GROQ,
        OPENROUTER,
        GEMINI,
        OPENAI,
        DEEPSEEK,
        OTHER
    )

    fun placeholderModelFor(provider: String): String = when (provider) {
        GROQ -> "e.g. llama-3.3-70b-versatile"
        OPENROUTER -> "e.g. anthropic/claude-3.5-sonnet"
        GEMINI -> "e.g. gemini-2.5-flash"
        OPENAI -> "e.g. gpt-4o-mini"
        DEEPSEEK -> "e.g. deepseek-chat"
        else -> "e.g. custom-model-name"
    }
}

@Serializable
data class CloudModelPreset(
    val id: String = UUID.randomUUID().toString(),
    val alias: String = "",
    val provider: String = LlmProviders.GROQ,
    val modelName: String = "",
    val apiKey: String = "",
    val customBaseUrl: String = ""
) {
    val displayName: String
        get() = alias.trim().ifBlank { modelName.trim() }

    val endpointUrl: String
        get() = when (provider) {
            LlmProviders.GROQ -> "https://api.groq.com/openai/v1/chat/completions"
            LlmProviders.OPENROUTER -> "https://openrouter.ai/api/v1/chat/completions"
            LlmProviders.GEMINI -> "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
            LlmProviders.OPENAI -> "https://api.openai.com/v1/chat/completions"
            LlmProviders.DEEPSEEK -> "https://api.deepseek.com/chat/completions"
            else -> {
                val clean = customBaseUrl.trim().trimEnd('/')
                if (clean.endsWith("/chat/completions")) {
                    clean
                } else {
                    "$clean/chat/completions"
                }
            }
        }
}
