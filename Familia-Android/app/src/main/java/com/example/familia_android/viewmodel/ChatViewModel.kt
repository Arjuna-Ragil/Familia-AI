package com.example.familia_android.viewmodel

import android.app.Application
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.familia_android.data.ai.LlamaEngine
import com.example.familia_android.data.ai.ToolExecutor
import com.example.familia_android.data.audio.NativeAudioPlayer
import com.example.familia_android.data.audio.VoiceListeningState
import com.example.familia_android.data.audio.WakeWordService
import com.example.familia_android.data.local.AppPreferences
import com.example.familia_android.data.local.AvatarRenderMode
import com.example.familia_android.data.local.GgufModelInfo
import com.example.familia_android.data.local.Image2dItem
import com.example.familia_android.data.local.ImageAttachmentProcessor
import com.example.familia_android.data.local.Model3dItem
import com.example.familia_android.data.local.ModelFileManager
import com.example.familia_android.data.local.PeerStore
import com.example.familia_android.data.local.PreparedImage
import com.example.familia_android.data.memory.MemoryService
import com.example.familia_android.data.memory.MemorySnapshot
import com.example.familia_android.data.memory.MemoryStore
import com.example.familia_android.data.model.CharacterPersona
import com.example.familia_android.data.model.CloudModelPreset
import com.example.familia_android.data.model.IncomingPeerMessage
import com.example.familia_android.data.model.InviteResult
import com.example.familia_android.data.model.LlmRunnerMode
import com.example.familia_android.data.model.Message
import com.example.familia_android.data.model.NetworkConnectionStatus
import com.example.familia_android.data.model.P2PNodeStatus
import com.example.familia_android.data.model.PeerConfig
import com.example.familia_android.data.model.PeerStatus
import com.example.familia_android.data.network.FamiliaNetworkService
import com.example.familia_android.data.repository.SttClient
import com.example.familia_android.data.repository.fetchTts
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.File
import java.util.concurrent.ConcurrentLinkedQueue

class ChatViewModel(application: Application) : AndroidViewModel(application) {

    val prefs = AppPreferences(application)

    private val _response = MutableStateFlow("")
    val response: StateFlow<String> = _response.asStateFlow()

    private val _chatHistory = MutableStateFlow<List<Message>>(emptyList())
    val chatHistory: StateFlow<List<Message>> = _chatHistory.asStateFlow()

    var ttsEnabled by mutableStateOf(prefs.ttsEnabled)
        private set

    fun toggleTts() {
        ttsEnabled = !ttsEnabled
        prefs.ttsEnabled = ttsEnabled
        if (!ttsEnabled) {
            NativeAudioPlayer.stopPlayback()
        }
    }

    // Character & Persona State
    private val _characterPersona = MutableStateFlow(prefs.loadPersona())
    val characterPersona: StateFlow<CharacterPersona> = _characterPersona.asStateFlow()

    fun updatePersona(newPersona: CharacterPersona) {
        prefs.savePersona(newPersona)
        _characterPersona.value = newPersona
        showBanner("✓ Persona ${newPersona.characterName} tersimpan")
        if (wakeWordEnabled && customWakeWord.isBlank()) {
            startWakeWordListening()
        }
        FamiliaNetworkService.refreshNetwork(viewModelScope)
    }

    private val _avatarRenderMode = MutableStateFlow(prefs.avatarRenderMode)
    val avatarRenderMode: StateFlow<AvatarRenderMode> = _avatarRenderMode.asStateFlow()

    private val _available3dModels = MutableStateFlow<List<Model3dItem>>(emptyList())
    val available3dModels: StateFlow<List<Model3dItem>> = _available3dModels.asStateFlow()

    private val _available2dImages = MutableStateFlow<List<Image2dItem>>(emptyList())
    val available2dImages: StateFlow<List<Image2dItem>> = _available2dImages.asStateFlow()

    var currentModelId by mutableStateOf(prefs.selected3dModel)
        private set

    var current2dImageId by mutableStateOf(prefs.selected2dImage)
        private set

    var pngIdleBrightness by mutableStateOf(prefs.pngIdleBrightness)
        private set

    private fun activeAvatarId(): String {
        return if (_avatarRenderMode.value == AvatarRenderMode.IMAGE_2D) current2dImageId else currentModelId
    }

    var currentTtsSid by mutableStateOf(prefs.getSidForModel(activeAvatarId()))
        private set

    var ttsVolume by mutableStateOf(prefs.ttsVolume)
        private set

    var voicePitch by mutableStateOf(prefs.voicePitch)
        private set

    fun updateTtsSid(sid: Int) {
        currentTtsSid = sid
        prefs.setSidForModel(activeAvatarId(), sid)
        showBanner("Voice SID set to $sid for character")
    }

    fun updateTtsVolume(volume: Float) {
        ttsVolume = volume
        prefs.ttsVolume = volume
    }

    fun updateVoicePitch(pitch: Int) {
        voicePitch = pitch
        prefs.voicePitch = pitch
    }

    var wakeWordEnabled by mutableStateOf(prefs.wakeWordEnabled)
        private set

    var customWakeWord by mutableStateOf(prefs.customWakeWord)
        private set

    var wakeWordSensitivity by mutableStateOf(prefs.wakeWordSensitivity)
        private set

    val voiceListeningState: StateFlow<VoiceListeningState> = WakeWordService.listeningState

    fun updateWakeWordEnabled(enabled: Boolean) {
        wakeWordEnabled = enabled
        prefs.wakeWordEnabled = enabled
        if (enabled) {
            startWakeWordListening()
            showBanner("Wake Word listening aktif")
        } else {
            WakeWordService.stopListening()
            showBanner("Wake Word listening nonaktif")
        }
    }

    fun updateCustomWakeWord(word: String) {
        customWakeWord = word
        prefs.customWakeWord = word
        if (wakeWordEnabled) {
            startWakeWordListening()
        }
    }

    fun updateWakeWordSensitivity(sensitivity: Float) {
        wakeWordSensitivity = sensitivity
        prefs.wakeWordSensitivity = sensitivity
        if (wakeWordEnabled) {
            startWakeWordListening()
        }
    }

    fun startWakeWordListening() {
        if (!wakeWordEnabled) return
        val effectiveWord = prefs.getEffectiveWakeWord(_characterPersona.value.characterName)
        WakeWordService.startListening(
            context = getApplication(),
            scope = viewModelScope,
            effectiveWakeWord = effectiveWord,
            sensitivity = wakeWordSensitivity
        ) { wavBytes ->
            processSpeechAudio(wavBytes)
        }
    }

    private fun processSpeechAudio(wavBytes: ByteArray) {
        viewModelScope.launch {
            try {
                showBanner("Menerjemahkan suara...")
                val transcript = SttClient.transcribeAudio(prefs.baseServerUrl, wavBytes)
                if (!transcript.isNullOrBlank()) {
                    MemoryService.interruptBackgroundWork()
                    showBanner("Transkrip: \"$transcript\"")
                    val userMessage = Message(role = "user", content = transcript)
                    _chatHistory.value = _chatHistory.value + userMessage

                    // Suspend and wait until both LLM generation and TTS playback finish completely
                    executePromptWithVoiceSuspend(
                        prompt = transcript,
                        historySnapshot = _chatHistory.value.dropLast(1)
                    )
                } else {
                    showBanner("Gagal mengenali suara dari Whisper server")
                }
            } catch (e: Exception) {
                showBanner("Voice error: ${e.message}")
            } finally {
                // Cooldown: wait 600ms so any room echo from phone speaker is completely cleared
                delay(600)
                if (wakeWordEnabled) {
                    WakeWordService.resumeListening()
                }
            }
        }
    }

    var isChangingModel by mutableStateOf(prefs.avatarRenderMode == AvatarRenderMode.VRM_3D)
    var isInitialLoad by mutableStateOf(prefs.avatarRenderMode == AvatarRenderMode.VRM_3D)

    // LLM Runner State (Hybrid Local & Cloud API)
    private val _llmRunnerMode = MutableStateFlow(prefs.llmRunnerMode)
    val llmRunnerMode: StateFlow<LlmRunnerMode> = _llmRunnerMode.asStateFlow()

    private val _cloudPresets = MutableStateFlow(prefs.loadCloudPresets())
    val cloudPresets: StateFlow<List<CloudModelPreset>> = _cloudPresets.asStateFlow()

    private val _activeCloudPresetId = MutableStateFlow(prefs.activeCloudPresetId)
    val activeCloudPresetId: StateFlow<String> = _activeCloudPresetId.asStateFlow()

    // GGUF / LiteRT-LM Local Models State
    private val _availableGgufModels = MutableStateFlow<List<GgufModelInfo>>(emptyList())
    val availableGgufModels: StateFlow<List<GgufModelInfo>> = _availableGgufModels.asStateFlow()

    val loadedGgufModel: StateFlow<GgufModelInfo?> = LlamaEngine.loadedGgufModel

    // Network & Audio StateFlows
    val networkStatus: StateFlow<NetworkConnectionStatus> = FamiliaNetworkService.connectionStatus
    val tailscaleIp: StateFlow<String?> = FamiliaNetworkService.tailscaleIp
    val nodeStatus: StateFlow<P2PNodeStatus> = FamiliaNetworkService.nodeStatus
    val peerStatuses: StateFlow<List<PeerStatus>> = FamiliaNetworkService.peerStatuses
    val activeInviteResult: StateFlow<InviteResult?> = FamiliaNetworkService.activeInviteResult
    val mouthOpen: StateFlow<Float> = NativeAudioPlayer.mouthOpen
    val isSpeaking: StateFlow<Boolean> = NativeAudioPlayer.isSpeaking

    private val _isThinking = MutableStateFlow(false)
    val isThinking: StateFlow<Boolean> = _isThinking.asStateFlow()

    private val _pendingImage = MutableStateFlow<PreparedImage?>(null)
    val pendingImage: StateFlow<PreparedImage?> = _pendingImage.asStateFlow()

    private val _isProcessingImage = MutableStateFlow(false)
    val isProcessingImage: StateFlow<Boolean> = _isProcessingImage.asStateFlow()

    private val _statusBanner = MutableStateFlow<String?>(null)
    val statusBanner: StateFlow<String?> = _statusBanner.asStateFlow()

    // Local Memory & Guardrail State
    private val _enableLocalMemory = MutableStateFlow(prefs.enableLocalMemory)
    val enableLocalMemory: StateFlow<Boolean> = _enableLocalMemory.asStateFlow()

    private val _autoSummarizeBackground = MutableStateFlow(prefs.autoSummarizeBackground)
    val autoSummarizeBackground: StateFlow<Boolean> = _autoSummarizeBackground.asStateFlow()

    val memorySnapshot: StateFlow<MemorySnapshot> = MemoryService.snapshot
    val isDistilling: StateFlow<Boolean> = MemoryService.isDistilling
    val lastDistillError: StateFlow<String?> = MemoryService.lastDistillError

    // FIFO Queue for incoming real-time P2P messages (serializes LLM/TTS turns)
    private val networkFifoQueue = ConcurrentLinkedQueue<IncomingPeerMessage>()
    private val _pendingQueueCount = MutableStateFlow(0)
    val pendingQueueCount: StateFlow<Int> = _pendingQueueCount.asStateFlow()

    init {
        ToolExecutor.initialize(application)
        PeerStore.initialize(application)
        MemoryStore.initialize(application)
        MemoryService.initialize(
            scope = viewModelScope,
            prefs = prefs,
            isBusyProvider = {
                _isThinking.value ||
                    isSpeaking.value ||
                    voiceListeningState.value == VoiceListeningState.RECORDING_SPEECH ||
                    voiceListeningState.value == VoiceListeningState.PROCESSING_STT
            },
            runnerModeProvider = { _llmRunnerMode.value },
            cloudPresetProvider = { _cloudPresets.value.find { it.id == _activeCloudPresetId.value } }
        )
        refreshModelLists()

        // Only load local LiteRT-LM model if runner mode is LOCAL
        if (_llmRunnerMode.value == LlmRunnerMode.LOCAL) {
            val savedGguf = prefs.selectedGgufPath
            if (savedGguf.isNotBlank() && File(savedGguf).exists()) {
                if (LlamaEngine.loadGgufModelFromPath(savedGguf).isSuccess) {
                    MemoryService.notifyLocalModelReady()
                }
            } else {
                val firstGguf = _availableGgufModels.value.firstOrNull { it.isValidGguf }
                if (firstGguf != null) {
                    if (LlamaEngine.loadGgufModelFromPath(firstGguf.filePath).isSuccess) {
                        prefs.selectedGgufPath = firstGguf.filePath
                        MemoryService.notifyLocalModelReady()
                    }
                }
            }
        }

        // 8s post-launch trigger (no-op unless both Enable Local Memory & Auto-Summarize are ON)
        MemoryService.scheduleLaunchDistill()

        // Start Decentralized P2P Node over Tailscale
        FamiliaNetworkService.startLifecycle(
            scope = viewModelScope,
            getAgentName = { _characterPersona.value.characterName },
            getPort = { prefs.p2pPort }
        )

        if (wakeWordEnabled) {
            startWakeWordListening()
        }

        // Collect incoming real-time P2P messages into local UI serial queue
        viewModelScope.launch {
            FamiliaNetworkService.incomingMessages.collect { msg ->
                networkFifoQueue.add(msg)
                _pendingQueueCount.value = networkFifoQueue.size
            }
        }

        // FIFO Queue Consumer Loop: only processes next message when Clara is neither thinking nor speaking
        viewModelScope.launch {
            while (isActive) {
                if (!_isThinking.value && !isSpeaking.value && networkFifoQueue.isNotEmpty()) {
                    val nextMsg = networkFifoQueue.poll()
                    _pendingQueueCount.value = networkFifoQueue.size
                    if (nextMsg != null) {
                        processIncomingPeerMessage(nextMsg)
                    }
                }
                delay(250)
            }
        }
    }

    fun refreshModelLists() {
        val ctx = getApplication<Application>()
        val models3d = ModelFileManager.listAvailable3dModels(ctx)
        _available3dModels.value = models3d

        if (models3d.none { it.id == currentModelId }) {
            val fallback = models3d.firstOrNull()?.id ?: AppPreferences.DEFAULT_3D_MODEL
            currentModelId = fallback
            prefs.selected3dModel = fallback
            if (_avatarRenderMode.value == AvatarRenderMode.VRM_3D) {
                currentTtsSid = prefs.getSidForModel(fallback)
            }
        }

        val images2d = ModelFileManager.listAvailable2dImages(ctx)
        _available2dImages.value = images2d

        if (images2d.none { it.id == current2dImageId }) {
            val fallback2d = images2d.firstOrNull()?.id ?: AppPreferences.DEFAULT_2D_IMAGE
            current2dImageId = fallback2d
            prefs.selected2dImage = fallback2d
            if (_avatarRenderMode.value == AvatarRenderMode.IMAGE_2D) {
                currentTtsSid = prefs.getSidForModel(fallback2d)
            }
        }

        _availableGgufModels.value = ModelFileManager.listAvailableGgufModels(ctx)
    }

    fun switchAvatarRenderMode(mode: AvatarRenderMode) {
        if (_avatarRenderMode.value == mode) return
        _avatarRenderMode.value = mode
        prefs.avatarRenderMode = mode
        if (mode == AvatarRenderMode.IMAGE_2D) {
            isChangingModel = false
            isInitialLoad = false
            currentTtsSid = prefs.getSidForModel(current2dImageId)
            showBanner("Mode 2D PNGTuber aktif (3D OpenGL dinonaktifkan)")
        } else {
            isChangingModel = true
            currentTtsSid = prefs.getSidForModel(currentModelId)
            showBanner("Mode 3D VRM aktif")
        }
    }

    fun updatePngIdleBrightness(brightness: Float) {
        val clamped = brightness.coerceIn(0.1f, 1.0f)
        pngIdleBrightness = clamped
        prefs.pngIdleBrightness = clamped
    }

    fun select2dImage(imageId: String) {
        current2dImageId = imageId
        prefs.selected2dImage = imageId
        if (_avatarRenderMode.value == AvatarRenderMode.IMAGE_2D) {
            currentTtsSid = prefs.getSidForModel(imageId)
        }
    }

    fun import2dImageFromPhone(uri: Uri) {
        viewModelScope.launch {
            showBanner("Importing 2D image...")
            val result = ModelFileManager.import2dImageFromUri(getApplication(), uri)
            result.onSuccess { item ->
                refreshModelLists()
                select2dImage(item.id)
                showBanner("Loaded 2D image: ${item.displayName}")
            }.onFailure { err ->
                showBanner("Failed to import 2D image: ${err.message}")
            }
        }
    }

    fun delete2dImage(item: Image2dItem) {
        val wasCurrent = item.id == current2dImageId
        if (ModelFileManager.delete2dImage(item)) {
            refreshModelLists()
            if (wasCurrent) {
                val nextImg = _available2dImages.value.firstOrNull()?.id ?: AppPreferences.DEFAULT_2D_IMAGE
                select2dImage(nextImg)
            }
            showBanner("Gambar ${item.displayName} dihapus")
        }
    }

    fun delete3dModel(item: Model3dItem) {
        val wasCurrent = item.id == currentModelId
        if (ModelFileManager.delete3dModel(item)) {
            refreshModelLists()
            if (wasCurrent) {
                val nextModel = _available3dModels.value.firstOrNull()?.id ?: AppPreferences.DEFAULT_3D_MODEL
                select3dModel(nextModel)
            }
            showBanner("Model ${item.displayName} dihapus")
        }
    }

    fun on3dModelLoaded() {
        viewModelScope.launch {
            delay(400)
            isChangingModel = false
            isInitialLoad = false
        }
    }

    fun cycleModel() {
        if (_avatarRenderMode.value == AvatarRenderMode.IMAGE_2D) {
            val list2d = _available2dImages.value
            if (list2d.isEmpty()) return
            val currentIdx = list2d.indexOfFirst { it.id == current2dImageId }.coerceAtLeast(0)
            val nextItem = list2d[(currentIdx + 1) % list2d.size]
            select2dImage(nextItem.id)
            showBanner("2D Avatar: ${nextItem.displayName}")
            return
        }

        val list = _available3dModels.value
        if (list.isEmpty() || isChangingModel) return
        val currentIdx = list.indexOfFirst { it.id == currentModelId }.coerceAtLeast(0)
        val nextItem = list[(currentIdx + 1) % list.size]
        select3dModel(nextItem.id)
    }

    fun select3dModel(modelId: String) {
        if (modelId == currentModelId && !isInitialLoad) return
        isChangingModel = true
        currentModelId = modelId
        prefs.selected3dModel = modelId
        currentTtsSid = prefs.getSidForModel(modelId)
    }

    fun import3dModelFromPhone(uri: Uri) {
        viewModelScope.launch {
            showBanner("Importing 3D model...")
            val result = ModelFileManager.import3dModelFromUri(getApplication(), uri)
            result.onSuccess { item ->
                refreshModelLists()
                select3dModel(item.id)
                showBanner("Loaded 3D model: ${item.displayName}")
            }.onFailure { err ->
                showBanner("Failed to import 3D model: ${err.message}")
            }
        }
    }

    fun importGgufModelFromPhone(uri: Uri) {
        viewModelScope.launch {
            showBanner("Importing LiteRT-LM AI model to storage...")
            val result = ModelFileManager.importGgufModelFromUri(getApplication(), uri)
            result.onSuccess { info ->
                refreshModelLists()
                selectGgufModel(info.filePath)
                showBanner("Loaded LiteRT-LM: ${info.fileName} (${info.sizeMb} MB)")
            }.onFailure { err ->
                showBanner("Failed to import LiteRT-LM model: ${err.message}")
            }
        }
    }

    fun selectGgufModel(filePath: String) {
        LlamaEngine.loadGgufModelFromPath(filePath).onSuccess { info ->
            prefs.selectedGgufPath = info.filePath
            MemoryService.notifyLocalModelReady()
            showBanner("Active AI Model: ${info.fileName}")
        }.onFailure { err ->
            showBanner("Model Load Error: ${err.message}")
        }
    }

    fun switchLlmRunnerMode(mode: LlmRunnerMode) {
        if (_llmRunnerMode.value == mode) return
        _llmRunnerMode.value = mode
        prefs.llmRunnerMode = mode

        if (mode == LlmRunnerMode.CLOUD) {
            // Unload LiteRT-LM native engine immediately to free up RAM
            LlamaEngine.releaseLocalEngine()
            showBanner("Mode Cloud API aktif (RAM lokal dibebaskan)")
        } else {
            val savedGguf = prefs.selectedGgufPath
            val targetPath = if (savedGguf.isNotBlank() && File(savedGguf).exists()) {
                savedGguf
            } else {
                _availableGgufModels.value.firstOrNull { it.isValidGguf }?.filePath ?: ""
            }
            if (targetPath.isNotBlank()) {
                selectGgufModel(targetPath)
            } else {
                showBanner("Mode Local aktif (pilih model .litertlm)")
            }
        }
    }

    fun deleteLocalLlmModel(info: GgufModelInfo) {
        val wasActive = LlamaEngine.loadedGgufModel.value?.filePath == info.filePath
        if (ModelFileManager.deleteLlmModel(info.filePath)) {
            if (wasActive) {
                LlamaEngine.releaseLocalEngine()
                prefs.selectedGgufPath = ""
            }
            refreshModelLists()
            if (wasActive && _llmRunnerMode.value == LlmRunnerMode.LOCAL) {
                val next = _availableGgufModels.value.firstOrNull { it.isValidGguf }
                if (next != null) {
                    selectGgufModel(next.filePath)
                }
            }
            showBanner("Model ${info.fileName} dihapus")
        }
    }

    fun addCloudPreset(preset: CloudModelPreset) {
        val updated = _cloudPresets.value + preset
        _cloudPresets.value = updated
        prefs.saveCloudPresets(updated)
        selectCloudPreset(preset.id)
        showBanner("Model Cloud '${preset.displayName}' disimpan")
    }

    fun selectCloudPreset(presetId: String) {
        _activeCloudPresetId.value = presetId
        prefs.activeCloudPresetId = presetId
        val found = _cloudPresets.value.find { it.id == presetId }
        if (found != null) {
            showBanner("Active Cloud Model: ${found.displayName}")
        }
    }

    fun deleteCloudPreset(presetId: String) {
        val updated = _cloudPresets.value.filterNot { it.id == presetId }
        _cloudPresets.value = updated
        prefs.saveCloudPresets(updated)
        if (_activeCloudPresetId.value == presetId) {
            val nextId = updated.firstOrNull()?.id ?: ""
            _activeCloudPresetId.value = nextId
            prefs.activeCloudPresetId = nextId
        }
        showBanner("Cloud preset dihapus")
    }

    fun updateServerConfig(baseServerUrl: String, llmServerUrl: String, searchServerUrl: String) {
        prefs.baseServerUrl = baseServerUrl
        prefs.llmServerUrl = llmServerUrl
        prefs.searchServerUrl = searchServerUrl
        showBanner("Konfigurasi server Familia tersimpan ($baseServerUrl)")
    }

    fun reconnectNetwork() {
        FamiliaNetworkService.refreshNetwork(viewModelScope)
    }

    fun generateInvite(onComplete: (Result<InviteResult>) -> Unit = {}) {
        viewModelScope.launch {
            val res = FamiliaNetworkService.generateInvite()
            res.onSuccess {
                showBanner("Kode invite P2P siap (berlaku 5 menit)")
            }.onFailure { err ->
                showBanner("Gagal buat invite: ${err.message}")
            }
            onComplete(res)
        }
    }

    fun pairWithInvite(code: String, onComplete: (Result<PeerConfig>) -> Unit = {}) {
        viewModelScope.launch {
            val res = FamiliaNetworkService.pairWithInvite(code)
            res.onSuccess { peer ->
                showBanner("✓ Berhasil pair dengan ${peer.agentName} (${peer.tailscaleIp})")
            }.onFailure { err ->
                showBanner("Pairing gagal: ${err.message}")
            }
            onComplete(res)
        }
    }

    fun removePeer(peerId: String) {
        viewModelScope.launch {
            if (FamiliaNetworkService.removePeer(peerId)) {
                showBanner("Peer dihapus (Unpaired)")
            }
        }
    }

    fun refreshPeersStatus() {
        viewModelScope.launch {
            FamiliaNetworkService.checkPeersStatus()
        }
    }

    fun attachImageFromUri(uri: Uri) {
        viewModelScope.launch {
            _isProcessingImage.value = true
            val res = ImageAttachmentProcessor.prepareFromUri(getApplication(), uri)
            res.onSuccess { prepared ->
                replacePendingImage(prepared)
            }.onFailure { err ->
                showBanner("Gagal memproses gambar: ${err.message}")
            }
            _isProcessingImage.value = false
        }
    }

    fun attachImageFromFile(file: File) {
        viewModelScope.launch {
            _isProcessingImage.value = true
            val res = ImageAttachmentProcessor.prepareFromFile(
                context = getApplication(),
                file = file,
                deleteSourceFile = true
            )
            res.onSuccess { prepared ->
                replacePendingImage(prepared)
            }.onFailure { err ->
                showBanner("Gagal memproses foto: ${err.message}")
            }
            _isProcessingImage.value = false
        }
    }

    fun clearPendingImage() {
        val current = _pendingImage.value ?: return
        _pendingImage.value = null
        runCatching { File(current.cachePath).delete() }
    }

    private fun replacePendingImage(newImage: PreparedImage) {
        val previous = _pendingImage.value
        _pendingImage.value = newImage
        if (previous != null && previous.cachePath != newImage.cachePath) {
            runCatching { File(previous.cachePath).delete() }
        }
    }

    fun setEnableLocalMemory(enabled: Boolean) {
        _enableLocalMemory.value = enabled
        prefs.enableLocalMemory = enabled
        if (!enabled) {
            MemoryService.interruptBackgroundWork()
        }
        MemoryService.refreshSnapshot()
    }

    fun setAutoSummarizeBackground(enabled: Boolean) {
        _autoSummarizeBackground.value = enabled
        prefs.autoSummarizeBackground = enabled
        if (!enabled) {
            MemoryService.interruptBackgroundWork()
        } else {
            MemoryService.scheduleIdleDistill()
        }
    }

    fun onUserTypingChanged(isTyping: Boolean) {
        MemoryService.setUserTyping(isTyping)
    }

    fun summarizePendingMemoryNow() {
        MemoryService.distillPendingNow { feedback ->
            showBanner(feedback)
        }
    }

    fun sendMessage(prompt: String) {
        val attached = _pendingImage.value
        if ((prompt.isBlank() && attached == null) || _isThinking.value) return

        MemoryService.setUserTyping(false)
        MemoryService.interruptBackgroundWork()

        _pendingImage.value = null
        val trimmedPrompt = prompt.trim()
        val effectivePrompt = trimmedPrompt.ifBlank { "Describe what you see in this image." }
        val displayContent = trimmedPrompt.ifBlank { "[Image attached]" }

        val userMessage = Message(
            role = "user",
            content = displayContent,
            imagePath = attached?.cachePath
        )
        _chatHistory.value = _chatHistory.value + userMessage

        executePromptWithVoice(
            prompt = effectivePrompt,
            historySnapshot = _chatHistory.value.dropLast(1),
            imageBytes = attached?.jpegBytes,
            imageBase64 = attached?.base64DataUrl
        )
    }

    private suspend fun processIncomingPeerMessage(msg: IncomingPeerMessage) {
        MemoryService.interruptBackgroundWork()
        val networkMessageEntry = Message(
            role = "user",
            content = msg.displayLabel
        )
        _chatHistory.value = _chatHistory.value + networkMessageEntry

        executePromptWithVoiceSuspend(
            prompt = msg.prompt,
            historySnapshot = _chatHistory.value.dropLast(1)
        )
    }

    private fun executePromptWithVoice(
        prompt: String,
        historySnapshot: List<Message>,
        imageBytes: ByteArray? = null,
        imageBase64: String? = null
    ) {
        viewModelScope.launch {
            executePromptWithVoiceSuspend(
                prompt = prompt,
                historySnapshot = historySnapshot,
                imageBytes = imageBytes,
                imageBase64 = imageBase64
            )
        }
    }

    private suspend fun executePromptWithVoiceSuspend(
        prompt: String,
        historySnapshot: List<Message>,
        imageBytes: ByteArray? = null,
        imageBase64: String? = null
    ) {
        _isThinking.value = true
        _response.value = "Clara is thinking..."

        try {
            val activePreset = _cloudPresets.value.find { it.id == _activeCloudPresetId.value }
            val result = LlamaEngine.generateResponse(
                userPrompt = prompt,
                chatHistory = historySnapshot,
                baseServerUrl = prefs.baseServerUrl,
                searchServerUrl = prefs.searchServerUrl,
                persona = _characterPersona.value,
                runnerMode = _llmRunnerMode.value,
                cloudPreset = activePreset,
                imageBytes = imageBytes,
                imageBase64 = imageBase64,
                includeLocalMemory = _enableLocalMemory.value
            )

            val assistantMessage = Message(role = "assistant", content = result)
            _chatHistory.value = _chatHistory.value + assistantMessage
            _response.value = result

            MemoryService.notifyUserActivity()
            MemoryService.recordTurn(
                userPrompt = prompt,
                assistantResponse = result,
                hasImageAttachment = imageBytes != null || !imageBase64.isNullOrBlank()
            )
            MemoryService.refreshSnapshot()
            MemoryService.scheduleIdleDistill()

            if (ttsEnabled && result.isNotBlank()) {
                val audioDir = File(getApplication<Application>().filesDir, "tts_audio")
                val wavFile = fetchTts(
                    text = result,
                    audioDir = audioDir,
                    baseServerUrl = prefs.baseServerUrl,
                    sid = currentTtsSid
                )

                if (wavFile != null && wavFile.exists()) {
                    val completionSignal = kotlinx.coroutines.CompletableDeferred<Unit>()
                    NativeAudioPlayer.playWavWithLipSync(
                        scope = viewModelScope,
                        wavFile = wavFile,
                        volume = ttsVolume,
                        onStarted = {
                            _isThinking.value = false
                        },
                        onCompleted = {
                            completionSignal.complete(Unit)
                        }
                    )
                    // Wait for TTS playback to finish before releasing FIFO lock for next network batch
                    completionSignal.await()
                }
            }
        } catch (e: Exception) {
            _response.value = "Error: ${e.message}"
        } finally {
            _isThinking.value = false
        }
    }

    fun sendDirectToAgent(receiver: String, content: String) {
        if (content.isBlank()) return
        viewModelScope.launch {
            val res = FamiliaNetworkService.sendP2PMessage(
                receiver = receiver,
                content = content
            )
            res.onSuccess { feedback ->
                _chatHistory.value = _chatHistory.value + Message(
                    role = "assistant",
                    content = "📤 [P2P to $receiver]: $content\n($feedback)"
                )
                showBanner(feedback)
            }.onFailure { err ->
                showBanner(err.message ?: "Send failed")
            }
        }
    }

    fun showBanner(msg: String) {
        viewModelScope.launch {
            _statusBanner.value = msg
            delay(4000)
            if (_statusBanner.value == msg) {
                _statusBanner.value = null
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        WakeWordService.stopListening()
        NativeAudioPlayer.stopPlayback()
        FamiliaNetworkService.stopLifecycle()
    }
}
