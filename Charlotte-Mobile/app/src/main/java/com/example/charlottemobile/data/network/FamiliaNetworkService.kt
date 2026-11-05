package com.example.charlottemobile.data.network

import android.util.Log
import com.example.charlottemobile.data.model.AgentInfo
import com.example.charlottemobile.data.model.AgentRegisterRequest
import com.example.charlottemobile.data.model.AgentsResponse
import com.example.charlottemobile.data.model. InboxResponse
import com.example.charlottemobile.data.model.IncomingNetworkBatch
import com.example.charlottemobile.data.model.NetworkConnectionStatus
import com.example.charlottemobile.data.model.NetworkMessage
import com.example.charlottemobile.data.model.SendMessageRequest
import com.example.charlottemobile.data.model.SendMessageResponse
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

object FamiliaNetworkService {

    private const val TAG = "FamiliaNetwork"
    const val AGENT_NAME = "clara"
    const val AGENT_DEVICE = "mobile-android"
    const val MAX_INBOX_BATCH_SIZE = 3

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .build()

    private val wsClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS) // Keep-alive persistent WebSocket
        .pingInterval(25, TimeUnit.SECONDS)
        .build()

    private val _connectionStatus = MutableStateFlow(NetworkConnectionStatus.DISCONNECTED)
    val connectionStatus: StateFlow<NetworkConnectionStatus> = _connectionStatus.asStateFlow()

    private val _tailscaleIp = MutableStateFlow<String?>(null)
    val tailscaleIp: StateFlow<String?> = _tailscaleIp.asStateFlow()

    private val _registeredAgents = MutableStateFlow<List<AgentInfo>>(emptyList())
    val registeredAgents: StateFlow<List<AgentInfo>> = _registeredAgents.asStateFlow()

    private val incomingBatchChannel = Channel<IncomingNetworkBatch>(Channel.UNLIMITED)
    val incomingBatches: Flow<IncomingNetworkBatch> = incomingBatchChannel.receiveAsFlow()

    private var lifecycleJob: Job? = null
    private var activeWebSocket: WebSocket? = null

    /**
     * Starts Clara's Autonomous Boot Lifecycle:
     * 1. Scan Tailscale IP (100.64.0.0/10)
     * 2. Register agent via POST /api/net/register
     * 3. Fetch & chunk pending inbox messages (max 3 per batch) via GET /api/net/messages?receiver=clara
     * 4. Open persistent WebSocket (/api/net/ws?agent=clara) with 5s auto-reconnect
     */
    fun startLifecycle(scope: CoroutineScope, getServerUrl: () -> String) {
        lifecycleJob?.cancel()
        activeWebSocket?.cancel()

        lifecycleJob = scope.launch(Dispatchers.IO) {
            Log.i(TAG, "[Network] Memulai siklus hidup jaringan Familia-AI untuk Clara...")
            _connectionStatus.value = NetworkConnectionStatus.CONNECTING

            val currentServerUrl = getServerUrl()

            // 1. Register Clara with Tailscale IP
            val regResult = registerAgent(currentServerUrl, AGENT_NAME, AGENT_DEVICE)
            regResult.onSuccess { ip ->
                _tailscaleIp.value = ip
                Log.i(TAG, "[Network] Clara berhasil teregistrasi di Kantor Pos (IP Tailscale: $ip)")
            }.onFailure { err ->
                Log.w(TAG, "[Network] Peringatan Registrasi: ${err.message}")
                if (err.message?.contains("Tailscale", ignoreCase = true) == true) {
                    _connectionStatus.value = NetworkConnectionStatus.TAILSCALE_OFFLINE
                }
            }

            // Refresh known agents list
            getRegisteredAgents(currentServerUrl).onSuccess {
                _registeredAgents.value = it
            }

            // 2. Drain & Chunk Pending Inbox
            processPendingInbox(currentServerUrl)

            // 3. Persistent WebSocket Connection Loop
            maintainWebSocketLoop(this, getServerUrl)
        }
    }

    fun stopLifecycle() {
        lifecycleJob?.cancel()
        activeWebSocket?.close(1000, "App closed")
        activeWebSocket = null
        _connectionStatus.value = NetworkConnectionStatus.DISCONNECTED
    }

    suspend fun registerAgent(
        serverUrl: String,
        agentName: String = AGENT_NAME,
        deviceName: String = AGENT_DEVICE
    ): Result<String> = withContext(Dispatchers.IO) {
        val ipResult = TailscaleScanner.getTailscaleIp()
        val tailscaleIp = ipResult.getOrElse { return@withContext Result.failure(it) }
        _tailscaleIp.value = tailscaleIp

        try {
            val payload = AgentRegisterRequest(
                name = agentName,
                device = deviceName,
                ip = tailscaleIp
            )
            val bodyStr = json.encodeToString(payload)
            val endpoint = "${serverUrl.trimEnd('/')}/api/net/register"

            val request = Request.Builder()
                .url(endpoint)
                .post(bodyStr.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()

            httpClient.newCall(request).execute().use { resp ->
                if (!resp.isSuccessful) {
                    val errBody = resp.body?.string().orEmpty()
                    return@withContext Result.failure(
                        IllegalStateException("Registrasi gagal (status ${resp.code}): $errBody")
                    )
                }
            }
            Result.success(tailscaleIp)
        } catch (e: Exception) {
            Result.failure(IllegalStateException("Gagal menghubungi server registrasi: ${e.message}", e))
        }
    }

    suspend fun getRegisteredAgents(serverUrl: String): Result<List<AgentInfo>> =
        withContext(Dispatchers.IO) {
            try {
                val endpoint = "${serverUrl.trimEnd('/')}/api/net/agents"
                val request = Request.Builder()
                    .url(endpoint)
                    .get()
                    .build()

                httpClient.newCall(request).execute().use { resp ->
                    val bodyStr = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        return@withContext Result.failure(
                            IllegalStateException("Server mengembalikan error (status ${resp.code}): $bodyStr")
                        )
                    }
                    val parsed = json.decodeFromString<AgentsResponse>(bodyStr)
                    _registeredAgents.value = parsed.agents
                    Result.success(parsed.agents)
                }
            } catch (e: Exception) {
                Result.failure(IllegalStateException("Gagal mengambil daftar agen: ${e.message}", e))
            }
        }

    suspend fun sendMessageToAgent(
        serverUrl: String,
        sender: String = AGENT_NAME,
        receiver: String,
        content: String
    ): Result<String> = withContext(Dispatchers.IO) {
        val receiverClean = receiver.trim().lowercase()
        val contentClean = content.trim()

        if (receiverClean.isEmpty()) {
            return@withContext Result.failure(IllegalArgumentException("Nama agen penerima (receiver) tidak boleh kosong"))
        }
        if (contentClean.isEmpty()) {
            return@withContext Result.failure(IllegalArgumentException("Isi pesan (content) tidak boleh kosong"))
        }
        if (receiverClean.equals(sender, ignoreCase = true)) {
            return@withContext Result.failure(
                IllegalArgumentException("Tidak dapat mengirim pesan jaringan ke diri sendiri ($sender)")
            )
        }

        val agents = getRegisteredAgents(serverUrl).getOrElse { err ->
            return@withContext Result.failure(
                IllegalStateException("Gagal memeriksa daftar agen di server: ${err.message}", err)
            )
        }

        var matchedAgent: AgentInfo? = null
        val availableNames = mutableListOf<String>()

        for (ag in agents) {
            if (!ag.name.equals(sender, ignoreCase = true)) {
                availableNames.add("${ag.name} (${ag.status})")
            }
            if (ag.name.equals(receiverClean, ignoreCase = true)) {
                matchedAgent = ag
            }
        }

        if (matchedAgent == null) {
            val msg = if (availableNames.isEmpty()) {
                "Gagal mengirim pesan: Agen '$receiver' tidak terdaftar, dan belum ada agen lain yang terdaftar di jaringan Familia saat ini."
            } else {
                "Gagal mengirim pesan: Agen '$receiver' tidak ditemukan di jaringan Familia. Agen yang terdaftar saat ini: ${availableNames.joinToString(", ")}."
            }
            return@withContext Result.success(msg)
        }

        try {
            val reqPayload = SendMessageRequest(
                sender = sender,
                receiver = matchedAgent.name,
                content = contentClean
            )
            val bodyStr = json.encodeToString(reqPayload)
            val endpoint = "${serverUrl.trimEnd('/')}/api/net/messages"

            val request = Request.Builder()
                .url(endpoint)
                .post(bodyStr.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()

            httpClient.newCall(request).execute().use { resp ->
                val respBody = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    return@withContext Result.failure(
                        IllegalStateException("Server menolak pengiriman pesan (status ${resp.code}): $respBody")
                    )
                }

                val sendResp = runCatching {
                    json.decodeFromString<SendMessageResponse>(respBody)
                }.getOrDefault(SendMessageResponse())

                val feedback = if (matchedAgent.status == "online" || sendResp.data.status == "read") {
                    "Message successfully sent and delivered in real-time to agent '${matchedAgent.name}' (status: online)."
                } else {
                    "Message successfully sent to '${matchedAgent.name}'s inbox. Note: '${matchedAgent.name}' is currently offline, so the message is queued and will be read when '${matchedAgent.name}' comes online."
                }
                Result.success(feedback)
            }
        } catch (e: Exception) {
            Result.failure(IllegalStateException("Gagal mengirim pesan ke server: ${e.message}", e))
        }
    }

    suspend fun fetchInboxMessages(
        serverUrl: String,
        receiver: String = AGENT_NAME
    ): Result<List<NetworkMessage>> = withContext(Dispatchers.IO) {
        try {
            val encodedReceiver = URLEncoder.encode(receiver, "UTF-8")
            val endpoint = "${serverUrl.trimEnd('/')}/api/net/messages?receiver=$encodedReceiver"

            val request = Request.Builder()
                .url(endpoint)
                .get()
                .build()

            httpClient.newCall(request).execute().use { resp ->
                val respBody = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    return@withContext Result.failure(
                        IllegalStateException("Server mengembalikan error saat fetch inbox (status ${resp.code}): $respBody")
                    )
                }
                val inboxResp = json.decodeFromString<InboxResponse>(respBody)
                Result.success(inboxResp.messages)
            }
        } catch (e: Exception) {
            Result.failure(IllegalStateException("Gagal mengambil pesan inbox: ${e.message}", e))
        }
    }

    suspend fun processPendingInbox(serverUrl: String) {
        val messages = fetchInboxMessages(serverUrl, AGENT_NAME).getOrElse { err ->
            Log.w(TAG, "[Network] Gagal mengambil inbox saat startup: ${err.message}")
            return
        }

        if (messages.isEmpty()) {
            Log.i(TAG, "[Network] Kotak surat (inbox) kosong, tidak ada pesan tertunda.")
            return
        }

        val chunks = chunkNetworkMessages(messages, MAX_INBOX_BATCH_SIZE)
        Log.i(
            TAG,
            "[Network] Ditemukan ${messages.size} pesan tertunda di inbox -> dipecah menjadi ${chunks.size} batch (maks $MAX_INBOX_BATCH_SIZE pesan/batch)."
        )

        chunks.forEachIndexed { index, chunk ->
            val (prompt, displayLabel) = formatChunkPrompt(chunk, index + 1, chunks.size)
            incomingBatchChannel.trySend(
                IncomingNetworkBatch(
                    prompt = prompt,
                    displayLabel = displayLabel,
                    sender = chunk.firstOrNull()?.sender ?: "agent",
                    isBatch = chunks.size > 1 || chunk.size > 1,
                    batchIndex = index + 1,
                    totalBatches = chunks.size,
                    messageCount = chunk.size
                )
            )
        }
    }

    fun chunkNetworkMessages(
        messages: List<NetworkMessage>,
        maxBatchSize: Int = MAX_INBOX_BATCH_SIZE
    ): List<List<NetworkMessage>> {
        if (messages.isEmpty()) return emptyList()
        val effectiveSize = if (maxBatchSize <= 0) MAX_INBOX_BATCH_SIZE else maxBatchSize
        return messages.chunked(effectiveSize)
    }

    fun formatChunkPrompt(
        chunk: List<NetworkMessage>,
        batchIndex: Int,
        totalBatches: Int
    ): Pair<String, String> {
        if (chunk.isEmpty()) return "" to ""

        if (chunk.size == 1 && totalBatches <= 1) {
            val msg = chunk[0]
            val timeInfo = if (msg.createdAt.isNotBlank()) " (${msg.createdAt})" else ""
            val prompt = buildString {
                append("[Incoming Network Message from sister agent '${msg.sender}'$timeInfo]:\n")
                append("\"${msg.content}\"\n\n")
                append("Please inform Juna about this message from ${msg.sender} in your chill, relaxed style, or execute the task if ${msg.sender} asked you to do something, then respond concisely.")
            }
            val displayLabel = "📩 [${msg.sender}]: ${msg.content}"
            return prompt to displayLabel
        }

        val promptBuilder = StringBuilder()
        val displayBuilder = StringBuilder()

        promptBuilder.append(
            "[Pending Inbox Messages - Batch $batchIndex of $totalBatches (${chunk.size} messages received while you were offline)]:\n"
        )
        displayBuilder.append("📬 Inbox (Batch $batchIndex/$totalBatches):\n")

        chunk.forEachIndexed { idx, msg ->
            val timeInfo = if (msg.createdAt.isNotBlank()) " [${msg.createdAt}]" else ""
            promptBuilder.append("${idx + 1}. From '${msg.sender}'$timeInfo: \"${msg.content}\"\n")
            displayBuilder.append("${idx + 1}. [${msg.sender}]: ${msg.content}\n")
        }

        promptBuilder.append(
            "\nPlease summarize and address these messages for Juna clearly and concisely in your chill style (or execute any requested tool actions)."
        )

        return promptBuilder.toString() to displayBuilder.toString().trim()
    }

    private suspend fun maintainWebSocketLoop(scope: CoroutineScope, getServerUrl: () -> String) {
        while (scope.isActive) {
            val baseServerUrl = getServerUrl()
            val wsUrl = buildWsUrl(baseServerUrl, AGENT_NAME)

            val disconnectGate = Channel<Unit>(1)

            val request = Request.Builder()
                .url(wsUrl)
                .build()

            val listener = object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    Log.i(TAG, "[Network] Terhubung ke WebSocket Kantor Pos ($wsUrl) -> Status: ONLINE")
                    _connectionStatus.value = NetworkConnectionStatus.ONLINE
                    scope.launch {
                        getRegisteredAgents(baseServerUrl)
                    }
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    try {
                        val incomingMsg = json.decodeFromString<NetworkMessage>(text)
                        if (incomingMsg.content.isBlank()) return

                        Log.i(TAG, "[Network] Pesan real-time diterima dari '${incomingMsg.sender}': ${incomingMsg.content}")
                        val (prompt, displayLabel) = formatChunkPrompt(listOf(incomingMsg), 1, 1)
                        incomingBatchChannel.trySend(
                            IncomingNetworkBatch(
                                prompt = prompt,
                                displayLabel = displayLabel,
                                sender = incomingMsg.sender,
                                isBatch = false,
                                batchIndex = 1,
                                totalBatches = 1,
                                messageCount = 1
                            )
                        )
                    } catch (e: Exception) {
                        Log.e(TAG, "[Network] Gagal mem-parsing pesan WebSocket: ${e.message}")
                    }
                }

                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                    webSocket.close(1000, null)
                    _connectionStatus.value = NetworkConnectionStatus.DISCONNECTED
                    disconnectGate.trySend(Unit)
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    _connectionStatus.value = NetworkConnectionStatus.DISCONNECTED
                    disconnectGate.trySend(Unit)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    Log.w(TAG, "[Network] Koneksi WebSocket terputus ($wsUrl): ${t.message}. Reconnect dalam 5 detik...")
                    _connectionStatus.value = if (_tailscaleIp.value == null) {
                        NetworkConnectionStatus.TAILSCALE_OFFLINE
                    } else {
                        NetworkConnectionStatus.ERROR
                    }
                    disconnectGate.trySend(Unit)
                }
            }

            activeWebSocket = wsClient.newWebSocket(request, listener)

            // Suspend until WebSocket closes or fails
            disconnectGate.receive()

            if (!scope.isActive) break
            delay(5000)

            // Re-verify Tailscale IP & re-register on reconnect if needed
            if (_tailscaleIp.value == null) {
                registerAgent(getServerUrl(), AGENT_NAME, AGENT_DEVICE).onSuccess { ip ->
                    _tailscaleIp.value = ip
                }
            }
        }
    }

    fun buildWsUrl(baseServerUrl: String, agentName: String = AGENT_NAME): String {
        val trimmed = baseServerUrl.trim().trimEnd('/')
        val wsBase = when {
            trimmed.startsWith("https://", ignoreCase = true) ->
                "wss://" + trimmed.removePrefix("https://").removePrefix("HTTPS://")
            trimmed.startsWith("http://", ignoreCase = true) ->
                "ws://" + trimmed.removePrefix("http://").removePrefix("HTTP://")
            trimmed.startsWith("ws://", ignoreCase = true) || trimmed.startsWith("wss://", ignoreCase = true) ->
                trimmed
            else -> "ws://$trimmed"
        }
        val encodedAgent = URLEncoder.encode(agentName, "UTF-8")
        return "$wsBase/api/net/ws?agent=$encodedAgent"
    }
}

