package com.example.charlottemobile.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class PeerConfig(
    @SerialName("id")
    val id: String = "",
    @SerialName("agentName")
    val agentName: String = "",
    @SerialName("deviceName")
    val deviceName: String = "",
    @SerialName("tailscaleIp")
    val tailscaleIp: String = "",
    @SerialName("port")
    val port: Int = 47777,
    @SerialName("inboundToken")
    val inboundToken: String = "",
    @SerialName("outboundToken")
    val outboundToken: String = "",
    @SerialName("pairedAt")
    val pairedAt: String = ""
)

@Serializable
data class PeerStatus(
    @SerialName("id")
    val id: String = "",
    @SerialName("agentName")
    val agentName: String = "",
    @SerialName("deviceName")
    val deviceName: String = "",
    @SerialName("tailscaleIp")
    val tailscaleIp: String = "",
    @SerialName("port")
    val port: Int = 47777,
    @SerialName("status")
    val status: String = "offline",
    @SerialName("latencyMs")
    val latencyMs: Long = 0L,
    @SerialName("error")
    val error: String = ""
)

@Serializable
data class InvitePayload(
    @SerialName("v")
    val version: Int = 1,
    @SerialName("ip")
    val tailscaleIp: String = "",
    @SerialName("port")
    val port: Int = 47777,
    @SerialName("agentName")
    val agentName: String = "",
    @SerialName("deviceName")
    val deviceName: String = "",
    @SerialName("secret")
    val secret: String = "",
    @SerialName("expiresAt")
    val expiresAt: Long = 0L
)

@Serializable
data class InviteResult(
    @SerialName("code")
    val code: String = "",
    @SerialName("expiresAt")
    val expiresAt: String = ""
)

@Serializable
data class P2PPairRequest(
    @SerialName("secret")
    val secret: String = "",
    @SerialName("agentName")
    val agentName: String = "",
    @SerialName("deviceName")
    val deviceName: String = "",
    @SerialName("tailscaleIp")
    val tailscaleIp: String = "",
    @SerialName("port")
    val port: Int = 47777,
    @SerialName("tokenForSelf")
    val tokenForSelf: String = ""
)

@Serializable
data class P2PPairResponse(
    @SerialName("ok")
    val ok: Boolean = false,
    @SerialName("agentName")
    val agentName: String = "",
    @SerialName("deviceName")
    val deviceName: String = "",
    @SerialName("tailscaleIp")
    val tailscaleIp: String = "",
    @SerialName("port")
    val port: Int = 47777,
    @SerialName("tokenForPeer")
    val tokenForPeer: String = "",
    @SerialName("message")
    val message: String = ""
)

@Serializable
data class P2PPingResponse(
    @SerialName("ok")
    val ok: Boolean = false,
    @SerialName("agentName")
    val agentName: String = "",
    @SerialName("deviceName")
    val deviceName: String = "",
    @SerialName("timestamp")
    val timestamp: String = ""
)

@Serializable
data class P2PMessageRequest(
    @SerialName("content")
    val content: String = ""
)

@Serializable
data class P2PMessageResponse(
    @SerialName("ok")
    val ok: Boolean = false,
    @SerialName("deliveredTo")
    val deliveredTo: String = "",
    @SerialName("message")
    val message: String = ""
)

data class P2PNodeStatus(
    val tailscaleIp: String? = null,
    val port: Int = 47777,
    val isListening: Boolean = false,
    val agentName: String = "familia",
    val deviceName: String = "mobile-android",
    val errorMessage: String? = null
)

data class IncomingPeerMessage(
    val prompt: String,
    val displayLabel: String,
    val sender: String
)

enum class NetworkConnectionStatus {
    DISCONNECTED,
    CONNECTING,
    ONLINE,
    TAILSCALE_OFFLINE,
    ERROR
}
