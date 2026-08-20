package com.example.charlottemobile.data.repository

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.io.FileOutputStream

suspend fun fetchTts(text: String, audioDir: File): Boolean {
    return withContext(Dispatchers.IO) {
        try {
            val remoteAudioUrl = "http://[IP_Address]/api/tts"
            
            val escapedText = text.replace("\"", "\\\"").replace("\n", " ")
            val jsonBody = """{"text": "$escapedText"}"""
            val requestBody = jsonBody.toRequestBody("application/json; charset=utf-8".toMediaTypeOrNull())
            
            val request = Request.Builder()
                .url(remoteAudioUrl)
                .post(requestBody)
                .build()
                
            val response = client.newCall(request).execute()
            
            if (response.isSuccessful && response.body != null) {
                audioDir.mkdirs()
                val outputFile = File(audioDir, "tts_output.wav")
                
                val inputStream = response.body!!.byteStream()
                val outputStream = FileOutputStream(outputFile)
                inputStream.copyTo(outputStream)
                outputStream.close()
                inputStream.close()
                
                android.util.Log.d("TTS_DEBUG", "Successfully downloaded TTS. File size: ${outputFile.length()} bytes")
                true
            } else {
                android.util.Log.e("TTS_DEBUG", "TTS request failed. HTTP Code: ${response.code}")
                false
            }
        } catch (e: Exception) {
            android.util.Log.e("TTS_DEBUG", "TTS download threw exception: ${e.message}", e)
            false
        }
    }
}
