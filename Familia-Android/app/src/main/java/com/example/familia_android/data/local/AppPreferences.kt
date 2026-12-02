package com.example.familia_android.data.local

import android.content.Context
import android.content.SharedPreferences
import com.example.familia_android.data.model.CharacterPersona
import com.example.familia_android.data.model.CloudModelPreset
import com.example.familia_android.data.model.LlmRunnerMode
import kotlinx.serialization.json.Json

enum class AvatarRenderMode {
    VRM_3D,
    IMAGE_2D
}

class AppPreferences(context: Context) {
    private val jsonFormat = Json { ignoreUnknownKeys = true }
    private val prefs: SharedPreferences =
        context.getSharedPreferences("clara_familia_prefs", Context.MODE_PRIVATE)

    var baseServerUrl: String
        get() = prefs.getString(KEY_BASE_SERVER_URL, DEFAULT_BASE_SERVER_URL) ?: DEFAULT_BASE_SERVER_URL
        set(value) = prefs.edit().putString(KEY_BASE_SERVER_URL, value.trim().trimEnd('/')).apply()

    var p2pPort: Int
        get() = prefs.getInt(KEY_P2P_PORT, DEFAULT_P2P_PORT)
        set(value) = prefs.edit().putInt(KEY_P2P_PORT, value.coerceIn(1024, 65535)).apply()

    var searchServerUrl: String
        get() = prefs.getString(KEY_SEARCH_SERVER_URL, DEFAULT_SEARCH_SERVER_URL) ?: DEFAULT_SEARCH_SERVER_URL
        set(value) = prefs.edit().putString(KEY_SEARCH_SERVER_URL, value.trim().trimEnd('/')).apply()

    var llmServerUrl: String
        get() = prefs.getString(KEY_LLM_SERVER_URL, DEFAULT_LLM_SERVER_URL) ?: DEFAULT_LLM_SERVER_URL
        set(value) = prefs.edit().putString(KEY_LLM_SERVER_URL, value.trim()).apply()

    var selected3dModel: String
        get() = prefs.getString(KEY_SELECTED_3D_MODEL, DEFAULT_3D_MODEL) ?: DEFAULT_3D_MODEL
        set(value) = prefs.edit().putString(KEY_SELECTED_3D_MODEL, value).apply()

    var avatarRenderMode: AvatarRenderMode
        get() = try {
            val raw = prefs.getString(KEY_AVATAR_RENDER_MODE, AvatarRenderMode.VRM_3D.name)
            AvatarRenderMode.valueOf(raw ?: AvatarRenderMode.VRM_3D.name)
        } catch (_: Exception) {
            AvatarRenderMode.VRM_3D
        }
        set(value) = prefs.edit().putString(KEY_AVATAR_RENDER_MODE, value.name).apply()

    var selected2dImage: String
        get() = prefs.getString(KEY_SELECTED_2D_IMAGE, DEFAULT_2D_IMAGE) ?: DEFAULT_2D_IMAGE
        set(value) = prefs.edit().putString(KEY_SELECTED_2D_IMAGE, value).apply()

    var pngIdleBrightness: Float
        get() = prefs.getFloat(KEY_PNG_IDLE_BRIGHTNESS, DEFAULT_PNG_IDLE_BRIGHTNESS).coerceIn(0.1f, 1.0f)
        set(value) = prefs.edit().putFloat(KEY_PNG_IDLE_BRIGHTNESS, value.coerceIn(0.1f, 1.0f)).apply()

    var selectedGgufPath: String
        get() = prefs.getString(KEY_SELECTED_GGUF_PATH, "") ?: ""
        set(value) = prefs.edit().putString(KEY_SELECTED_GGUF_PATH, value).apply()

    var llmRunnerMode: LlmRunnerMode
        get() = try {
            val raw = prefs.getString(KEY_LLM_RUNNER_MODE, LlmRunnerMode.LOCAL.name)
            LlmRunnerMode.valueOf(raw ?: LlmRunnerMode.LOCAL.name)
        } catch (_: Exception) {
            LlmRunnerMode.LOCAL
        }
        set(value) = prefs.edit().putString(KEY_LLM_RUNNER_MODE, value.name).apply()

    var activeCloudPresetId: String
        get() = prefs.getString(KEY_ACTIVE_CLOUD_PRESET_ID, "") ?: ""
        set(value) = prefs.edit().putString(KEY_ACTIVE_CLOUD_PRESET_ID, value).apply()

    fun loadCloudPresets(): List<CloudModelPreset> {
        val raw = prefs.getString(KEY_CLOUD_PRESETS, null) ?: return emptyList()
        return try {
            jsonFormat.decodeFromString<List<CloudModelPreset>>(raw)
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun saveCloudPresets(presets: List<CloudModelPreset>) {
        val raw = jsonFormat.encodeToString(presets)
        prefs.edit().putString(KEY_CLOUD_PRESETS, raw).apply()
    }

    var ttsEnabled: Boolean
        get() = prefs.getBoolean(KEY_TTS_ENABLED, true)
        set(value) = prefs.edit().putBoolean(KEY_TTS_ENABLED, value).apply()

    var ttsVolume: Float
        get() = prefs.getFloat(KEY_TTS_VOLUME, 1.0f)
        set(value) = prefs.edit().putFloat(KEY_TTS_VOLUME, value).apply()

    var voicePitch: Int
        get() = prefs.getInt(KEY_VOICE_PITCH, 100)
        set(value) = prefs.edit().putInt(KEY_VOICE_PITCH, value).apply()

    var ttsSid: Int
        get() = prefs.getInt(KEY_TTS_SID, DEFAULT_TTS_SID)
        set(value) = prefs.edit().putInt(KEY_TTS_SID, value).apply()

    var wakeWordEnabled: Boolean
        get() = prefs.getBoolean(KEY_WAKE_WORD_ENABLED, false)
        set(value) = prefs.edit().putBoolean(KEY_WAKE_WORD_ENABLED, value).apply()

    var customWakeWord: String
        get() = prefs.getString(KEY_CUSTOM_WAKE_WORD, "") ?: ""
        set(value) = prefs.edit().putString(KEY_CUSTOM_WAKE_WORD, value.trim()).apply()

    var wakeWordSensitivity: Float
        get() = prefs.getFloat(KEY_WAKE_WORD_SENSITIVITY, 0.85f)
        set(value) = prefs.edit().putFloat(KEY_WAKE_WORD_SENSITIVITY, value).apply()

    var enableLocalMemory: Boolean
        get() = prefs.getBoolean(KEY_ENABLE_LOCAL_MEMORY, true)
        set(value) = prefs.edit().putBoolean(KEY_ENABLE_LOCAL_MEMORY, value).apply()

    var autoSummarizeBackground: Boolean
        get() = prefs.getBoolean(KEY_AUTO_SUMMARIZE_BACKGROUND, false)
        set(value) = prefs.edit().putBoolean(KEY_AUTO_SUMMARIZE_BACKGROUND, value).apply()

    fun getEffectiveWakeWord(characterName: String): String {
        val custom = customWakeWord.trim().lowercase()
        return if (custom.isNotBlank()) custom else characterName.trim().lowercase()
    }

    fun getSidForModel(modelId: String): Int {
        val key = "tts_sid_${modelId.replace(Regex("[^a-zA-Z0-9_-]"), "_")}"
        return prefs.getInt(key, ttsSid)
    }

    fun setSidForModel(modelId: String, sid: Int) {
        val key = "tts_sid_${modelId.replace(Regex("[^a-zA-Z0-9_-]"), "_")}"
        prefs.edit().putInt(key, sid).apply()
        ttsSid = sid
    }

    fun loadPersona(): CharacterPersona {
        return CharacterPersona(
            characterName = prefs.getString(KEY_PERSONA_CHAR_NAME, "Familia") ?: "Familia",
            userName = prefs.getString(KEY_PERSONA_USER_NAME, "User") ?: "User",
            personality = prefs.getString(
                KEY_PERSONA_PERSONALITY,
                "Chill, relaxed, calm, and easygoing. Speaks naturally and casually without being overly energetic, stiff, or robotic."
            ) ?: "Chill, relaxed, calm, and easygoing. Speaks naturally and casually without being overly energetic, stiff, or robotic.",
            visualAppearance = prefs.getString(
                KEY_PERSONA_APPEARANCE,
                "Dark hair, casual black hoodie."
            ) ?: "Dark hair, casual black hoodie.",
            roleRelationship = prefs.getString(
                KEY_PERSONA_ROLE,
                "Help and assist in day-to-day activities, studying, or general tasks."
            ) ?: "Help and assist in day-to-day activities, studying, or general tasks.",
            additionalGuidelines = prefs.getString(
                KEY_PERSONA_GUIDELINES,
                "Always speak in English in the chat conversation"
            ) ?: "Always speak in English in the chat conversation"
        )
    }

    fun savePersona(persona: CharacterPersona) {
        prefs.edit()
            .putString(KEY_PERSONA_CHAR_NAME, persona.characterName.trim())
            .putString(KEY_PERSONA_USER_NAME, persona.userName.trim())
            .putString(KEY_PERSONA_PERSONALITY, persona.personality.trim())
            .putString(KEY_PERSONA_APPEARANCE, persona.visualAppearance.trim())
            .putString(KEY_PERSONA_ROLE, persona.roleRelationship.trim())
            .putString(KEY_PERSONA_GUIDELINES, persona.additionalGuidelines.trim())
            .apply()
    }

    companion object {
        private const val KEY_BASE_SERVER_URL = "base_server_url"
        private const val KEY_P2P_PORT = "p2p_port"
        private const val KEY_SEARCH_SERVER_URL = "search_server_url"
        private const val KEY_LLM_SERVER_URL = "llm_server_url"
        private const val KEY_SELECTED_3D_MODEL = "selected_3d_model"
        private const val KEY_AVATAR_RENDER_MODE = "avatar_render_mode"
        private const val KEY_SELECTED_2D_IMAGE = "selected_2d_image"
        private const val KEY_PNG_IDLE_BRIGHTNESS = "png_idle_brightness"
        private const val KEY_SELECTED_GGUF_PATH = "selected_gguf_path"
        private const val KEY_LLM_RUNNER_MODE = "llm_runner_mode"
        private const val KEY_ACTIVE_CLOUD_PRESET_ID = "active_cloud_preset_id"
        private const val KEY_CLOUD_PRESETS = "cloud_presets"
        private const val KEY_TTS_ENABLED = "tts_enabled"
        private const val KEY_TTS_VOLUME = "tts_volume"
        private const val KEY_VOICE_PITCH = "voice_pitch"
        private const val KEY_TTS_SID = "tts_sid"
        private const val KEY_WAKE_WORD_ENABLED = "wake_word_enabled"
        private const val KEY_CUSTOM_WAKE_WORD = "custom_wake_word"
        private const val KEY_WAKE_WORD_SENSITIVITY = "wake_word_sensitivity"
        private const val KEY_ENABLE_LOCAL_MEMORY = "enable_local_memory"
        private const val KEY_AUTO_SUMMARIZE_BACKGROUND = "auto_summarize_background"

        private const val KEY_PERSONA_CHAR_NAME = "persona_char_name"
        private const val KEY_PERSONA_USER_NAME = "persona_user_name"
        private const val KEY_PERSONA_PERSONALITY = "persona_personality"
        private const val KEY_PERSONA_APPEARANCE = "persona_appearance"
        private const val KEY_PERSONA_ROLE = "persona_role"
        private const val KEY_PERSONA_GUIDELINES = "persona_guidelines"

        // Default Familia Server URL on Tailscale port 8089
        const val DEFAULT_BASE_SERVER_URL = "http://100.111.195.90:8089"
        const val DEFAULT_SEARCH_SERVER_URL = "http://100.111.195.90:8090"
        const val DEFAULT_LLM_SERVER_URL = "http://100.111.195.90:8080/v1/chat/completions"
        const val DEFAULT_3D_MODEL = "asset:default.vrm"
        const val DEFAULT_2D_IMAGE = "asset:default.png"
        const val DEFAULT_PNG_IDLE_BRIGHTNESS = 0.45f
        const val DEFAULT_TTS_SID = 0
        const val DEFAULT_P2P_PORT = 47777
    }
}

