package com.example.familia_android.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

@Serializable
data class Message(
    @SerialName("role")
    val role: String,
    @SerialName("content")
    val content: String? = null,
    @SerialName("tool_calls")
    val toolCalls: List<ToolCall>? = null,
    @SerialName("tool_call_id")
    val toolCallId: String? = null,
    @kotlinx.serialization.Transient
    val imagePath: String? = null
)

@Serializable
data class Tool(
    @SerialName("type")
    val type: String = "function",
    @SerialName("function")
    val function: ToolFunction
)

@Serializable
data class ToolFunction(
    @SerialName("name")
    val name: String,
    @SerialName("description")
    val description: String,
    @SerialName("parameters")
    val parameters: JsonObject
)

@Serializable
data class ToolCall(
    @SerialName("id")
    val id: String = "",
    @SerialName("type")
    val type: String = "function",
    @SerialName("function")
    val function: ToolCallFunction
)

@Serializable
data class ToolCallFunction(
    @SerialName("name")
    val name: String,
    @SerialName("arguments")
    val arguments: String
)

@Serializable
data class LLMRequest(
    @SerialName("model")
    val model: String,
    @SerialName("messages")
    val messages: List<Message>,
    @SerialName("tools")
    val tools: List<Tool>? = null,
    @SerialName("temperature")
    val temperature: Double = 0.7,
    @SerialName("max_tokens")
    val maxTokens: Int = 512
)

@Serializable
data class LLMResponse(
    @SerialName("choices")
    val choices: List<Choice> = emptyList()
)

@Serializable
data class Choice(
    @SerialName("message")
    val message: Message
)

@Serializable
data class SearxngResultItem(
    @SerialName("title")
    val title: String = "",
    @SerialName("url")
    val url: String = "",
    @SerialName("content")
    val content: String = ""
)

@Serializable
data class SearxngResponse(
    @SerialName("results")
    val results: List<SearxngResultItem> = emptyList()
)
