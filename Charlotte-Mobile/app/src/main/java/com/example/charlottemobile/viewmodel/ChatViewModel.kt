package com.example.charlottemobile.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.charlottemobile.data.repository.fetchLLM
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import com.example.charlottemobile.data.model.Message
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

class ChatViewModel : ViewModel() {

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

    private val _pendingTtsText = MutableStateFlow<String?>(null)
    val pendingTtsText: StateFlow<String?> = _pendingTtsText.asStateFlow()

    fun sendMessage(prompt: String) {
        if (prompt.isBlank()) return

        val userMessage = Message(role = "user", content = prompt)
        _chatHistory.value = _chatHistory.value + userMessage

        viewModelScope.launch {
            _response.value = "Charlotte is thinking..."
            
            try {
                val result = fetchLLM(_chatHistory.value)
                
                if (ttsEnabled) {
                    _pendingTtsText.value = result // Tell UI to trigger TTS, don't show text yet
                } else {
                    _response.value = result
                    val assistantMessage = Message(role = "assistant", content = result)
                    _chatHistory.value = _chatHistory.value + assistantMessage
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
        _pendingTtsText.value = null
    }
}