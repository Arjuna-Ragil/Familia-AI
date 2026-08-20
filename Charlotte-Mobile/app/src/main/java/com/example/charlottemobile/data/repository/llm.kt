package com.example.charlottemobile.data.repository

import com.example.charlottemobile.data.model.LLMRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okio.IOException

import java.util.concurrent.TimeUnit

val client = OkHttpClient.Builder()
    .connectTimeout(120, TimeUnit.SECONDS)
    .readTimeout(120, TimeUnit.SECONDS)
    .writeTimeout(120, TimeUnit.SECONDS)
    .build()

suspend fun fetchLLM(chatHistory: List<com.example.charlottemobile.data.model.Message>): String{
    return withContext(Dispatchers.IO){
        val reqMessage = LLMRequest(
            model = "gemma-4-E4B", 
            messages = chatHistory
        )
        val jsonBody = Json.encodeToString(reqMessage)
        val body = jsonBody.toRequestBody("application/json; charset=utf-8".toMediaType())

        val request = Request.Builder()
            .url("http://[IP_Address]/v1/chat/completions") //Dont forget to change ip, DONT EXPOSE
            .post(body)
            .build()

        try {
            val response = client.newCall(request).execute()
            if (response.isSuccessful){
                val responseBody = response.body?.string() ?: return@withContext "Empty Response"
                
                return@withContext try {
                    val jsonParser = Json { ignoreUnknownKeys = true }
                    val llmResponse = jsonParser.decodeFromString<com.example.charlottemobile.data.model.LLMResponse>(responseBody)
                    llmResponse.choices.firstOrNull()?.message?.content ?: "No content in response"
                } catch (e: Exception) {
                    "Parse error: ${e.message}"
                }
            } else {
                return@withContext "Error: ${response.code}"
            }
        } catch (e: IOException){
            return@withContext "Network Error: ${e.message}"
        }
    }
}