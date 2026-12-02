package com.example.familia_android.data.memory

import android.util.Log
import com.example.familia_android.data.ai.LlamaEngine
import com.example.familia_android.data.local.AppPreferences
import com.example.familia_android.data.model.CloudModelPreset
import com.example.familia_android.data.model.LlmRunnerMode
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Serializable
data class PendingExchange(
    val user: String,
    val assistant: String,
    val timestamp: Long
)

@Serializable
data class PendingSession(
    val sessionId: String,
    val createdAt: Long,
    val turns: List<PendingExchange> = emptyList()
)

data class DistillationOutput(
    val dailyNote: String = "",
    val topicUpdates: Map<String, String> = emptyMap(),
    val profileContent: String = ""
)

object MemoryService {

    private const val TAG = "MemoryService"
    private const val LAUNCH_DELAY_MS = 8_000L
    private const val LOCAL_MODEL_READY_DELAY_MS = 5_000L
    private const val IDLE_DISTILL_DELAY_MS = 20_000L
    private const val USER_CHAT_COOLDOWN_MS = 25_000L
    private const val MIN_TURNS_FOR_DISTILL = 2
    private const val MIN_USER_CHARS_FOR_DISTILL = 40

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = true
    }
    private val random = SecureRandom()
    private val sessionLock = Any()
    private val distillMutex = Mutex()

    private var scope: CoroutineScope? = null
    private var prefs: AppPreferences? = null
    private var isBusyProvider: () -> Boolean = { false }
    private var runnerModeProvider: () -> LlmRunnerMode = { LlmRunnerMode.LOCAL }
    private var cloudPresetProvider: () -> CloudModelPreset? = { null }

    @Volatile
    private var activeSessionFileName: String? = null
    private var activeSession: PendingSession? = null

    @Volatile
    private var isUserTyping: Boolean = false

    @Volatile
    private var lastUserChatAtMs: Long = 0L

    private var launchTriggerJob: Job? = null
    private var localReadyTriggerJob: Job? = null
    private var idleTriggerJob: Job? = null
    private var activeDistillJob: Job? = null

    private val _snapshot = MutableStateFlow(MemorySnapshot())
    val snapshot: StateFlow<MemorySnapshot> = _snapshot.asStateFlow()

    private val _isDistilling = MutableStateFlow(false)
    val isDistilling: StateFlow<Boolean> = _isDistilling.asStateFlow()

    private val _lastDistillError = MutableStateFlow<String?>(null)
    val lastDistillError: StateFlow<String?> = _lastDistillError.asStateFlow()

    fun initialize(
        scope: CoroutineScope,
        prefs: AppPreferences,
        isBusyProvider: () -> Boolean,
        runnerModeProvider: () -> LlmRunnerMode,
        cloudPresetProvider: () -> CloudModelPreset?
    ) {
        this.scope = scope
        this.prefs = prefs
        this.isBusyProvider = isBusyProvider
        this.runnerModeProvider = runnerModeProvider
        this.cloudPresetProvider = cloudPresetProvider
        refreshSnapshot()
    }

    fun refreshSnapshot() {
        val repo = MemoryStore.repo() ?: return
        _snapshot.value = repo.getSnapshot()
    }

    fun setUserTyping(typing: Boolean) {
        isUserTyping = typing
        if (typing) {
            idleTriggerJob?.cancel()
        }
    }

    fun notifyUserActivity() {
        lastUserChatAtMs = System.currentTimeMillis()
    }

    fun interruptBackgroundWork() {
        lastUserChatAtMs = System.currentTimeMillis()
        idleTriggerJob?.cancel()
        localReadyTriggerJob?.cancel()
        launchTriggerJob?.cancel()
        if (activeDistillJob?.isActive == true) {
            Log.i(TAG, "Interrupting background distillation in favor of user chat")
            activeDistillJob?.cancel()
            LlamaEngine.interruptBackgroundWork()
        }
    }

    fun scheduleLaunchDistill() {
        val appScope = scope ?: return
        launchTriggerJob?.cancel()
        launchTriggerJob = appScope.launch(Dispatchers.IO) {
            delay(LAUNCH_DELAY_MS)
            if (isActive && canAutoDistill()) {
                runDistillation(includeActive = false, ignoreCooldown = false)
            }
        }
    }

    fun notifyLocalModelReady() {
        val appScope = scope ?: return
        localReadyTriggerJob?.cancel()
        localReadyTriggerJob = appScope.launch(Dispatchers.IO) {
            delay(LOCAL_MODEL_READY_DELAY_MS)
            if (isActive && canAutoDistill()) {
                runDistillation(includeActive = false, ignoreCooldown = false)
            }
        }
    }

    fun scheduleIdleDistill() {
        val appScope = scope ?: return
        idleTriggerJob?.cancel()
        if (!canAutoDistill()) return
        idleTriggerJob = appScope.launch(Dispatchers.IO) {
            delay(IDLE_DISTILL_DELAY_MS)
            if (isActive && canAutoDistill()) {
                runDistillation(includeActive = false, ignoreCooldown = false)
            }
        }
    }

    fun distillPendingNow(onComplete: (String) -> Unit = {}) {
        val appScope = scope ?: return
        val localPrefs = prefs ?: return
        if (!localPrefs.enableLocalMemory) {
            onComplete("Enable Local Memory terlebih dahulu.")
            return
        }
        if (isBusyProvider()) {
            onComplete("Tunggu AI selesai merespons atau suara selesai diproses.")
            return
        }

        rotateActiveSession()
        activeDistillJob?.cancel()
        activeDistillJob = appScope.launch(Dispatchers.IO) {
            val summary = runDistillation(includeActive = true, ignoreCooldown = true)
            onComplete(summary)
        }
    }

    fun rotateActiveSession() {
        synchronized(sessionLock) {
            activeSessionFileName = null
            activeSession = null
        }
    }

    fun recordTurn(
        userPrompt: String,
        assistantResponse: String,
        hasImageAttachment: Boolean = false
    ) {
        val localPrefs = prefs ?: return
        if (!localPrefs.enableLocalMemory || !localPrefs.autoSummarizeBackground) return
        val repo = MemoryStore.repo() ?: return

        val compactUser = sanitizeTurnText(
            raw = userPrompt,
            hasImageAttachment = hasImageAttachment
        )
        val compactAssistant = sanitizeTurnText(assistantResponse, hasImageAttachment = false)
        if (compactUser.isBlank() && compactAssistant.isBlank()) return

        synchronized(sessionLock) {
            val now = System.currentTimeMillis()
            val fileName = activeSessionFileName ?: generateSessionFileName(now).also {
                activeSessionFileName = it
            }
            val current = activeSession ?: PendingSession(
                sessionId = fileName.removeSuffix(".json"),
                createdAt = now,
                turns = emptyList()
            )
            val updated = current.copy(
                turns = current.turns + PendingExchange(
                    user = compactUser,
                    assistant = compactAssistant,
                    timestamp = now
                )
            )
            activeSession = updated
            val target = File(repo.pendingDir, fileName)
            repo.atomicWriteText(target, json.encodeToString(updated))
        }
        refreshSnapshot()
    }

    fun sanitizeTurnText(raw: String, hasImageAttachment: Boolean): String {
        val trimmed = raw.trim()
            .replace(Regex("""\[Attached Document:[^\]]*\][\s\S]*?(?=\n\n|$)"""), "[Attached Document]")
        val base = if (trimmed.length > 1500) {
            trimmed.take(1500) + "... [truncated]"
        } else {
            trimmed
        }
        return if (hasImageAttachment && !base.contains("[Attached Image")) {
            "[Attached Image] $base".trim()
        } else {
            base
        }
    }

    fun shouldSkipShortSession(session: PendingSession): Boolean {
        if (session.turns.size < MIN_TURNS_FOR_DISTILL) return true
        val totalUserChars = session.turns.sumOf { it.user.trim().length }
        return totalUserChars < MIN_USER_CHARS_FOR_DISTILL
    }

    fun parseDistillationOutput(raw: String): DistillationOutput? {
        val cleaned = raw
            .replace(Regex("(?is)<think>.*?</think>"), "")
            .replace(Regex("(?is)<\\|thought\\|>.*?<\\|thought\\|>"), "")
            .trim()

        val startIdx = cleaned.indexOf('{')
        val endIdx = cleaned.lastIndexOf('}')
        if (startIdx < 0 || endIdx <= startIdx) return null
        val jsonSlice = cleaned.substring(startIdx, endIdx + 1)

        return runCatching {
            val root = json.decodeFromString<JsonObject>(jsonSlice)
            val dailyNote = root["daily_note"]?.jsonPrimitive?.content?.trim().orEmpty()
            val profileContent = root["profile_content"]?.jsonPrimitive?.content?.trim().orEmpty()
            val topicUpdates = mutableMapOf<String, String>()
            val topicsObj = runCatching { root["topic_updates"]?.jsonObject }.getOrNull()
            topicsObj?.forEach { (key, element) ->
                val text = runCatching { element.jsonPrimitive.content.trim() }.getOrDefault("")
                if (key.isNotBlank() && text.isNotBlank()) {
                    topicUpdates[key] = text
                }
            }
            DistillationOutput(
                dailyNote = dailyNote,
                topicUpdates = topicUpdates,
                profileContent = profileContent
            )
        }.getOrNull()
    }

    private fun canAutoDistill(): Boolean {
        val localPrefs = prefs ?: return false
        return localPrefs.enableLocalMemory && localPrefs.autoSummarizeBackground
    }

    private fun isUserCurrentlyBusy(ignoreCooldown: Boolean): Boolean {
        if (isUserTyping || isBusyProvider()) return true
        if (!ignoreCooldown && (System.currentTimeMillis() - lastUserChatAtMs) < USER_CHAT_COOLDOWN_MS) {
            return true
        }
        return false
    }

    private suspend fun runDistillation(
        includeActive: Boolean,
        ignoreCooldown: Boolean
    ): String {
        val repo = MemoryStore.repo() ?: return "Workspace belum diinisialisasi."
        if (isUserCurrentlyBusy(ignoreCooldown)) {
            return "Ditunda karena pengguna sedang aktif."
        }

        return distillMutex.withLock {
            val pendingFiles = repo.listPendingFiles(
                activeFileName = activeSessionFileName,
                includeActive = includeActive
            )
            if (pendingFiles.isEmpty()) {
                refreshSnapshot()
                return@withLock "Tidak ada sesi pending untuk dirangkum."
            }

            _isDistilling.value = true
            _lastDistillError.value = null
            var distilledCount = 0
            var skippedCount = 0

            try {
                for (file in pendingFiles) {
                    if (isUserCurrentlyBusy(ignoreCooldown)) {
                        return@withLock "Distilasi dijeda karena aktivitas pengguna."
                    }

                    val session = runCatching {
                        json.decodeFromString<PendingSession>(file.readText(Charsets.UTF_8))
                    }.getOrNull()

                    if (session == null || shouldSkipShortSession(session)) {
                        runCatching { file.delete() }
                        skippedCount++
                        continue
                    }

                    val prompt = buildDistillationPrompt(session, repo)
                    val systemPrompt = buildDistillationSystemPrompt()
                    val llmResult = LlamaEngine.generateBackgroundSummary(
                        prompt = prompt,
                        systemPrompt = systemPrompt,
                        runnerMode = runnerModeProvider(),
                        cloudPreset = cloudPresetProvider()
                    )

                    val rawResponse = llmResult.getOrElse { err ->
                        if (err is CancellationException) throw err
                        val errMsg = err.message ?: "Gagal merangkum sesi"
                        _lastDistillError.value = errMsg
                        Log.w(TAG, "Distillation failed for ${file.name}: $errMsg")
                        return@withLock "Gagal merangkum: $errMsg"
                    }

                    val parsed = parseDistillationOutput(rawResponse)
                    if (parsed == null) {
                        val errMsg = "Output distilasi bukan JSON valid"
                        _lastDistillError.value = errMsg
                        Log.w(TAG, "$errMsg: ${rawResponse.take(200)}")
                        return@withLock errMsg
                    }

                    val dailyDate = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(session.createdAt))
                    repo.mergeDistillation(
                        dailyDate = dailyDate,
                        dailyNote = parsed.dailyNote,
                        topicUpdates = parsed.topicUpdates,
                        profileContent = parsed.profileContent
                    )
                    runCatching { file.delete() }
                    distilledCount++
                }

                _lastDistillError.value = null
                refreshSnapshot()
                when {
                    distilledCount > 0 -> "Berhasil merangkum $distilledCount sesi ke memori."
                    skippedCount > 0 -> "$skippedCount sesi singkat dilewati (0 token)."
                    else -> "Selesai."
                }
            } catch (e: CancellationException) {
                Log.i(TAG, "Background distillation cancelled; pending files preserved.")
                throw e
            } finally {
                _isDistilling.value = false
                refreshSnapshot()
            }
        }
    }

    private fun generateSessionFileName(nowMs: Long): String {
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date(nowMs))
        val bytes = ByteArray(3)
        random.nextBytes(bytes)
        val hex = bytes.joinToString("") { "%02x".format(it) }
        return "session_${stamp}_$hex.json"
    }

    private fun buildDistillationSystemPrompt(): String {
        return """
You are a background memory distiller. Extract ONLY meaningful long-term facts, ongoing project context, daily notes, or communication style preferences from the conversation transcript.
Respond ONLY with a single valid JSON object matching this schema:
{
  "daily_note": "string (optional brief summary for today's log, or empty string)",
  "topic_updates": {
    "topic-slug": "string (concise markdown facts for that topic)"
  },
  "profile_content": "string (optional updated communication style profile, max 1500 chars, or empty string)"
}

STRICT RULES:
1. For "profile_content": ONLY record how the user communicates and prefers responses (e.g., mixed Indonesian-English, prefers short direct answers, coding habits). NEVER copy persona/bio from Settings and NEVER invent psychological traits. Leave empty "" if nothing new about communication style was observed.
2. For "topic_updates": put project facts, decisions, preferences, and domain info here. Reuse existing topic slugs whenever relevant to avoid duplicate files.
3. If the chat is purely casual small talk or greetings with nothing important to remember, return empty values: {"daily_note": "", "topic_updates": {}, "profile_content": ""}.
        """.trimIndent()
    }

    private fun buildDistillationPrompt(session: PendingSession, repo: LocalMemoryRepository): String {
        val existingTopics = repo.listTopicSlugs()
        val existingProfile = if (repo.profileFile.exists()) {
            repo.profileFile.readText(Charsets.UTF_8).trim().take(LocalMemoryRepository.MAX_PROFILE_CHARS)
        } else {
            ""
        }
        return buildString {
            if (existingTopics.isNotEmpty()) {
                appendLine("Existing topic slugs (reuse when relevant): ${existingTopics.joinToString(", ")}")
            }
            if (existingProfile.isNotBlank()) {
                appendLine("Current profile.md:")
                appendLine(existingProfile)
            }
            appendLine("--- TRANSCRIPT ---")
            session.turns.forEachIndexed { idx, turn ->
                appendLine("[Turn ${idx + 1}]")
                appendLine("User: ${turn.user}")
                appendLine("Assistant: ${turn.assistant}")
            }
        }.trim()
    }
}
