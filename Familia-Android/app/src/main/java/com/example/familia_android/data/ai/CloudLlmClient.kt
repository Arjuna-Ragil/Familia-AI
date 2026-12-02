package com.example.familia_android.data.ai

import android.util.Log
import com.example.familia_android.data.model.CloudModelPreset
import com.example.familia_android.data.model.LlmProviders
import com.example.familia_android.data.model.Message
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

object CloudLlmClient {
    private const val TAG = "CloudLlmClient"

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    suspend fun complete(
        preset: CloudModelPreset,
        systemPrompt: String,
        chatHistory: List<Message>,
        userPrompt: String,
        imageBase64: String? = null
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val endpoint = preset.endpointUrl
            if (endpoint.isBlank() || !endpoint.startsWith("http")) {
                return@withContext Result.failure(IllegalArgumentException("Invalid Cloud API URL: $endpoint"))
            }

            val messagesArray = JSONArray()
            if (systemPrompt.isNotBlank()) {
                messagesArray.put(JSONObject().apply {
                    put("role", "system")
                    put("content", systemPrompt)
                })
            }

            val recentHistory = chatHistory
                .filter { it.role != "system" && !it.content.isNullOrBlank() }
                .takeLast(8)

            for (msg in recentHistory) {
                messagesArray.put(JSONObject().apply {
                    put("role", if (msg.role == "user") "user" else "assistant")
                    put("content", msg.content.orEmpty())
                })
            }

            messagesArray.put(JSONObject().apply {
                put("role", "user")
                if (!imageBase64.isNullOrBlank()) {
                    put("content", buildMultimodalContent(userPrompt, imageBase64))
                } else {
                    put("content", userPrompt)
                }
            })

            val bodyJson = JSONObject().apply {
                put("model", preset.modelName)
                put("messages", messagesArray)
                put("temperature", 0.7)
            }

            val requestBody = bodyJson.toString()
                .toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())

            val reqBuilder = Request.Builder()
                .url(endpoint)
                .post(requestBody)
                .addHeader("Content-Type", "application/json")

            if (preset.apiKey.isNotBlank()) {
                reqBuilder.addHeader("Authorization", "Bearer ${preset.apiKey.trim()}")
            }

            if (preset.provider == LlmProviders.OPENROUTER) {
                reqBuilder.addHeader("X-Title", "Familia Mobile")
            }

            val startTime = System.currentTimeMillis()
            httpClient.newCall(reqBuilder.build()).execute().use { response ->
                val respStr = response.body.string()
                if (!response.isSuccessful) {
                    val errorMsg = try {
                        val errJson = JSONObject(respStr)
                        errJson.optJSONObject("error")?.optString("message") ?: respStr
                    } catch (_: Exception) {
                        respStr
                    }
                    Log.e(TAG, "Cloud API error (${response.code}): $errorMsg")
                    return@withContext Result.failure(
                        IllegalStateException("Cloud API (${response.code}): $errorMsg")
                    )
                }

                val respJson = JSONObject(respStr)
                val choices = respJson.optJSONArray("choices")
                val firstChoice = choices?.optJSONObject(0)
                val content = firstChoice?.optJSONObject("message")?.optString("content")?.trim()

                if (content.isNullOrBlank()) {
                    return@withContext Result.failure(IllegalStateException("Cloud API returned empty content"))
                }

                val elapsed = System.currentTimeMillis() - startTime
                Log.i(TAG, "Cloud API (${preset.provider} / ${preset.modelName}) completed in ${elapsed}ms")
                Result.success(content)
            }
        } catch (e: Exception) {
            Log.e(TAG, "CloudLlmClient failure: ${e.message}", e)
            Result.failure(e)
        }
    }

    internal fun buildMultimodalContent(userPrompt: String, imageBase64DataUrl: String): JSONArray {
        return JSONArray().apply {
            put(JSONObject().apply {
                put("type", "text")
                put("text", userPrompt)
            })
            put(JSONObject().apply {
                put("type", "image_url")
                put("image_url", JSONObject().apply {
                    put("url", imageBase64DataUrl)
                })
            })
        }
    }
}
