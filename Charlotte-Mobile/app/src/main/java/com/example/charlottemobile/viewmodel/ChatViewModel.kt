package com.example.charlottemobile.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.charlottemobile.data.repository.fetchLLM
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import com.example.charlottemobile.data.model.Message

class ChatViewModel : ViewModel() {

    private val _response = MutableStateFlow("Waiting for input...")
    val response: StateFlow<String> = _response.asStateFlow()

    private val _chatHistory = MutableStateFlow<List<Message>>(emptyList())
    val chatHistory: StateFlow<List<Message>> = _chatHistory.asStateFlow()

    fun sendMessage(prompt: String) {
        if (prompt.isBlank()) return

        val userMessage = Message(role = "user", content = prompt)
        _chatHistory.value = _chatHistory.value + userMessage

        viewModelScope.launch {
            _response.value = "Charlotte is thinking..."
            
            try {
                val result = fetchLLM(_chatHistory.value)
                _response.value = result
                val assistantMessage = Message(role = "assistant", content = result)
                _chatHistory.value = _chatHistory.value + assistantMessage
            } catch (e: Exception) {
                _response.value = "Error: ${e.message}"
            }
        }
    }
}