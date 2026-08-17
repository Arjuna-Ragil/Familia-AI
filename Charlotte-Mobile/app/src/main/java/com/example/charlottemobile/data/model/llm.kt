package com.example.charlottemobile.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Message(
    @SerialName("role")
    val role: String,
    @SerialName("content")
    val content: String
)

@Serializable
data class LLMRequest(
    @SerialName("model")
    val model: String,
    @SerialName("messages")
    val messages: List<Message>
)

@Serializable
data class LLMResponse(
    @SerialName("choices")
    val choices: List<Choice>
)

@Serializable
data class Choice(
    @SerialName("message")
    val message: Message
)
