package com.example.familia_android.data.memory

import android.util.Log
import com.example.familia_android.data.ai.LlmEngine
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
import kotlinx.serialization.json.Json
import java.io.File
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object MemoryService {

    private const val TAG = "MemoryService"
    private const val LAUNCH_DELAY_MS = 8_000L
    private const val LOCAL_MODEL_READY_DELAY_MS = 5_000L
    private const val IDLE_DISTILL_DELAY_MS = 20_000L
    private const val USER_CHAT_COOLDOWN_MS = 25_000L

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
            LlmEngine.interruptBackgroundWork()
        }
    }

    fun scheduleLaunchDistill() {
        launchTriggerJob = scheduleAutoDistill(launchTriggerJob, LAUNCH_DELAY_MS)
    }

    fun notifyLocalModelReady() {
        localReadyTriggerJob = scheduleAutoDistill(localReadyTriggerJob, LOCAL_MODEL_READY_DELAY_MS)
    }

    fun scheduleIdleDistill() {
        idleTriggerJob?.cancel()
        if (!canAutoDistill()) return
        idleTriggerJob = scheduleAutoDistill(null, IDLE_DISTILL_DELAY_MS)
    }

    private fun scheduleAutoDistill(previousJob: Job?, delayMs: Long): Job? {
        val appScope = scope ?: return null
        previousJob?.cancel()
        return appScope.launch(Dispatchers.IO) {
            delay(delayMs)
            if (isActive && canAutoDistill()) {
                runDistillation(includeActive = false, ignoreCooldown = false)
            }
        }
    }

    fun distillPendingNow(onComplete: (String) -> Unit = {}) {
        val appScope = scope ?: return
        val localPrefs = prefs ?: return
        if (!localPrefs.enableLocalMemory) {
            onComplete("Please enable Local Memory first.")
            return
        }
        if (isBusyProvider()) {
            onComplete("Please wait until the AI finishes responding or voice processing completes.")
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

        val compactUser = MemoryDistiller.sanitizeTurnText(
            raw = userPrompt,
            hasImageAttachment = hasImageAttachment
        )
        val compactAssistant = MemoryDistiller.sanitizeTurnText(assistantResponse, hasImageAttachment = false)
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

    fun shouldSkipShortSession(session: PendingSession): Boolean =
        MemoryDistiller.shouldSkipShortSession(session)

    fun parseDistillationOutput(raw: String): DistillationOutput? =
        MemoryDistiller.parseDistillationOutput(raw)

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
        val repo = MemoryStore.repo() ?: return "Workspace is not initialized yet."
        if (isUserCurrentlyBusy(ignoreCooldown)) {
            return "Postponed while user is active."
        }

        return distillMutex.withLock {
            val pendingFiles = repo.listPendingFiles(
                activeFileName = activeSessionFileName,
                includeActive = includeActive
            )
            if (pendingFiles.isEmpty()) {
                refreshSnapshot()
                return@withLock "No pending sessions to summarize."
            }

            _isDistilling.value = true
            _lastDistillError.value = null
            var distilledCount = 0
            var skippedCount = 0

            try {
                for (file in pendingFiles) {
                    if (isUserCurrentlyBusy(ignoreCooldown)) {
                        return@withLock "Summarization paused due to user activity."
                    }

                    val session = runCatching {
                        json.decodeFromString<PendingSession>(file.readText(Charsets.UTF_8))
                    }.getOrNull()

                    if (session == null || MemoryDistiller.shouldSkipShortSession(session)) {
                        runCatching { file.delete() }
                        skippedCount++
                        continue
                    }

                    val prompt = MemoryDistiller.buildDistillationPrompt(session, repo)
                    val systemPrompt = MemoryDistiller.buildDistillationSystemPrompt()
                    val llmResult = LlmEngine.generateBackgroundSummary(
                        prompt = prompt,
                        systemPrompt = systemPrompt,
                        runnerMode = runnerModeProvider(),
                        cloudPreset = cloudPresetProvider()
                    )

                    val rawResponse = llmResult.getOrElse { err ->
                        if (err is CancellationException) throw err
                        val errMsg = err.message ?: "Failed to summarize session"
                        _lastDistillError.value = errMsg
                        Log.w(TAG, "Distillation failed for ${file.name}: $errMsg")
                        return@withLock "Summarization failed: $errMsg"
                    }

                    val parsed = MemoryDistiller.parseDistillationOutput(rawResponse)
                    if (parsed == null) {
                        val errMsg = "Distillation output is not valid JSON"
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
                    distilledCount > 0 -> "Summarized $distilledCount session(s) into memory."
                    skippedCount > 0 -> "Skipped $skippedCount short session(s) (0 tokens)."
                    else -> "Done."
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
}
