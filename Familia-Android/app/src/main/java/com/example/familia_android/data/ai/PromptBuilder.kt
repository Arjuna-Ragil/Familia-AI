package com.example.familia_android.data.ai

import com.example.familia_android.data.memory.MemoryStore
import com.example.familia_android.data.model.CharacterPersona
import com.example.familia_android.data.model.Message

object PromptBuilder {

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

    fun formatChatPromptForModel(history: List<Message>, newPrompt: String, persona: CharacterPersona): String {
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
}
