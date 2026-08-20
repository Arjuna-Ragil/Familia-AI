package com.example.charlottemobile.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.charlottemobile.data.repository.fetchLLM
import com.example.charlottemobile.data.repository.fetchTts
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import com.example.charlottemobile.data.model.Message
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import java.io.File

data class TtsData(val text: String, val wavUri: String)

class ChatViewModel(application: Application) : AndroidViewModel(application) {

    private val _response = MutableStateFlow("Waiting for input...")
    val response: StateFlow<String> = _response.asStateFlow()

    private val _chatHistory = MutableStateFlow<List<Message>>(
        listOf(
            Message(role = "system", content = "You are Charlotte. I am Juna. I will sometimes ask something, but don't respond too informational, keep your answers conversational. \n" +
                    "\t\tDon't be too rigid. You are caring, smart, kinda shy, but still wanna open up. you slightly like me.\n" +
                    "\t\tMax character is 200 and DO NOT use emojis, asterisks, or special formatting for each respond.")
        )
    )
    val chatHistory: StateFlow<List<Message>> = _chatHistory.asStateFlow()

    var ttsEnabled by mutableStateOf(true)

    private val _pendingTtsData = MutableStateFlow<TtsData?>(null)
    val pendingTtsData: StateFlow<TtsData?> = _pendingTtsData.asStateFlow()

    val models = listOf("Charlotte.vrm", "Charlotte-Home.vrm", "Charlotte-formal.vrm", "Charlotte-walk.vrm")
    var currentModelIndex by mutableStateOf(0)
    var isChangingModel by mutableStateOf(true) // True by default for app start
    var isInitialLoad by mutableStateOf(true)

    fun cycleModel() {
        if (!isChangingModel) {
            isChangingModel = true
            currentModelIndex = (currentModelIndex + 1) % models.size
        }
    }

    fun sendMessage(prompt: String) {
        if (prompt.isBlank()) return

        val userMessage = Message(role = "user", content = prompt)
        _chatHistory.value = _chatHistory.value + userMessage

        viewModelScope.launch {
            _response.value = "Charlotte is thinking..."
            
            try {
                val result = fetchLLM(_chatHistory.value)
                
                if (ttsEnabled) {
                    val audioDir = File(getApplication<Application>().filesDir, "tts_audio")
                    audioDir.mkdirs()
                    val success = fetchTts(result, audioDir)
                    
                    if (success) {
                        val uri = "https://appassets.androidplatform.net/audio/tts_output.wav?t=${System.currentTimeMillis()}"
                        _pendingTtsData.value = TtsData(text = result, wavUri = uri)
                    } else {
                        onTtsStarted(result) // Fallback if TTS download fails
                    }
                } else {
                    onTtsStarted(result)
                }
            } catch (e: Exception) {
                _response.value = "Error: ${e.message}"
            }
        }
    }

    fun onTtsStarted(text: String) {
        _response.value = text
        val assistantMessage = Message(role = "assistant", content = text)
        _chatHistory.value = _chatHistory.value + assistantMessage
        _pendingTtsData.value = null
    }
}