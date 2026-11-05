package com.example.charlottemobile.data.ai

import com.example.charlottemobile.data.model.SearxngResponse
import com.example.charlottemobile.data.model.Tool
import com.example.charlottemobile.data.model.ToolCall
import com.example.charlottemobile.data.model.ToolFunction
import com.example.charlottemobile.data.network.FamiliaNetworkService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

object ToolExecutor {

    private val json = Json { ignoreUnknownKeys = true }

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    /**
     * GBNF grammar for llama.cpp to constrain tool-calling JSON output on 1B/1.5B SLMs.
     */
    const val TOOL_CALL_GBNF_GRAMMAR = """
        root ::= tool-call | plain-text
        tool-call ::= "{" ws "\"tool\":" ws "\"" tool-name "\"," ws "\"arguments\":" ws args-obj ws "}"
        tool-name ::= "send_message_to_agent" | "save_memory" | "read_memory" | "web_search"
        args-obj ::= "{" ws "\"receiver\":" ws string "," ws "\"content\":" ws string ws "}" | "{" ws "\"title\":" ws string "," ws "\"content\":" ws string ws "}" | "{" ws "\"query\":" ws string ws "}"
        string ::= "\"" ([^"\\] | "\\" .)* "\""
        plain-text ::= [^{] .*
        ws ::= [ \t\n]*
    """

    fun getClaraTools(): List<Tool> = listOf(
        Tool(
            function = ToolFunction(
                name = "send_message_to_agent",
                description = "Send a message, instruction, note, or delegate a task to another agent registered in the Familia network (for example 'charlotte' on PC or 'cimol' on server). The system will dynamically verify whether the receiver is registered before sending.",
                parameters = buildJsonObject {
                    put("type", "object")
                    putJsonObject("properties") {
                        putJsonObject("receiver") {
                            put("type", "string")
                            put("description", "The name of the destination agent in lowercase (e.g., 'charlotte', 'cimol')")
                        }
                        putJsonObject("content") {
                            put("type", "string")
                            put("description", "The message content or task instruction to send to the agent")
                        }
                    }
                    putJsonArray("required") {
                        add(JsonPrimitive("receiver"))
                        add(JsonPrimitive("content"))
                    }
                }
            )
        ),
        Tool(
            function = ToolFunction(
                name = "save_memory",
                description = "Saves a new memory or note to shared Familia long-term storage.",
                parameters = buildJsonObject {
                    put("type", "object")
                    putJsonObject("properties") {
                        putJsonObject("title") {
                            put("type", "string")
                            put("description", "Title of the memory")
                        }
                        putJsonObject("content") {
                            put("type", "string")
                            put("description", "The contents to save")
                        }
                    }
                    putJsonArray("required") {
                        add(JsonPrimitive("title"))
                        add(JsonPrimitive("content"))
                    }
                }
            )
        ),
        Tool(
            function = ToolFunction(
                name = "read_memory",
                description = "Searches for a memory containing the query in the title and reads its contents.",
                parameters = buildJsonObject {
                    put("type", "object")
                    putJsonObject("properties") {
                        putJsonObject("query") {
                            put("type", "string")
                            put("description", "Search query to match against memory titles")
                        }
                    }
                    putJsonArray("required") {
                        add(JsonPrimitive("query"))
                    }
                }
            )
        ),
        Tool(
            function = ToolFunction(
                name = "update_memory",
                description = "Updates an existing memory file in shared Familia storage.",
                parameters = buildJsonObject {
                    put("type", "object")
                    putJsonObject("properties") {
                        putJsonObject("title") {
                            put("type", "string")
                            put("description", "Title of the existing memory to update")
                        }
                        putJsonObject("new_content") {
                            put("type", "string")
                            put("description", "The new content to write")
                        }
                        putJsonObject("mode") {
                            put("type", "string")
                            putJsonArray("enum") {
                                add(JsonPrimitive("overwrite"))
                                add(JsonPrimitive("append"))
                            }
                            put("description", "Whether to overwrite or append")
                        }
                    }
                    putJsonArray("required") {
                        add(JsonPrimitive("title"))
                        add(JsonPrimitive("new_content"))
                        add(JsonPrimitive("mode"))
                    }
                }
            )
        ),
        Tool(
            function = ToolFunction(
                name = "remove_memory",
                description = "Moves a memory to the trash.",
                parameters = buildJsonObject {
                    put("type", "object")
                    putJsonObject("properties") {
                        putJsonObject("title") {
                            put("type", "string")
                            put("description", "Title of the memory to remove")
                        }
                    }
                    putJsonArray("required") {
                        add(JsonPrimitive("title"))
                    }
                }
            )
        ),
        Tool(
            function = ToolFunction(
                name = "web_search",
                description = "Get the latest information from the web via SearXNG.",
                parameters = buildJsonObject {
                    put("type", "object")
                    putJsonObject("properties") {
                        putJsonObject("query") {
                            put("type", "string")
                            put("description", "Search query")
                        }
                    }
                    putJsonArray("required") {
                        add(JsonPrimitive("query"))
                    }
                }
            )
        )
    )

    suspend fun executeTool(
        toolCall: ToolCall,
        baseServerUrl: String,
        searchServerUrl: String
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

                val res = FamiliaNetworkService.sendMessageToAgent(
                    serverUrl = baseServerUrl,
                    sender = FamiliaNetworkService.AGENT_NAME,
                    receiver = receiver,
                    content = content
                )
                res.getOrElse { "Error sending message to agent: ${it.message}" }
            }

            "save_memory" -> postJsonToServer("$baseServerUrl/api/memory/save", toolCall.function.arguments, "Memory saved successfully: ")
            "read_memory" -> postJsonToServer("$baseServerUrl/api/memory/read", toolCall.function.arguments, "")
            "update_memory" -> postJsonToServer("$baseServerUrl/api/memory/update", toolCall.function.arguments, "Memory updated successfully: ")
            "remove_memory" -> postJsonToServer("$baseServerUrl/api/memory/delete", toolCall.function.arguments, "Memory removed successfully: ")

            "web_search" -> {
                val query = argsObj["query"]?.jsonPrimitive?.content.orEmpty()
                if (query.isBlank()) return@withContext "Error: empty search query"
                executeWebSearch(searchServerUrl, query)
            }

            else -> "Unknown tool called: ${toolCall.function.name}"
        }
    }

    private fun postJsonToServer(url: String, rawJson: String, prefix: String): String {
        return try {
            val req = Request.Builder()
                .url(url)
                .post(rawJson.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    "Server error (${resp.code}): $body"
                } else {
                    "$prefix$body"
                }
            }
        } catch (e: Exception) {
            "Error connecting to Familia server: ${e.message}"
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

