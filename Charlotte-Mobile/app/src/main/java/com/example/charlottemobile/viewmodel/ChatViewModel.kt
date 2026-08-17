package com.example.charlottemobile.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.charlottemobile.data.repository.fetchLLM
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class ChatViewModel : ViewModel() {

    private val _response = MutableStateFlow("Waiting for input...")
    val response: StateFlow<String> = _response.asStateFlow()

    fun sendMessage(prompt: String) {
        if (prompt.isBlank()) return

        viewModelScope.launch {
            _response.value = "Charlotte is thinking..."

            try {
                val result = fetchLLM(prompt)
                _response.value = result
            } catch (e: Exception) {
                _response.value = "Error: ${e.message}"
            }
        }
    }
}