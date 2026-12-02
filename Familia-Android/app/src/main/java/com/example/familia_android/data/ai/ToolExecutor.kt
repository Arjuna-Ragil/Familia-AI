package com.example.familia_android.data.ai

import android.content.Context
import android.util.Log
import com.example.familia_android.data.memory.MemoryStore
import com.example.familia_android.data.model.SearxngResponse
import com.example.familia_android.data.model.Tool
import com.example.familia_android.data.model.ToolCall
import com.example.familia_android.data.network.FamiliaNetworkService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.Request
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

object ToolExecutor {

    private const val TAG = "ToolExecutor"
    private val MEMORY_TOOL_NAMES = setOf("save_memory", "read_memory", "update_memory", "remove_memory")
    private val json = Json { ignoreUnknownKeys = true }
    private var cachedToolsJson: String? = null
    private var cachedNonMemoryToolsJson: String? = null
    private var cachedToolsList: List<Tool> = emptyList()

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    /**
     * Initializes tools from the standard assets/tools.json file once at startup.
     */
    fun initialize(context: Context) {
        if (cachedToolsJson != null) return
        try {
            val content = context.assets.open("tools.json").bufferedReader().use { it.readText() }
            cachedToolsJson = content.trim()
            cachedToolsList = runCatching {
                json.decodeFromString<List<Tool>>(cachedToolsJson!!)
            }.getOrDefault(emptyList())
            val nonMemoryTools = cachedToolsList.filterNot { it.function.name in MEMORY_TOOL_NAMES }
            cachedNonMemoryToolsJson = json.encodeToString(nonMemoryTools)
            Log.i(TAG, "Loaded ${cachedToolsList.size} tools from assets/tools.json")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to load assets/tools.json: ${e.message}", e)
        }
    }

    fun getToolsJson(context: Context? = null, includeMemoryTools: Boolean = true): String {
        if (cachedToolsJson == null && context != null) {
            initialize(context)
        }
        return if (includeMemoryTools) {
            cachedToolsJson ?: "[]"
        } else {
            cachedNonMemoryToolsJson ?: "[]"
        }
    }

    fun getClaraTools(): List<Tool> = cachedToolsList

    suspend fun executeTool(
        toolCall: ToolCall,
        baseServerUrl: String,
        searchServerUrl: String,
        localMemoryEnabled: Boolean = true
    ): String = withContext(Dispatchers.IO) {
        val argsObj = runCatching {
            json.decodeFromString<JsonObject>(toolCall.function.arguments)
        }.getOrElse {
            return@withContext "Error parsing tool arguments: ${it.message}"
        }

        when (toolCall.function.name) {
            "send_message_to_agent" -> {
                val receiver = argsObj["receiver"]?.jsonPrimitive?.content.orEmpty()
                val content = argsObj["content"]?.jsonPrimitive?.content.orEmpty()

                val res = FamiliaNetworkService.sendP2PMessage(
                    receiver = receiver,
                    content = content
                )
                res.getOrElse { it.message ?: "Error sending P2P message" }
            }

            "check_agent_status" -> {
                val filterName = argsObj["agent_name"]?.jsonPrimitive?.content?.trim()
                val statuses = FamiliaNetworkService.checkPeersStatus(filterName)
                if (statuses.isEmpty()) {
                    if (filterName.isNullOrBlank()) {
                        "No paired peers configured yet."
                    } else {
                        "No paired peer found matching '$filterName'."
                    }
                } else {
                    statuses.joinToString("\n") { peer ->
                        if (peer.status == "online") {
                            "- ${peer.agentName} (${peer.deviceName}, ${peer.tailscaleIp}:${peer.port}): ONLINE (${peer.latencyMs}ms)"
                        } else {
                            "- ${peer.agentName} (${peer.deviceName}, ${peer.tailscaleIp}:${peer.port}): OFFLINE (${peer.error})"
                        }
                    }
                }
            }

            "save_memory", "read_memory", "update_memory", "remove_memory" -> {
                if (!localMemoryEnabled) {
                    "Local memory is disabled in Settings."
                } else {
                    when (toolCall.function.name) {
                        "save_memory" -> MemoryStore.saveMemory(
                            title = argsObj["title"]?.jsonPrimitive?.content.orEmpty(),
                            content = argsObj["content"]?.jsonPrimitive?.content.orEmpty()
                        )
                        "read_memory" -> MemoryStore.readMemory(
                            query = argsObj["query"]?.jsonPrimitive?.content.orEmpty()
                        )
                        "update_memory" -> MemoryStore.updateMemory(
                            title = argsObj["title"]?.jsonPrimitive?.content.orEmpty(),
                            content = argsObj["content"]?.jsonPrimitive?.content.orEmpty()
                        )
                        "remove_memory" -> MemoryStore.removeMemory(
                            title = argsObj["title"]?.jsonPrimitive?.content.orEmpty()
                        )
                        else -> "Unknown memory tool"
                    }
                }
            }

            "web_search" -> {
                val query = argsObj["query"]?.jsonPrimitive?.content.orEmpty()
                if (query.isBlank()) return@withContext "Error: empty search query"
                executeWebSearch(searchServerUrl, query)
            }

            else -> "Unknown tool called: ${toolCall.function.name}"
        }
    }

    private fun executeWebSearch(searchServerUrl: String, query: String): String {
        return try {
            val encoded = URLEncoder.encode(query, "UTF-8")
            val url = "${searchServerUrl.trimEnd('/')}/search?q=$encoded&format=json"
            val req = Request.Builder().url(url).get().build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    return "Error: search server returned status ${resp.code}"
                }
                val body = resp.body?.string().orEmpty()
                val searchData = json.decodeFromString<SearxngResponse>(body)
                val items = searchData.results.take(3)
                if (items.isEmpty()) {
                    return "Did not find any sources related to '$query'"
                }
                buildString {
                    append("Search result for '$query':\n\n")
                    items.forEachIndexed { idx, item ->
                        append("${idx + 1}. ${item.title}\nURL: ${item.url}\nDescription: ${item.content}\n\n")
                    }
                }
            }
        } catch (e: Exception) {
            "Error connecting to search server: ${e.message}"
        }
    }
}

