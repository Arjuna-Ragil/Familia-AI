package com.example.charlottemobile.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class AgentRegisterRequest(
    @SerialName("name")
    val name: String,
    @SerialName("device")
    val device: String,
    @SerialName("ip")
    val ip: String
)

@Serializable
data class AgentInfo(
    @SerialName("id")
    val id: Int = 0,
    @SerialName("name")
    val name: String = "",
    @SerialName("device")
    val device: String = "",
    @SerialName("ip")
    val ip: String = "",
    @SerialName("status")
    val status: String = "offline",
    @SerialName("created_at")
    val createdAt: String = ""
)

@Serializable
data class AgentsResponse(
    @SerialName("agents")
    val agents: List<AgentInfo> = emptyList()
)

@Serializable
data class NetworkMessage(
    @SerialName("id")
    val id: Int = 0,
    @SerialName("sender")
    val sender: String = "",
    @SerialName("receiver")
    val receiver: String = "",
    @SerialName("content")
    val content: String = "",
    @SerialName("status")
    val status: String = "unread",
    @SerialName("created_at")
    val createdAt: String = ""
)

@Serializable
data class SendMessageRequest(
    @SerialName("sender")
    val sender: String,
    @SerialName("receiver")
    val receiver: String,
    @SerialName("content")
    val content: String
)

@Serializable
data class SendMessageResponse(
    @SerialName("message")
    val message: String = "",
    @SerialName("data")
    val data: NetworkMessage = NetworkMessage()
)

@Serializable
data class InboxResponse(
    @SerialName("messages")
    val messages: List<NetworkMessage> = emptyList()
)

data class IncomingNetworkBatch(
    val prompt: String,
    val displayLabel: String,
    val sender: String,
    val isBatch: Boolean,
    val batchIndex: Int,
    val totalBatches: Int,
    val messageCount: Int
)

enum class NetworkConnectionStatus {
    DISCONNECTED,
    CONNECTING,
    ONLINE,
    TAILSCALE_OFFLINE,
    ERROR
}

