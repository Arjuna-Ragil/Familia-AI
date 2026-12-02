package com.example.familia_android.data.ai

import com.example.familia_android.data.model.ToolCall
import com.example.familia_android.data.model.ToolCallFunction

object LlmResponseParser {

    private val TOOL_CALL_PATTERN = Regex(
        """\{[\s\S]*?"(?:tool|name)"\s*:\s*"([a-zA-Z0-9_]+)"[\s\S]*?"(?:arguments|args|parameters)"\s*:\s*(\{[\s\S]*?\})[\s\S]*?\}"""
    )

    fun extractToolCall(raw: String): ToolCall? {
        val trimmed = raw.trim()
        val match = TOOL_CALL_PATTERN.find(trimmed) ?: return null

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
