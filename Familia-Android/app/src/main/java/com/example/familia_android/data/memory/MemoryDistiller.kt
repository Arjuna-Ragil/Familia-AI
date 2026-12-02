package com.example.familia_android.data.memory

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

@Serializable
data class PendingExchange(
    val user: String,
    val assistant: String,
    val timestamp: Long
)

@Serializable
data class PendingSession(
    val sessionId: String,
    val createdAt: Long,
    val turns: List<PendingExchange> = emptyList()
)

data class DistillationOutput(
    val dailyNote: String = "",
    val topicUpdates: Map<String, String> = emptyMap(),
    val profileContent: String = ""
)

object MemoryDistiller {

    const val MIN_TURNS_FOR_DISTILL = 2
    const val MIN_USER_CHARS_FOR_DISTILL = 40
    private const val MAX_TURN_CHARS = 1500

    private val json = Json { ignoreUnknownKeys = true }

    fun sanitizeTurnText(raw: String, hasImageAttachment: Boolean): String {
        val trimmed = raw.trim()
            .replace(Regex("""\[Attached Document:[^\]]*\][\s\S]*?(?=\n\n|$)"""), "[Attached Document]")
        val base = if (trimmed.length > MAX_TURN_CHARS) {
            trimmed.take(MAX_TURN_CHARS) + "... [truncated]"
        } else {
            trimmed
        }
        return if (hasImageAttachment && !base.contains("[Attached Image")) {
            "[Attached Image] $base".trim()
        } else {
            base
        }
    }

    fun shouldSkipShortSession(session: PendingSession): Boolean {
        if (session.turns.size < MIN_TURNS_FOR_DISTILL) return true
        val totalUserChars = session.turns.sumOf { it.user.trim().length }
        return totalUserChars < MIN_USER_CHARS_FOR_DISTILL
    }

    fun parseDistillationOutput(raw: String): DistillationOutput? {
        val cleaned = raw
            .replace(Regex("(?is)<think>.*?</think>"), "")
            .replace(Regex("(?is)<\\|thought\\|>.*?<\\|thought\\|>"), "")
            .trim()

        val startIdx = cleaned.indexOf('{')
        val endIdx = cleaned.lastIndexOf('}')
        if (startIdx < 0 || endIdx <= startIdx) return null
        val jsonSlice = cleaned.substring(startIdx, endIdx + 1)

        return runCatching {
            val root = json.decodeFromString<JsonObject>(jsonSlice)
            val dailyNote = root["daily_note"]?.jsonPrimitive?.content?.trim().orEmpty()
            val profileContent = root["profile_content"]?.jsonPrimitive?.content?.trim().orEmpty()
            val topicUpdates = mutableMapOf<String, String>()
            val topicsObj = runCatching { root["topic_updates"]?.jsonObject }.getOrNull()
            topicsObj?.forEach { (key, element) ->
                val text = runCatching { element.jsonPrimitive.content.trim() }.getOrDefault("")
                if (key.isNotBlank() && text.isNotBlank()) {
                    topicUpdates[key] = text
                }
            }
            DistillationOutput(
                dailyNote = dailyNote,
                topicUpdates = topicUpdates,
                profileContent = profileContent
            )
        }.getOrNull()
    }

    fun buildDistillationSystemPrompt(): String {
        return """
You are a background memory distiller. Extract ONLY meaningful long-term facts, ongoing project context, daily notes, or communication style preferences from the conversation transcript.
Respond ONLY with a single valid JSON object matching this schema:
{
  "daily_note": "string (optional brief summary for today's log, or empty string)",
  "topic_updates": {
    "topic-slug": "string (concise markdown facts for that topic)"
  },
  "profile_content": "string (optional updated communication style profile, max 1500 chars, or empty string)"
}

STRICT RULES:
1. For "profile_content": ONLY record how the user communicates and prefers responses (e.g., mixed Indonesian-English, prefers short direct answers, coding habits). NEVER copy persona/bio from Settings and NEVER invent psychological traits. Leave empty "" if nothing new about communication style was observed.
2. For "topic_updates": put project facts, decisions, preferences, and domain info here. Reuse existing topic slugs whenever relevant to avoid duplicate files.
3. If the chat is purely casual small talk or greetings with nothing important to remember, return empty values: {"daily_note": "", "topic_updates": {}, "profile_content": ""}.
        """.trimIndent()
    }

    fun buildDistillationPrompt(session: PendingSession, repo: LocalMemoryRepository): String {
        val existingTopics = repo.listTopicSlugs()
        val existingProfile = if (repo.profileFile.exists()) {
            repo.profileFile.readText(Charsets.UTF_8).trim().take(LocalMemoryRepository.MAX_PROFILE_CHARS)
        } else {
            ""
        }
        return buildString {
            if (existingTopics.isNotEmpty()) {
                appendLine("Existing topic slugs (reuse when relevant): ${existingTopics.joinToString(", ")}")
            }
            if (existingProfile.isNotBlank()) {
                appendLine("Current profile.md:")
                appendLine(existingProfile)
            }
            appendLine("--- TRANSCRIPT ---")
            session.turns.forEachIndexed { idx, turn ->
                appendLine("[Turn ${idx + 1}]")
                appendLine("User: ${turn.user}")
                appendLine("Assistant: ${turn.assistant}")
            }
        }.trim()
    }
}
