package com.example.charlottemobile.data.local

import android.content.Context
import android.content.SharedPreferences

class AppPreferences(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("clara_familia_prefs", Context.MODE_PRIVATE)

    var baseServerUrl: String
        get() = prefs.getString(KEY_BASE_SERVER_URL, DEFAULT_BASE_SERVER_URL) ?: DEFAULT_BASE_SERVER_URL
        set(value) = prefs.edit().putString(KEY_BASE_SERVER_URL, value.trim().trimEnd('/')).apply()

    var searchServerUrl: String
        get() = prefs.getString(KEY_SEARCH_SERVER_URL, DEFAULT_SEARCH_SERVER_URL) ?: DEFAULT_SEARCH_SERVER_URL
        set(value) = prefs.edit().putString(KEY_SEARCH_SERVER_URL, value.trim().trimEnd('/')).apply()

    var llmServerUrl: String
        get() = prefs.getString(KEY_LLM_SERVER_URL, DEFAULT_LLM_SERVER_URL) ?: DEFAULT_LLM_SERVER_URL
        set(value) = prefs.edit().putString(KEY_LLM_SERVER_URL, value.trim()).apply()

    var selected3dModel: String
        get() = prefs.getString(KEY_SELECTED_3D_MODEL, DEFAULT_3D_MODEL) ?: DEFAULT_3D_MODEL
        set(value) = prefs.edit().putString(KEY_SELECTED_3D_MODEL, value).apply()

    var selectedGgufPath: String
        get() = prefs.getString(KEY_SELECTED_GGUF_PATH, "") ?: ""
        set(value) = prefs.edit().putString(KEY_SELECTED_GGUF_PATH, value).apply()

    var ttsEnabled: Boolean
        get() = prefs.getBoolean(KEY_TTS_ENABLED, true)
        set(value) = prefs.edit().putBoolean(KEY_TTS_ENABLED, value).apply()

    var ttsSid: Int
        get() = prefs.getInt(KEY_TTS_SID, DEFAULT_TTS_SID)
        set(value) = prefs.edit().putInt(KEY_TTS_SID, value).apply()

    fun getSidForModel(modelId: String): Int {
        val key = "tts_sid_${modelId.replace(Regex("[^a-zA-Z0-9_-]"), "_")}"
        return prefs.getInt(key, ttsSid)
    }

    fun setSidForModel(modelId: String, sid: Int) {
        val key = "tts_sid_${modelId.replace(Regex("[^a-zA-Z0-9_-]"), "_")}"
        prefs.edit().putInt(key, sid).apply()
        ttsSid = sid
    }

    companion object {
        private const val KEY_BASE_SERVER_URL = "base_server_url"
        private const val KEY_SEARCH_SERVER_URL = "search_server_url"
        private const val KEY_LLM_SERVER_URL = "llm_server_url"
        private const val KEY_SELECTED_3D_MODEL = "selected_3d_model"
        private const val KEY_SELECTED_GGUF_PATH = "selected_gguf_path"
        private const val KEY_TTS_ENABLED = "tts_enabled"
        private const val KEY_TTS_SID = "tts_sid"

        // Default Familia Server URL on Tailscale port 8089
        const val DEFAULT_BASE_SERVER_URL = "http://100.111.195.90:8089"
        const val DEFAULT_SEARCH_SERVER_URL = "http://100.111.195.90:8090"
        const val DEFAULT_LLM_SERVER_URL = "http://100.111.195.90:8080/v1/chat/completions"
        const val DEFAULT_3D_MODEL = "asset:Charlotte.vrm"
        const val DEFAULT_TTS_SID = 0
    }
}

