package com.example.familia_android.data.repository

import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.io.FileOutputStream

suspend fun fetchTts(
    text: String,
    audioDir: File,
    baseServerUrl: String = "http://100.111.195.90:8089",
    sid: Int = 0
): File? = withContext(Dispatchers.IO) {
    try {
        val remoteAudioUrl = "${baseServerUrl.trimEnd('/')}/api/tts"

        val jsonObj = buildJsonObject {
            put("text", text.replace("\n", " ").trim())
            put("sid", sid)
        }
        val jsonBody = Json.encodeToString(jsonObj)
        val requestBody = jsonBody.toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())

        val request = Request.Builder()
            .url(remoteAudioUrl)
            .post(requestBody)
            .build()

        client.newCall(request).execute().use { response ->
            if (response.isSuccessful && response.body != null) {
                if (!audioDir.exists()) audioDir.mkdirs()
                val outputFile = File(audioDir, "tts_output_${System.currentTimeMillis()}.wav")

                // Clean up older cached wav files
                audioDir.listFiles()?.forEach { old ->
                    if (old.name.startsWith("tts_output_")) {
                        runCatching { old.delete() }
                    }
                }

                response.body!!.byteStream().use { inputStream ->
                    FileOutputStream(outputFile).use { outputStream ->
                        inputStream.copyTo(outputStream)
                    }
                }

                Log.d("TTS_DEBUG", "Successfully downloaded TTS (${outputFile.length()} bytes)")
                return@withContext outputFile
            } else {
                Log.e("TTS_DEBUG", "TTS request failed. HTTP Code: ${response.code}")
                return@withContext null
            }
        }
    } catch (e: Exception) {
        Log.e("TTS_DEBUG", "TTS download threw exception: ${e.message}", e)
        return@withContext null
    }
}
