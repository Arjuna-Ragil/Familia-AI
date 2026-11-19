package com.example.charlottemobile.data.repository

import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

object SttClient {
    private const val TAG = "SttClient"

    suspend fun transcribeAudio(
        baseServerUrl: String,
        wavBytes: ByteArray
    ): String? = withContext(Dispatchers.IO) {
        if (wavBytes.isEmpty()) return@withContext null

        val endpoints = listOf(
            "${baseServerUrl.trimEnd('/')}/api/stt",
            "${baseServerUrl.trimEnd('/')}/v1/audio/transcriptions"
        )

        val requestBody = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart(
                "audio",
                "speech.wav",
                wavBytes.toRequestBody("audio/wav".toMediaTypeOrNull())
            )
            .build()

        for (endpoint in endpoints) {
            try {
                val request = Request.Builder()
                    .url(endpoint)
                    .post(requestBody)
                    .build()

                client.newCall(request).execute().use { response ->
                    val body = response.body
                    if (response.isSuccessful && body != null) {
                        val bodyString = body.string()
                        Log.d(TAG, "STT response from $endpoint: $bodyString")
                        val json = JSONObject(bodyString)
                        val text = json.optString("text", "").trim()
                        if (text.isNotBlank()) {
                            return@withContext text
                        }
                    } else {
                        Log.w(TAG, "STT request to $endpoint failed with code ${response.code}")
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed calling STT endpoint $endpoint: ${e.message}")
            }
        }
        null
    }
}
