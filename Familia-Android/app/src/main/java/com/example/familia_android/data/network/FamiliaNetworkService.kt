package com.example.familia_android.data.network

import android.os.Build
import android.util.Base64
import android.util.Log
import com.example.familia_android.data.local.PeerStore
import com.example.familia_android.data.model.IncomingPeerMessage
import com.example.familia_android.data.model.InvitePayload
import com.example.familia_android.data.model.InviteResult
import com.example.familia_android.data.model.NetworkConnectionStatus
import com.example.familia_android.data.model.P2PMessageRequest
import com.example.familia_android.data.model.P2PMessageResponse
import com.example.familia_android.data.model.P2PNodeStatus
import com.example.familia_android.data.model.P2PPairRequest
import com.example.familia_android.data.model.P2PPairResponse
import com.example.familia_android.data.model.P2PPingResponse
import com.example.familia_android.data.model.PeerConfig
import com.example.familia_android.data.model.PeerStatus
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

object FamiliaNetworkService {

    private const val TAG = "FamiliaP2P"
    const val INVITE_PREFIX = "familia-pair://"
    const val INVITE_TTL_SECONDS = 300L // 5 minutes
    const val DEFAULT_P2P_PORT = 47777

    private data class ActiveInvite(
        val secret: String,
        val expiresAtSec: Long
    )

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val secureRandom = SecureRandom()
    private val inviteLock = Any()
    private var currentInvite: ActiveInvite? = null

    // Timeout-specific OkHttp clients matching Go P2P spec
    private val pingClient = OkHttpClient.Builder()
        .connectTimeout(1500, TimeUnit.MILLISECONDS)
        .readTimeout(1500, TimeUnit.MILLISECONDS)
        .writeTimeout(1500, TimeUnit.MILLISECONDS)
        .build()

    private val messageClient = OkHttpClient.Builder()
        .connectTimeout(4000, TimeUnit.MILLISECONDS)
        .readTimeout(4000, TimeUnit.MILLISECONDS)
        .writeTimeout(4000, TimeUnit.MILLISECONDS)
        .build()

    private val pairClient = OkHttpClient.Builder()
        .connectTimeout(5000, TimeUnit.MILLISECONDS)
        .readTimeout(5000, TimeUnit.MILLISECONDS)
        .writeTimeout(5000, TimeUnit.MILLISECONDS)
        .build()

    private val _connectionStatus = MutableStateFlow(NetworkConnectionStatus.DISCONNECTED)
    val connectionStatus: StateFlow<NetworkConnectionStatus> = _connectionStatus.asStateFlow()

    private val _tailscaleIp = MutableStateFlow<String?>(null)
    val tailscaleIp: StateFlow<String?> = _tailscaleIp.asStateFlow()

    private val _nodeStatus = MutableStateFlow(P2PNodeStatus())
    val nodeStatus: StateFlow<P2PNodeStatus> = _nodeStatus.asStateFlow()

    private val _peerStatuses = MutableStateFlow<List<PeerStatus>>(emptyList())
    val peerStatuses: StateFlow<List<PeerStatus>> = _peerStatuses.asStateFlow()

    private val _activeInviteResult = MutableStateFlow<InviteResult?>(null)
    val activeInviteResult: StateFlow<InviteResult?> = _activeInviteResult.asStateFlow()

    private val incomingMessageChannel = Channel<IncomingPeerMessage>(Channel.UNLIMITED)
    val incomingMessages: Flow<IncomingPeerMessage> = incomingMessageChannel.receiveAsFlow()

    private var networkScope: CoroutineScope? = null
    private var agentNameProvider: () -> String = { "familia" }
    private var portProvider: () -> Int = { DEFAULT_P2P_PORT }

    private val p2pServer = P2PHttpServer(
        onPairRequest = { body -> handleIncomingPair(body) },
        onPingRequest = { token -> handleIncomingPing(token) },
        onMessageRequest = { token, body -> handleIncomingMessage(token, body) }
    )

    fun currentAgentName(): String {
        return agentNameProvider().trim().lowercase().ifBlank { "familia" }
    }

    fun currentDeviceName(): String {
        val model = Build.MODEL?.trim().orEmpty().ifBlank { "android" }
        return "mobile-android ($model)"
    }

    /**
     * Initializes and starts the local Tailscale P2P HTTP listener.
     */
    fun startLifecycle(
        scope: CoroutineScope,
        getAgentName: () -> String,
        getPort: () -> Int = { DEFAULT_P2P_PORT }
    ) {
        networkScope = scope
        agentNameProvider = getAgentName
        portProvider = getPort

        refreshNetwork(scope)
    }

    fun stopLifecycle() {
        p2pServer.stop()
        _connectionStatus.value = NetworkConnectionStatus.DISCONNECTED
        _nodeStatus.value = _nodeStatus.value.copy(isListening = false)
    }

    fun refreshNetwork(scope: CoroutineScope? = networkScope) {
        val activeScope = scope ?: return
        activeScope.launch(Dispatchers.IO) {
            _connectionStatus.value = NetworkConnectionStatus.CONNECTING

            val port = portProvider()
            val agentName = currentAgentName()
            val deviceName = currentDeviceName()

            val ipResult = TailscaleScanner.getTailscaleIp()
            val ip = ipResult.getOrNull()

            if (ip.isNullOrBlank()) {
                p2pServer.stop()
                _tailscaleIp.value = null
                _connectionStatus.value = NetworkConnectionStatus.TAILSCALE_OFFLINE
                _nodeStatus.value = P2PNodeStatus(
                    tailscaleIp = null,
                    port = port,
                    isListening = false,
                    agentName = agentName,
                    deviceName = deviceName,
                    errorMessage = ipResult.exceptionOrNull()?.message ?: "Tailscale tidak aktif"
                )
                refreshPeerListOffline()
                return@launch
            }

            _tailscaleIp.value = ip
            val bindRes = p2pServer.start(activeScope, ip, port)

            if (bindRes.isSuccess) {
                _connectionStatus.value = NetworkConnectionStatus.ONLINE
                _nodeStatus.value = P2PNodeStatus(
                    tailscaleIp = ip,
                    port = port,
                    isListening = true,
                    agentName = agentName,
                    deviceName = deviceName,
                    errorMessage = null
                )
            } else {
                _connectionStatus.value = NetworkConnectionStatus.ERROR
                _nodeStatus.value = P2PNodeStatus(
                    tailscaleIp = ip,
                    port = port,
                    isListening = false,
                    agentName = agentName,
                    deviceName = deviceName,
                    errorMessage = bindRes.exceptionOrNull()?.message ?: "Gagal menjalankan listener P2P"
                )
            }

            checkPeersStatus()
        }
    }

    /**
     * Generates a 1-time 5-minute invite code: familia-pair://<base64url>
     */
    suspend fun generateInvite(): Result<InviteResult> = withContext(Dispatchers.IO) {
        val ip = _tailscaleIp.value ?: TailscaleScanner.getTailscaleIp().getOrNull()
        if (ip.isNullOrBlank()) {
            return@withContext Result.failure(IllegalStateException("Tailscale belum aktif. Nyalakan VPN Tailscale terlebih dahulu."))
        }

        val port = portProvider()
        if (!p2pServer.isRunning && networkScope != null) {
            p2pServer.start(networkScope!!, ip, port).getOrElse {
                return@withContext Result.failure(IllegalStateException("P2P listener gagal dijalankan: ${it.message}"))
            }
            _nodeStatus.value = _nodeStatus.value.copy(tailscaleIp = ip, port = port, isListening = true)
            _connectionStatus.value = NetworkConnectionStatus.ONLINE
        }

        val secret = generateRandomToken(24)
        val expiresAtSec = (System.currentTimeMillis() / 1000L) + INVITE_TTL_SECONDS

        synchronized(inviteLock) {
            currentInvite = ActiveInvite(secret = secret, expiresAtSec = expiresAtSec)
        }

        val payload = InvitePayload(
            version = 1,
            tailscaleIp = ip,
            port = port,
            agentName = currentAgentName(),
            deviceName = currentDeviceName(),
            secret = secret,
            expiresAt = expiresAtSec
        )

        val code = encodeInviteCode(payload)
        val expiresIso = formatUnixSecIso(expiresAtSec)
        val result = InviteResult(code = code, expiresAt = expiresIso)
        _activeInviteResult.value = result
        Result.success(result)
    }

    /**
     * Decodes a familia-pair://... invite code and performs 1-step 2-way pairing over Tailscale.
     */
    suspend fun pairWithInvite(rawCode: String): Result<PeerConfig> = withContext(Dispatchers.IO) {
        val payload = decodeInviteCode(rawCode).getOrElse {
            return@withContext Result.failure(it)
        }

        val nowSec = System.currentTimeMillis() / 1000L
        if (nowSec > payload.expiresAt) {
            return@withContext Result.failure(IllegalStateException("Kode invite sudah kedaluwarsa (melebihi 5 menit)."))
        }

        val myIp = _tailscaleIp.value ?: TailscaleScanner.getTailscaleIp().getOrNull()
        if (myIp.isNullOrBlank()) {
            return@withContext Result.failure(IllegalStateException("Tailscale belum aktif di HP ini."))
        }

        val myPort = portProvider()
        if (payload.tailscaleIp == myIp && payload.port == myPort) {
            return@withContext Result.failure(IllegalArgumentException("Tidak dapat melakukan pairing dengan perangkat sendiri."))
        }

        if (!p2pServer.isRunning && networkScope != null) {
            p2pServer.start(networkScope!!, myIp, myPort)
            _nodeStatus.value = _nodeStatus.value.copy(tailscaleIp = myIp, port = myPort, isListening = true)
            _connectionStatus.value = NetworkConnectionStatus.ONLINE
        }

        val tokenForSelf = generateRandomToken(32)
        val reqDto = P2PPairRequest(
            secret = payload.secret,
            agentName = currentAgentName(),
            deviceName = currentDeviceName(),
            tailscaleIp = myIp,
            port = myPort,
            tokenForSelf = tokenForSelf
        )

        try {
            val targetUrl = "http://${payload.tailscaleIp}:${payload.port}/p2p/pair"
            val reqBody = json.encodeToString(reqDto)
                .toRequestBody("application/json; charset=utf-8".toMediaType())

            val request = Request.Builder()
                .url(targetUrl)
                .post(reqBody)
                .build()

            pairClient.newCall(request).execute().use { resp ->
                val respStr = resp.body.string()
                if (!resp.isSuccessful) {
                    val errMsg = respStr.ifBlank { "HTTP ${resp.code}" }
                    return@withContext Result.failure(IllegalStateException("Pairing ditolak peer (${resp.code}): $errMsg"))
                }

                val pairResp = json.decodeFromString<P2PPairResponse>(respStr)
                if (!pairResp.ok || pairResp.tokenForPeer.isBlank()) {
                    return@withContext Result.failure(IllegalStateException("Respon pairing tidak valid: ${pairResp.message}"))
                }

                val peerAgent = pairResp.agentName.ifBlank { payload.agentName }.lowercase()
                val peerDevice = pairResp.deviceName.ifBlank { payload.deviceName }
                val peerIp = pairResp.tailscaleIp.ifBlank { payload.tailscaleIp }
                val peerPort = if (pairResp.port > 0) pairResp.port else payload.port

                val peer = PeerConfig(
                    id = "$peerAgent@$peerIp",
                    agentName = peerAgent,
                    deviceName = peerDevice,
                    tailscaleIp = peerIp,
                    port = peerPort,
                    inboundToken = tokenForSelf,
                    outboundToken = pairResp.tokenForPeer,
                    pairedAt = formatNowIso()
                )

                PeerStore.upsertPeer(peer)
                checkPeersStatus()
                Result.success(peer)
            }
        } catch (e: Exception) {
            Result.failure(IllegalStateException("Gagal menghubungi peer (${payload.tailscaleIp}:${payload.port}): ${e.message}", e))
        }
    }

    suspend fun removePeer(peerId: String): Boolean = withContext(Dispatchers.IO) {
        val removed = PeerStore.removePeer(peerId)
        if (removed) {
            checkPeersStatus()
        }
        removed
    }

    /**
     * Parallel 1.5s ping across all paired peers (or filtered by agent_name).
     */
    suspend fun checkPeersStatus(filterAgentName: String? = null): List<PeerStatus> = withContext(Dispatchers.IO) {
        val allPeers = PeerStore.getPeers()
        val targets = if (filterAgentName.isNullOrBlank()) {
            allPeers
        } else {
            allPeers.filter { it.agentName.equals(filterAgentName.trim(), ignoreCase = true) }
        }

        if (targets.isEmpty()) {
            if (filterAgentName.isNullOrBlank()) {
                _peerStatuses.value = emptyList()
            }
            return@withContext emptyList()
        }

        val statuses = targets.map { peer ->
            async {
                val startNs = System.nanoTime()
                try {
                    val url = "http://${peer.tailscaleIp}:${peer.port}/p2p/ping"
                    val request = Request.Builder()
                        .url(url)
                        .get()
                        .addHeader("Authorization", "Bearer ${peer.outboundToken}")
                        .build()

                    pingClient.newCall(request).execute().use { resp ->
                        val latency = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
                        if (resp.isSuccessful) {
                            PeerStatus(
                                id = peer.id,
                                agentName = peer.agentName,
                                deviceName = peer.deviceName,
                                tailscaleIp = peer.tailscaleIp,
                                port = peer.port,
                                status = "online",
                                latencyMs = latency
                            )
                        } else {
                            PeerStatus(
                                id = peer.id,
                                agentName = peer.agentName,
                                deviceName = peer.deviceName,
                                tailscaleIp = peer.tailscaleIp,
                                port = peer.port,
                                status = "offline",
                                error = "HTTP ${resp.code}"
                            )
                        }
                    }
                } catch (e: Exception) {
                    PeerStatus(
                        id = peer.id,
                        agentName = peer.agentName,
                        deviceName = peer.deviceName,
                        tailscaleIp = peer.tailscaleIp,
                        port = peer.port,
                        status = "offline",
                        error = e.message ?: "Unreachable"
                    )
                }
            }
        }.awaitAll()

        if (filterAgentName.isNullOrBlank()) {
            _peerStatuses.value = statuses
        }
        statuses
    }

    /**
     * Fail-Fast direct P2P message delivery (4s timeout, zero offline queue/retry).
     */
    suspend fun sendP2PMessage(receiver: String, content: String): Result<String> = withContext(Dispatchers.IO) {
        val receiverClean = receiver.trim().lowercase()
        val contentClean = content.trim()

        if (receiverClean.isEmpty()) {
            return@withContext Result.failure(IllegalArgumentException("Receiver agent name cannot be empty"))
        }
        if (contentClean.isEmpty()) {
            return@withContext Result.failure(IllegalArgumentException("Message content cannot be empty"))
        }

        val peer = PeerStore.findPeerByAgentName(receiverClean)
            ?: return@withContext Result.failure(
                IllegalStateException("Agent '$receiverClean' is not paired with this device. Pair first in Settings.")
            )

        return@withContext try {
            val url = "http://${peer.tailscaleIp}:${peer.port}/p2p/message"
            val payload = json.encodeToString(P2PMessageRequest(content = contentClean))
                .toRequestBody("application/json; charset=utf-8".toMediaType())

            val request = Request.Builder()
                .url(url)
                .post(payload)
                .addHeader("Authorization", "Bearer ${peer.outboundToken}")
                .build()

            messageClient.newCall(request).execute().use { resp ->
                when {
                    resp.isSuccessful -> {
                        Result.success("Message delivered in real-time to '${peer.agentName}' (${peer.tailscaleIp}).")
                    }
                    resp.code == 401 -> {
                        Result.failure(
                            IllegalStateException("Failed to send: '${peer.agentName}' rejected the token (peer may have unpaired this device).")
                        )
                    }
                    else -> {
                        val err = resp.body.string().ifBlank { "HTTP ${resp.code}" }
                        Result.failure(IllegalStateException("Failed to send (${resp.code}): $err"))
                    }
                }
            }
        } catch (_: Exception) {
            Result.failure(
                IllegalStateException("Failed to send: agent '${peer.agentName}' (${peer.tailscaleIp}) is offline or unreachable.")
            )
        }
    }

    // --- Incoming HTTP Endpoint Handlers ---

    private fun handleIncomingPair(body: String): Pair<Int, String> {
        val invite: ActiveInvite? = synchronized(inviteLock) { currentInvite }
        val nowSec = System.currentTimeMillis() / 1000L

        if (invite == null || nowSec > invite.expiresAtSec) {
            synchronized(inviteLock) { currentInvite = null }
            _activeInviteResult.value = null
            return 403 to """{"ok":false,"message":"No active invite or invite has expired."}"""
        }

        val req = try {
            json.decodeFromString<P2PPairRequest>(body)
        } catch (e: Exception) {
            return 400 to """{"ok":false,"message":"Invalid pair payload: ${e.message}"}"""
        }

        val secretMatch = MessageDigest.isEqual(
            req.secret.toByteArray(Charsets.UTF_8),
            invite.secret.toByteArray(Charsets.UTF_8)
        )
        if (!secretMatch) {
            return 403 to """{"ok":false,"message":"Invalid invite secret."}"""
        }

        if (req.agentName.isBlank() || req.tailscaleIp.isBlank() || req.port <= 0 || req.tokenForSelf.isBlank()) {
            return 400 to """{"ok":false,"message":"Missing required peer fields."}"""
        }

        // Consume 1-time invite immediately
        synchronized(inviteLock) { currentInvite = null }
        _activeInviteResult.value = null

        val tokenForPeer = generateRandomToken(32)
        val peerAgent = req.agentName.trim().lowercase()
        val peer = PeerConfig(
            id = "$peerAgent@${req.tailscaleIp.trim()}",
            agentName = peerAgent,
            deviceName = req.deviceName.trim().ifBlank { "unknown-device" },
            tailscaleIp = req.tailscaleIp.trim(),
            port = req.port,
            inboundToken = tokenForPeer,
            outboundToken = req.tokenForSelf.trim(),
            pairedAt = formatNowIso()
        )
        PeerStore.upsertPeer(peer)

        // Refresh UI peer list asynchronously
        networkScope?.launch(Dispatchers.IO) {
            checkPeersStatus()
        }

        val respDto = P2PPairResponse(
            ok = true,
            agentName = currentAgentName(),
            deviceName = currentDeviceName(),
            tailscaleIp = _tailscaleIp.value.orEmpty(),
            port = portProvider(),
            tokenForPeer = tokenForPeer,
            message = "Paired successfully"
        )
        return 200 to json.encodeToString(respDto)
    }

    private fun handleIncomingPing(authToken: String): Pair<Int, String> {
        val peer = PeerStore.findPeerByInboundToken(authToken)
            ?: return 401 to """{"ok":false,"error":"Unauthorized"}"""

        Log.d(TAG, "Ping from paired peer '${peer.agentName}' (${peer.tailscaleIp})")
        val respDto = P2PPingResponse(
            ok = true,
            agentName = currentAgentName(),
            deviceName = currentDeviceName(),
            timestamp = formatNowIso()
        )
        return 200 to json.encodeToString(respDto)
    }

    private fun handleIncomingMessage(authToken: String, body: String): Pair<Int, String> {
        val peer = PeerStore.findPeerByInboundToken(authToken)
            ?: return 401 to """{"ok":false,"error":"Unauthorized"}"""

        val req = try {
            json.decodeFromString<P2PMessageRequest>(body)
        } catch (e: Exception) {
            return 400 to """{"ok":false,"message":"Invalid JSON: ${e.message}"}"""
        }

        val cleanContent = req.content.trim()
        if (cleanContent.isEmpty()) {
            return 400 to """{"ok":false,"message":"Message content cannot be empty"}"""
        }

        // Sender identity comes strictly from authenticated peer token (anti-spoofing)
        val senderName = peer.agentName
        val formattedPrompt = "[Incoming message from paired peer '$senderName' (${peer.deviceName})]:\n$cleanContent"

        Log.i(TAG, "Real-time P2P message received from '$senderName': $cleanContent")
        incomingMessageChannel.trySend(
            IncomingPeerMessage(
                prompt = formattedPrompt,
                displayLabel = "[$senderName]: $cleanContent",
                sender = senderName
            )
        )

        val respDto = P2PMessageResponse(
            ok = true,
            deliveredTo = currentAgentName(),
            message = "Delivered"
        )
        return 200 to json.encodeToString(respDto)
    }

    // --- Helpers ---

    fun encodeInviteCode(payload: InvitePayload): String {
        val rawBytes = json.encodeToString(payload).toByteArray(Charsets.UTF_8)
        val encoded = Base64.encodeToString(rawBytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        return "$INVITE_PREFIX$encoded"
    }

    fun decodeInviteCode(raw: String): Result<InvitePayload> {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            return Result.failure(IllegalArgumentException("Kode invite tidak boleh kosong."))
        }
        if (!trimmed.startsWith(INVITE_PREFIX)) {
            return Result.failure(IllegalArgumentException("Format invite tidak valid (harus diawali $INVITE_PREFIX)."))
        }

        val encoded = trimmed.removePrefix(INVITE_PREFIX)
        val jsonBytes = try {
            Base64.decode(encoded, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        } catch (_: Exception) {
            try {
                Base64.decode(encoded, Base64.DEFAULT)
            } catch (e: Exception) {
                return Result.failure(IllegalArgumentException("Encoding kode invite tidak valid: ${e.message}"))
            }
        }

        val payload = try {
            json.decodeFromString<InvitePayload>(String(jsonBytes, Charsets.UTF_8))
        } catch (e: Exception) {
            return Result.failure(IllegalArgumentException("Payload invite rusak: ${e.message}"))
        }

        if (payload.tailscaleIp.isBlank() || payload.port <= 0 || payload.port > 65535) {
            return Result.failure(IllegalArgumentException("Kode invite memiliki alamat IP/port tidak valid."))
        }
        if (payload.agentName.isBlank() || payload.secret.isBlank() || payload.expiresAt <= 0L) {
            return Result.failure(IllegalArgumentException("Kode invite tidak lengkap."))
        }
        return Result.success(payload)
    }

    private fun refreshPeerListOffline() {
        _peerStatuses.value = PeerStore.getPeers().map { peer ->
            PeerStatus(
                id = peer.id,
                agentName = peer.agentName,
                deviceName = peer.deviceName,
                tailscaleIp = peer.tailscaleIp,
                port = peer.port,
                status = "offline",
                error = "Tailscale inactive"
            )
        }
    }

    private fun generateRandomToken(numBytes: Int): String {
        val bytes = ByteArray(numBytes)
        secureRandom.nextBytes(bytes)
        return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    private fun formatUnixSecIso(epochSec: Long): String = formatDateIso(Date(epochSec * 1000L))

    private fun formatNowIso(): String = formatDateIso(Date())

    private fun formatDateIso(date: Date): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(date)
    }
}
