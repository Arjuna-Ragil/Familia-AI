package com.example.familia_android.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ViewInAr
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.familia_android.data.audio.VoiceListeningState
import com.example.familia_android.data.local.AvatarRenderMode
import com.example.familia_android.data.model.CharacterPersona
import com.example.familia_android.data.model.CloudModelPreset
import com.example.familia_android.data.model.LlmProviders
import com.example.familia_android.data.model.LlmRunnerMode
import com.example.familia_android.ui.components.BottomBar
import com.example.familia_android.ui.components.CameraCaptureOverlay
import com.example.familia_android.ui.components.TopBar
import com.example.familia_android.ui.renderer.NativeVrmSceneView
import com.example.familia_android.ui.renderer.PngTuberSceneView
import com.example.familia_android.viewmodel.ChatViewModel
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainScreen(
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = PaddingValues(0.dp),
    chatViewModel: ChatViewModel = viewModel()
) {
    val chatResponse by chatViewModel.response.collectAsState()
    val chatHistory by chatViewModel.chatHistory.collectAsState()
    val mouthOpen by chatViewModel.mouthOpen.collectAsState()
    val isSpeaking by chatViewModel.isSpeaking.collectAsState()
    val avatarRenderMode by chatViewModel.avatarRenderMode.collectAsState()
    val networkStatus by chatViewModel.networkStatus.collectAsState()
    val tailscaleIp by chatViewModel.tailscaleIp.collectAsState()
    val nodeStatus by chatViewModel.nodeStatus.collectAsState()
    val peerStatuses by chatViewModel.peerStatuses.collectAsState()
    val activeInviteResult by chatViewModel.activeInviteResult.collectAsState()
    val available3dModels by chatViewModel.available3dModels.collectAsState()
    val available2dImages by chatViewModel.available2dImages.collectAsState()
    val availableGgufModels by chatViewModel.availableGgufModels.collectAsState()
    val loadedGgufModel by chatViewModel.loadedGgufModel.collectAsState()
    val statusBanner by chatViewModel.statusBanner.collectAsState()
    val isThinking by chatViewModel.isThinking.collectAsState()
    val pendingImage by chatViewModel.pendingImage.collectAsState()
    val isProcessingImage by chatViewModel.isProcessingImage.collectAsState()
    val enableLocalMemory by chatViewModel.enableLocalMemory.collectAsState()
    val autoSummarizeBackground by chatViewModel.autoSummarizeBackground.collectAsState()
    val memorySnapshot by chatViewModel.memorySnapshot.collectAsState()
    val isDistilling by chatViewModel.isDistilling.collectAsState()
    val lastDistillError by chatViewModel.lastDistillError.collectAsState()
    val personaState by chatViewModel.characterPersona.collectAsState()
    val voiceListeningState by chatViewModel.voiceListeningState.collectAsState()
    val llmRunnerMode by chatViewModel.llmRunnerMode.collectAsState()
    val cloudPresets by chatViewModel.cloudPresets.collectAsState()
    val activeCloudPresetId by chatViewModel.activeCloudPresetId.collectAsState()

    val context = LocalContext.current
    var showCameraOverlay by remember { mutableStateOf(false) }
    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        hasCameraPermission = isGranted
        showCameraOverlay = true
    }

    val pickImageLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            showCameraOverlay = false
            chatViewModel.attachImageFromUri(uri)
        }
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        if (isGranted) {
            chatViewModel.updateWakeWordEnabled(true)
        } else {
            chatViewModel.showBanner("Izin mikrofon diperlukan untuk Wake Word")
        }
    }

    var showChatOverlay by remember { mutableStateOf(false) }
    var showSettingsHub by remember { mutableStateOf(false) }

    // File Picker Launcher for importing 3D models (.vrm / .glb) from phone storage
    val pick3dModelLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            chatViewModel.import3dModelFromPhone(uri)
        }
    }

    // Photo Picker Launcher for importing 2D PNGTuber avatar images
    val pick2dAvatarLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            chatViewModel.import2dImageFromPhone(uri)
        }
    }

    // File Picker Launcher for importing local AI models (.litertlm) from phone storage
    val pickGgufModelLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            chatViewModel.importGgufModelFromPhone(uri)
        }
    }

    Box(modifier = modifier.fillMaxSize()) {
        // 1. Background: Switch between 3D VRM (OpenGL ES 3.0) and lightweight 2D PNGTuber
        if (avatarRenderMode == AvatarRenderMode.VRM_3D) {
            NativeVrmSceneView(
                modelId = chatViewModel.currentModelId,
                mouthOpenWeight = mouthOpen,
                onModelLoaded = { chatViewModel.on3dModelLoaded() },
                modifier = Modifier.fillMaxSize()
            )
        } else {
            PngTuberSceneView(
                imageId = chatViewModel.current2dImageId,
                isSpeaking = isSpeaking,
                mouthOpenWeight = mouthOpen,
                idleBrightness = chatViewModel.pngIdleBrightness,
                modifier = Modifier.fillMaxSize()
            )
        }

        // 2. Foreground: Interactive UI Overlays
        Column(
            verticalArrangement = Arrangement.SpaceBetween,
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier
                .padding(contentPadding)
                .padding(4.dp)
                .fillMaxSize()
                .imePadding()
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                // Wide TopBar with comfortable action buttons (90% opacity)
                TopBar(
                    modifier = Modifier,
                    ttsEnabled = chatViewModel.ttsEnabled,
                    onTtsToggle = { chatViewModel.toggleTts() },
                    onChatHistoryClick = { showChatOverlay = true },
                    onModelSwapClick = { chatViewModel.cycleModel() },
                    onSettingsClick = {
                        chatViewModel.refreshModelLists()
                        showSettingsHub = true
                    }
                )

                // Clean neutral status banner
                AnimatedVisibility(visible = statusBanner != null) {
                    Box(
                        modifier = Modifier
                            .padding(horizontal = 16.dp, vertical = 4.dp)
                            .clip(RoundedCornerShape(20.dp))
                            .background(Color(0xFF0F172A))
                            .padding(horizontal = 16.dp, vertical = 8.dp)
                    ) {
                        Text(
                            text = statusBanner.orEmpty(),
                            color = Color.White,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }

                // Voice Listening / STT processing visual cue
                AnimatedVisibility(visible = voiceListeningState == VoiceListeningState.RECORDING_SPEECH || voiceListeningState == VoiceListeningState.PROCESSING_STT) {
                    Box(
                        modifier = Modifier
                            .padding(horizontal = 16.dp, vertical = 4.dp)
                            .clip(RoundedCornerShape(20.dp))
                            .background(Color(0xFF18181B))
                            .padding(horizontal = 16.dp, vertical = 6.dp)
                    ) {
                        Text(
                            text = if (voiceListeningState == VoiceListeningState.RECORDING_SPEECH) "🎙 Mendengarkan suara..." else "⏳ Menerjemahkan ke teks...",
                            color = Color.White,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.weight(1f))

            // Subtitle Bubble: Clean solid white card with 90% opacity and neutral border
            if (chatResponse.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .background(Color.White.copy(alpha = 0.90f))
                        .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(20.dp))
                        .padding(horizontal = 20.dp, vertical = 14.dp)
                ) {
                    Text(
                        text = chatResponse,
                        color = Color(0xFF0F172A),
                        textAlign = TextAlign.Center,
                        fontSize = 15.sp,
                        lineHeight = 22.sp
                    )
                }
            }

            // BottomBar: Solid capsule with 90% opacity and neutral styling
            BottomBar(
                modifier = Modifier,
                characterName = personaState.characterName,
                enabled = !isThinking,
                pendingImagePath = pendingImage?.cachePath,
                isProcessingImage = isProcessingImage,
                onCameraClick = {
                    val granted = ContextCompat.checkSelfPermission(
                        context,
                        Manifest.permission.CAMERA
                    ) == PackageManager.PERMISSION_GRANTED
                    hasCameraPermission = granted
                    if (granted) {
                        showCameraOverlay = true
                    } else {
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                    }
                },
                onClearImage = { chatViewModel.clearPendingImage() },
                onTypingChanged = { chatViewModel.onUserTypingChanged(it) },
                onSendClick = { prompt ->
                    chatViewModel.sendMessage(prompt)
                }
            )
        }

        // 3. Chat History Modal (Solid Neutral Card)
        if (showChatOverlay) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(contentPadding)
                    .padding(16.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color(0xFFF8FAFC))
                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(20.dp))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Log Obrolan & Jaringan",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0F172A)
                        )
                        IconButton(onClick = { showChatOverlay = false }) {
                            Icon(Icons.Filled.Close, contentDescription = "Close", tint = Color(0xFF0F172A))
                        }
                    }
                    HorizontalDivider(color = Color(0xFFE2E8F0), modifier = Modifier.padding(vertical = 8.dp))
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(top = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(chatHistory.filter { it.role != "system" }) { msg ->
                            val isUser = msg.role == "user"
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(if (isUser) Color(0xFFF1F5F9) else Color.White)
                                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(14.dp))
                                    .padding(14.dp)
                            ) {
                                Column {
                                    Text(
                                        text = if (isUser) "JUNA / NETWORK" else "CLARA",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (isUser) Color(0xFF475569) else Color(0xFF0F172A)
                                    )
                                    Spacer(modifier = Modifier.height(4.dp))
                                    val msgImagePath = msg.imagePath
                                    if (!msgImagePath.isNullOrBlank()) {
                                        val msgBitmap = remember(msgImagePath) {
                                            runCatching {
                                                val opts = BitmapFactory.Options().apply { inSampleSize = 2 }
                                                BitmapFactory.decodeFile(msgImagePath, opts)?.asImageBitmap()
                                            }.getOrNull()
                                        }
                                        if (msgBitmap != null) {
                                            Image(
                                                bitmap = msgBitmap,
                                                contentDescription = "Lampiran gambar",
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier
                                                    .padding(bottom = 6.dp)
                                                    .size(140.dp)
                                                    .clip(RoundedCornerShape(10.dp))
                                                    .border(1.dp, Color(0xFFCBD5E1), RoundedCornerShape(10.dp))
                                            )
                                        }
                                    }
                                    Text(
                                        text = msg.content.orEmpty(),
                                        color = Color(0xFF0F172A),
                                        fontSize = 14.sp,
                                        lineHeight = 20.sp
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // 4. Clara Settings Hub (Modular Solid Neutral Cards)
        if (showSettingsHub) {
            var charNameInput by remember(personaState) { mutableStateOf(personaState.characterName) }
            var userNameInput by remember(personaState) { mutableStateOf(personaState.userName) }
            var personalityInput by remember(personaState) { mutableStateOf(personaState.personality) }
            var appearanceInput by remember(personaState) { mutableStateOf(personaState.visualAppearance) }
            var roleInput by remember(personaState) { mutableStateOf(personaState.roleRelationship) }
            var guidelinesInput by remember(personaState) { mutableStateOf(personaState.additionalGuidelines) }
            var showPersonaSavedNotice by remember { mutableStateOf(false) }

            val currentEditingPersona = CharacterPersona(
                characterName = charNameInput,
                userName = userNameInput,
                personality = personalityInput,
                visualAppearance = appearanceInput,
                roleRelationship = roleInput,
                additionalGuidelines = guidelinesInput
            )
            val hasPersonaChanges = currentEditingPersona != personaState

            var serverUrlInput by remember { mutableStateOf(chatViewModel.prefs.baseServerUrl) }
            var llmUrlInput by remember { mutableStateOf(chatViewModel.prefs.llmServerUrl) }
            var searchUrlInput by remember { mutableStateOf(chatViewModel.prefs.searchServerUrl) }
            var ttsSidInput by remember(chatViewModel.currentModelId, chatViewModel.current2dImageId, avatarRenderMode) {
                mutableStateOf(chatViewModel.currentTtsSid.toString())
            }
            var customWakeWordInput by remember(chatViewModel.customWakeWord) {
                mutableStateOf(chatViewModel.customWakeWord)
            }
            var sensitivityValue by remember(chatViewModel.wakeWordSensitivity) {
                mutableStateOf(chatViewModel.wakeWordSensitivity)
            }
            var directReceiver by remember { mutableStateOf("default") }
            var directContent by remember { mutableStateOf("") }

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(contentPadding)
                    .padding(14.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color(0xFFF8FAFC))
                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(20.dp))
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp)
                        .verticalScroll(rememberScrollState())
                ) {
                    // Modal Header
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Settings",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0F172A)
                        )
                        IconButton(onClick = { showSettingsHub = false }) {
                            Icon(Icons.Filled.Close, contentDescription = "Close", tint = Color(0xFF0F172A))
                        }
                    }

                    HorizontalDivider(color = Color(0xFFE2E8F0), modifier = Modifier.padding(top = 8.dp, bottom = 14.dp))

                    // ==========================================
                    // CARD 0: GENERAL (MEMORY GUARDRAILS)
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "General",
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F172A),
                                fontSize = 16.sp
                            )

                            Spacer(modifier = Modifier.height(12.dp))

                            // Enable Local Memory toggle
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { chatViewModel.setEnableLocalMemory(!enableLocalMemory) },
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Psychology,
                                            contentDescription = null,
                                            tint = Color(0xFF0F172A),
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Text(
                                            text = "Enable Local Memory",
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 14.sp,
                                            color = Color(0xFF0F172A)
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Text(
                                        text = "Allow AI to read and save notes locally in workspace/memory (zero background cost)",
                                        fontSize = 12.sp,
                                        color = Color(0xFF64748B),
                                        lineHeight = 16.sp
                                    )
                                }
                                Checkbox(
                                    checked = enableLocalMemory,
                                    onCheckedChange = { chatViewModel.setEnableLocalMemory(it) },
                                    colors = CheckboxDefaults.colors(
                                        checkedColor = Color(0xFF18181B),
                                        uncheckedColor = Color(0xFF94A3B8),
                                        checkmarkColor = Color.White
                                    )
                                )
                            }

                            AnimatedVisibility(visible = enableLocalMemory) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 12.dp, start = 4.dp)
                                        .height(IntrinsicSize.Min)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .width(2.dp)
                                            .fillMaxHeight()
                                            .background(Color(0xFFE2E8F0))
                                    )
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable {
                                                    chatViewModel.setAutoSummarizeBackground(!autoSummarizeBackground)
                                                },
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                Text(
                                                    text = "Auto-Summarize Chats in Background",
                                                    fontWeight = FontWeight.SemiBold,
                                                    fontSize = 13.sp,
                                                    color = Color(0xFF0F172A)
                                                )
                                                Spacer(modifier = Modifier.height(2.dp))
                                                Text(
                                                    text = "Automatically record and summarize past chats when idle or when the AI starts (pauses if you chat)",
                                                    fontSize = 11.5.sp,
                                                    color = Color(0xFF64748B),
                                                    lineHeight = 15.sp
                                                )
                                            }
                                            Checkbox(
                                                checked = autoSummarizeBackground,
                                                onCheckedChange = { chatViewModel.setAutoSummarizeBackground(it) },
                                                colors = CheckboxDefaults.colors(
                                                    checkedColor = Color(0xFF18181B),
                                                    uncheckedColor = Color(0xFF94A3B8),
                                                    checkmarkColor = Color.White
                                                )
                                            )
                                        }

                                        Spacer(modifier = Modifier.height(10.dp))

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            val pendingLabel = if (memorySnapshot.pendingCount == 1) {
                                                "1 pending session"
                                            } else {
                                                "${memorySnapshot.pendingCount} pending sessions"
                                            }
                                            Text(
                                                text = pendingLabel,
                                                fontSize = 12.sp,
                                                color = Color(0xFF475569),
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .padding(end = 8.dp)
                                            )
                                            Button(
                                                onClick = { chatViewModel.summarizePendingMemoryNow() },
                                                enabled = !isDistilling && !isThinking,
                                                shape = RoundedCornerShape(10.dp),
                                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B)),
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                                modifier = Modifier.heightIn(min = 34.dp)
                                            ) {
                                                if (isDistilling) {
                                                    CircularProgressIndicator(
                                                        color = Color.White,
                                                        strokeWidth = 2.dp,
                                                        modifier = Modifier.size(14.dp)
                                                    )
                                                    Spacer(modifier = Modifier.width(6.dp))
                                                    Text(
                                                        text = "Summarizing...",
                                                        fontSize = 12.sp,
                                                        color = Color.White,
                                                        maxLines = 1,
                                                        softWrap = false
                                                    )
                                                } else {
                                                    Icon(
                                                        imageVector = Icons.Filled.PlayArrow,
                                                        contentDescription = null,
                                                        tint = Color.White,
                                                        modifier = Modifier.size(16.dp)
                                                    )
                                                    Spacer(modifier = Modifier.width(4.dp))
                                                    Text(
                                                        text = "Summarize",
                                                        fontSize = 12.sp,
                                                        fontWeight = FontWeight.SemiBold,
                                                        color = Color.White,
                                                        maxLines = 1,
                                                        softWrap = false
                                                    )
                                                }
                                            }
                                        }

                                        if (!lastDistillError.isNullOrBlank()) {
                                            Spacer(modifier = Modifier.height(8.dp))
                                            Text(
                                                text = lastDistillError.orEmpty(),
                                                fontSize = 11.5.sp,
                                                color = Color(0xFFB45309),
                                                lineHeight = 15.sp
                                            )
                                        }

                                        Spacer(modifier = Modifier.height(10.dp))

                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(Color(0xFFFFFBEB))
                                                .border(1.dp, Color(0xFFFDE68A), RoundedCornerShape(10.dp))
                                                .padding(10.dp)
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.Top,
                                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.WarningAmber,
                                                    contentDescription = null,
                                                    tint = Color(0xFFD97706),
                                                    modifier = Modifier.size(16.dp).padding(top = 1.dp)
                                                )
                                                Text(
                                                    text = "Background auto-summary uses 1 LLM request per meaningful session (very short chats are skipped at 0 tokens). Turn off if using strict paid Cloud APIs.",
                                                    fontSize = 11.sp,
                                                    color = Color(0xFF92400E),
                                                    lineHeight = 15.sp
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // ==========================================
                    // CARD 1: CHARACTER & PERSONA
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "Character & Persona",
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F172A),
                                fontSize = 16.sp
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            // Row: Character Name & User Name side-by-side
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Character Name",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = Color(0xFF475569),
                                        modifier = Modifier.padding(bottom = 4.dp)
                                    )
                                    OutlinedTextField(
                                        value = charNameInput,
                                        onValueChange = { charNameInput = it },
                                        singleLine = true,
                                        shape = RoundedCornerShape(10.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = Color(0xFF18181B),
                                            unfocusedBorderColor = Color(0xFFD1D5DB),
                                            focusedTextColor = Color(0xFF000000),
                                            unfocusedTextColor = Color(0xFF000000)
                                        ),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "User Name",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = Color(0xFF475569),
                                        modifier = Modifier.padding(bottom = 4.dp)
                                    )
                                    OutlinedTextField(
                                        value = userNameInput,
                                        onValueChange = { userNameInput = it },
                                        singleLine = true,
                                        shape = RoundedCornerShape(10.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = Color(0xFF18181B),
                                            unfocusedBorderColor = Color(0xFFD1D5DB),
                                            focusedTextColor = Color(0xFF000000),
                                            unfocusedTextColor = Color(0xFF000000)
                                        ),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))

                            // Personality
                            Text(
                                text = "Personality",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color(0xFF475569),
                                modifier = Modifier.padding(bottom = 4.dp)
                            )
                            OutlinedTextField(
                                value = personalityInput,
                                onValueChange = { personalityInput = it },
                                minLines = 2,
                                maxLines = 4,
                                shape = RoundedCornerShape(10.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFF18181B),
                                    unfocusedBorderColor = Color(0xFFD1D5DB),
                                    focusedTextColor = Color(0xFF000000),
                                    unfocusedTextColor = Color(0xFF000000)
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(10.dp))

                            // Visual Appearance
                            Text(
                                text = "Visual Appearance",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color(0xFF475569),
                                modifier = Modifier.padding(bottom = 4.dp)
                            )
                            OutlinedTextField(
                                value = appearanceInput,
                                onValueChange = { appearanceInput = it },
                                minLines = 2,
                                maxLines = 4,
                                shape = RoundedCornerShape(10.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFF18181B),
                                    unfocusedBorderColor = Color(0xFFD1D5DB),
                                    focusedTextColor = Color(0xFF000000),
                                    unfocusedTextColor = Color(0xFF000000)
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(10.dp))

                            // Role & Working Relationship
                            Text(
                                text = "Role & Working Relationship",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color(0xFF475569),
                                modifier = Modifier.padding(bottom = 4.dp)
                            )
                            OutlinedTextField(
                                value = roleInput,
                                onValueChange = { roleInput = it },
                                minLines = 2,
                                maxLines = 4,
                                shape = RoundedCornerShape(10.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFF18181B),
                                    unfocusedBorderColor = Color(0xFFD1D5DB),
                                    focusedTextColor = Color(0xFF000000),
                                    unfocusedTextColor = Color(0xFF000000)
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(10.dp))

                            // Additional Guidelines
                            Text(
                                text = "Additional Guidelines",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color(0xFF475569),
                                modifier = Modifier.padding(bottom = 4.dp)
                            )
                            OutlinedTextField(
                                value = guidelinesInput,
                                onValueChange = { guidelinesInput = it },
                                minLines = 2,
                                maxLines = 4,
                                shape = RoundedCornerShape(10.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFF18181B),
                                    unfocusedBorderColor = Color(0xFFD1D5DB),
                                    focusedTextColor = Color(0xFF000000),
                                    unfocusedTextColor = Color(0xFF000000)
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )

                            // Dirty State Action Buttons (Cancel & Save)
                            AnimatedVisibility(visible = hasPersonaChanges) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 14.dp),
                                    horizontalArrangement = Arrangement.End,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            charNameInput = personaState.characterName
                                            userNameInput = personaState.userName
                                            personalityInput = personaState.personality
                                            appearanceInput = personaState.visualAppearance
                                            roleInput = personaState.roleRelationship
                                            guidelinesInput = personaState.additionalGuidelines
                                        },
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, Color(0xFFD1D5DB))
                                    ) {
                                        Text("Cancel", color = Color(0xFF475569), fontSize = 13.sp)
                                    }
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Button(
                                        onClick = {
                                            chatViewModel.updatePersona(currentEditingPersona)
                                            showPersonaSavedNotice = true
                                        },
                                        shape = RoundedCornerShape(10.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B))
                                    ) {
                                        Text("Save", color = Color.White, fontSize = 13.sp)
                                    }
                                }
                            }

                            // Temporary Saved notification (fades after 2.5s)
                            LaunchedEffect(showPersonaSavedNotice) {
                                if (showPersonaSavedNotice) {
                                    delay(2500)
                                    showPersonaSavedNotice = false
                                }
                            }
                            AnimatedVisibility(visible = showPersonaSavedNotice) {
                                Text(
                                    text = "✓ Persona saved successfully",
                                    color = Color(0xFF16A34A),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Medium,
                                    modifier = Modifier.padding(top = 8.dp)
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // ==========================================
                    // CARD 2: CHARACTER APPEARANCE (3D VRM / 2D IMAGE)
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            val is2dMode = avatarRenderMode == AvatarRenderMode.IMAGE_2D

                            // Header Row
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Character Appearance",
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0F172A),
                                    fontSize = 16.sp,
                                    modifier = Modifier
                                        .weight(1f)
                                        .padding(end = 8.dp)
                                )
                                IconButton(
                                    onClick = { chatViewModel.refreshModelLists() },
                                    modifier = Modifier.size(36.dp)
                                ) {
                                    Icon(
                                        Icons.Filled.Refresh,
                                        contentDescription = "Refresh",
                                        tint = Color(0xFF64748B),
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            // Segmented Mode Switcher: 3D VRM | 2D Image
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFFF1F5F9))
                                    .padding(4.dp),
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                val modes = listOf(
                                    Triple(AvatarRenderMode.VRM_3D, "3D VRM", Icons.Filled.ViewInAr),
                                    Triple(AvatarRenderMode.IMAGE_2D, "2D Image", Icons.Filled.Image)
                                )
                                modes.forEach { (mode, label, icon) ->
                                    val selected = avatarRenderMode == mode
                                    Row(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(9.dp))
                                            .background(if (selected) Color.White else Color.Transparent)
                                            .clickable { chatViewModel.switchAvatarRenderMode(mode) }
                                            .padding(vertical = 8.dp, horizontal = 10.dp),
                                        horizontalArrangement = Arrangement.Center,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(
                                            imageVector = icon,
                                            contentDescription = label,
                                            tint = if (selected) Color(0xFF0F172A) else Color(0xFF64748B),
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = label,
                                            fontSize = 13.sp,
                                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                            color = if (selected) Color(0xFF0F172A) else Color(0xFF64748B),
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                        if (selected) {
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Box(
                                                modifier = Modifier
                                                    .size(6.dp)
                                                    .clip(CircleShape)
                                                    .background(Color(0xFF0F172A))
                                            )
                                        }
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = if (is2dMode) {
                                        "2D avatars are loaded from local models/images/"
                                    } else {
                                        "Models are loaded from local models/3d/"
                                    },
                                    fontSize = 12.sp,
                                    color = Color(0xFF64748B),
                                    lineHeight = 16.sp,
                                    modifier = Modifier
                                        .weight(1f)
                                        .padding(end = 10.dp)
                                )
                                Button(
                                    onClick = {
                                        if (is2dMode) {
                                            pick2dAvatarLauncher.launch(
                                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                            )
                                        } else {
                                            pick3dModelLauncher.launch(arrayOf("*/*"))
                                        }
                                    },
                                    shape = RoundedCornerShape(20.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B)),
                                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                                    modifier = Modifier.heightIn(min = 36.dp)
                                ) {
                                    Text(
                                        text = if (is2dMode) "+ Import Image" else "+ Import VRM",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White,
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                }
                            }

                            if (is2dMode) {
                                Spacer(modifier = Modifier.height(12.dp))

                                // Idle Brightness Control Card
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(Color(0xFFF8FAFC))
                                        .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                        .padding(12.dp)
                                ) {
                                    Column {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "Idle Brightness (Dimmed when silent)",
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Medium,
                                                color = Color(0xFF0F172A),
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .padding(end = 8.dp)
                                            )
                                            Text(
                                                text = "${(chatViewModel.pngIdleBrightness * 100).toInt()}%",
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = Color(0xFF475569),
                                                maxLines = 1,
                                                softWrap = false
                                            )
                                        }
                                        Slider(
                                            value = chatViewModel.pngIdleBrightness,
                                            onValueChange = { chatViewModel.updatePngIdleBrightness(it) },
                                            valueRange = 0.1f..1f,
                                            thumb = {
                                                SliderDefaults.Thumb(
                                                    interactionSource = remember { MutableInteractionSource() },
                                                    thumbSize = DpSize(18.dp, 18.dp),
                                                    colors = SliderDefaults.colors(thumbColor = Color(0xFF18181B))
                                                )
                                            },
                                            colors = SliderDefaults.colors(
                                                activeTrackColor = Color(0xFF18181B),
                                                inactiveTrackColor = Color(0xFFE2E8F0)
                                            )
                                        )
                                        Text(
                                            text = "3D OpenGL is disabled in 2D mode. Character lights up to 100% when speaking.",
                                            fontSize = 11.sp,
                                            color = Color(0xFF64748B)
                                        )
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            // Avatar Items List (3D Models or 2D Images)
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (is2dMode) {
                                    available2dImages.forEach { item ->
                                        AvatarListItemRow(
                                            displayName = item.displayName,
                                            isSelected = item.id == chatViewModel.current2dImageId,
                                            isBuiltIn = item.isBuiltIn,
                                            onSelect = { chatViewModel.select2dImage(item.id) },
                                            onDelete = { chatViewModel.delete2dImage(item) }
                                        )
                                    }
                                } else {
                                    available3dModels.forEach { item ->
                                        AvatarListItemRow(
                                            displayName = item.displayName,
                                            isSelected = item.id == chatViewModel.currentModelId,
                                            isBuiltIn = item.isBuiltIn,
                                            onSelect = { chatViewModel.select3dModel(item.id) },
                                            onDelete = { chatViewModel.delete3dModel(item) }
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // ==========================================
                    // CARD 3: VOICE & AUDIO
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "Voice & Audio",
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F172A),
                                fontSize = 16.sp
                            )

                            Spacer(modifier = Modifier.height(14.dp))

                            // TTS Audio Volume
                            var volumeValue by remember { mutableStateOf(chatViewModel.ttsVolume) }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "TTS Audio Volume",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = Color(0xFF0F172A)
                                )
                                Text(
                                    text = "${(volumeValue * 100).toInt()}%",
                                    fontSize = 13.sp,
                                    color = Color(0xFF64748B)
                                )
                            }
                            Slider(
                                value = volumeValue,
                                onValueChange = {
                                    volumeValue = it
                                    chatViewModel.updateTtsVolume(it)
                                },
                                valueRange = 0f..1f,
                                thumb = {
                                    SliderDefaults.Thumb(
                                        interactionSource = remember { MutableInteractionSource() },
                                        thumbSize = DpSize(18.dp, 18.dp),
                                        colors = SliderDefaults.colors(thumbColor = Color(0xFF18181B))
                                    )
                                },
                                track = { sliderState ->
                                    SliderDefaults.Track(
                                        sliderState = sliderState,
                                        colors = SliderDefaults.colors(
                                            activeTrackColor = Color(0xFF18181B),
                                            inactiveTrackColor = Color(0xFFE2E8F0)
                                        ),
                                        modifier = Modifier.height(4.dp)
                                    )
                                },
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(10.dp))

                            // Voice Pitch / Detune
                            var pitchValue by remember { mutableStateOf(chatViewModel.voicePitch.toFloat()) }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Voice Pitch / Detune",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = Color(0xFF0F172A)
                                )
                                Text(
                                    text = "${pitchValue.toInt()}",
                                    fontSize = 13.sp,
                                    color = Color(0xFF64748B)
                                )
                            }
                            Slider(
                                value = pitchValue,
                                onValueChange = {
                                    pitchValue = it
                                    chatViewModel.updateVoicePitch(it.toInt())
                                },
                                valueRange = 50f..150f,
                                thumb = {
                                    SliderDefaults.Thumb(
                                        interactionSource = remember { MutableInteractionSource() },
                                        thumbSize = DpSize(18.dp, 18.dp),
                                        colors = SliderDefaults.colors(thumbColor = Color(0xFF18181B))
                                    )
                                },
                                track = { sliderState ->
                                    SliderDefaults.Track(
                                        sliderState = sliderState,
                                        colors = SliderDefaults.colors(
                                            activeTrackColor = Color(0xFF18181B),
                                            inactiveTrackColor = Color(0xFFE2E8F0)
                                        ),
                                        modifier = Modifier.height(4.dp)
                                    )
                                },
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(14.dp))

                            // TTS Sound ID (SID)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "TTS Sound ID (SID)",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = Color(0xFF0F172A)
                                )
                                Text(
                                    text = "ID: ${chatViewModel.currentTtsSid}",
                                    fontSize = 13.sp,
                                    color = Color(0xFF64748B)
                                )
                            }
                            Spacer(modifier = Modifier.height(6.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                OutlinedTextField(
                                    value = ttsSidInput,
                                    onValueChange = { input ->
                                        ttsSidInput = input.filter { it.isDigit() }
                                    },
                                    placeholder = { Text("0") },
                                    singleLine = true,
                                    shape = RoundedCornerShape(10.dp),
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = Color(0xFF18181B),
                                        unfocusedBorderColor = Color(0xFFD1D5DB),
                                        focusedTextColor = Color(0xFF000000),
                                        unfocusedTextColor = Color(0xFF000000)
                                    ),
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    onClick = {
                                        val sid = ttsSidInput.toIntOrNull() ?: 0
                                        chatViewModel.updateTtsSid(sid)
                                    },
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B)),
                                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp)
                                ) {
                                    Text("Set SID", color = Color.White, fontSize = 13.sp)
                                }
                            }

                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = "Speaker voice model ID for backend TTS (Default: 0).",
                                fontSize = 12.sp,
                                color = Color(0xFF64748B)
                            )

                            // Divider between TTS and Wake Word
                            Spacer(modifier = Modifier.height(14.dp))
                            HorizontalDivider(color = Color(0xFFF1F5F9))
                            Spacer(modifier = Modifier.height(14.dp))

                            // Wake Word Listening Header Row
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Wake Word Listening",
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF0F172A),
                                        fontSize = 14.sp
                                    )
                                    Text(
                                        text = "Automatically start listening when call word is spoken.",
                                        fontSize = 12.sp,
                                        color = Color(0xFF64748B),
                                        modifier = Modifier.padding(top = 2.dp)
                                    )
                                }

                                val hasMicPermission = ContextCompat.checkSelfPermission(
                                    context,
                                    android.Manifest.permission.RECORD_AUDIO
                                ) == PackageManager.PERMISSION_GRANTED

                                Box(
                                    modifier = Modifier
                                        .size(24.dp)
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(if (chatViewModel.wakeWordEnabled) Color(0xFF18181B) else Color.White)
                                        .border(
                                            1.5.dp,
                                            if (chatViewModel.wakeWordEnabled) Color(0xFF18181B) else Color(0xFFCBD5E1),
                                            RoundedCornerShape(6.dp)
                                        )
                                        .clickable {
                                            if (!chatViewModel.wakeWordEnabled) {
                                                if (hasMicPermission) {
                                                    chatViewModel.updateWakeWordEnabled(true)
                                                } else {
                                                    micPermissionLauncher.launch(android.Manifest.permission.RECORD_AUDIO)
                                                }
                                            } else {
                                                chatViewModel.updateWakeWordEnabled(false)
                                            }
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (chatViewModel.wakeWordEnabled) {
                                        Icon(
                                            imageVector = Icons.Filled.Check,
                                            contentDescription = "Active",
                                            tint = Color.White,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                }
                            }

                            // Collapsible Section (Only visible when wakeWordEnabled is true)
                            AnimatedVisibility(visible = chatViewModel.wakeWordEnabled) {
                                Column(modifier = Modifier.padding(top = 14.dp)) {
                                    // Call Name / Wake Word label
                                    Text(
                                        text = "Call Name / Wake Word",
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF0F172A),
                                        fontSize = 13.sp,
                                        modifier = Modifier.fillMaxWidth(),
                                        textAlign = TextAlign.Center
                                    )
                                    Spacer(modifier = Modifier.height(6.dp))

                                    // Call Name Input Field
                                    OutlinedTextField(
                                        value = customWakeWordInput,
                                        onValueChange = { input ->
                                            customWakeWordInput = input.lowercase()
                                            chatViewModel.updateCustomWakeWord(input)
                                        },
                                        placeholder = {
                                            Text(
                                                text = personaState.characterName.lowercase(),
                                                color = Color(0xFF94A3B8),
                                                fontSize = 13.sp
                                            )
                                        },
                                        singleLine = true,
                                        shape = RoundedCornerShape(10.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = Color(0xFF18181B),
                                            unfocusedBorderColor = Color(0xFFD1D5DB),
                                            focusedTextColor = Color(0xFF000000),
                                            unfocusedTextColor = Color(0xFF000000)
                                        ),
                                        modifier = Modifier.fillMaxWidth()
                                    )

                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        text = "Leave empty to automatically use character name:\n${personaState.characterName.lowercase()}",
                                        fontSize = 12.sp,
                                        color = Color(0xFF64748B),
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.fillMaxWidth()
                                    )

                                    Spacer(modifier = Modifier.height(14.dp))

                                    // WAKE WORD OFFLINE VOCABULARY NOTICE Box
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(Color(0xFFF8FAFC))
                                            .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                            .padding(14.dp)
                                    ) {
                                        Column {
                                            Text(
                                                text = "WAKE WORD OFFLINE VOCABULARY NOTICE",
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFF1E293B),
                                                fontSize = 12.sp,
                                                modifier = Modifier.fillMaxWidth(),
                                                textAlign = TextAlign.Center
                                            )
                                            Spacer(modifier = Modifier.height(8.dp))
                                            Text(
                                                text = "The local speech engine (Vosk) uses an offline English vocabulary. Standard English words or common names work best.",
                                                fontSize = 12.sp,
                                                color = Color(0xFF475569),
                                                lineHeight = 17.sp
                                            )
                                            Spacer(modifier = Modifier.height(8.dp))
                                            Text(
                                                text = "If your character uses a unique, fantasy, or non-English name (e.g. anime names), Vosk might not recognize it. In that case, you can set a custom English call name below.",
                                                fontSize = 12.sp,
                                                color = Color(0xFF475569),
                                                lineHeight = 17.sp
                                            )
                                            Spacer(modifier = Modifier.height(10.dp))
                                            Column(
                                                horizontalAlignment = Alignment.Start,
                                                verticalArrangement = Arrangement.spacedBy(8.dp)
                                            ) {
                                                Text(
                                                    text = "Quick suggestions:",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Medium,
                                                    color = Color(0xFF1E293B)
                                                )
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(8.dp),

                                                ) {
                                                    listOf("assistant", "computer").forEach { suggestion ->
                                                        Box(
                                                            modifier = Modifier
                                                                .clip(RoundedCornerShape(8.dp))
                                                                .background(Color.White)
                                                                .border(1.dp, Color(0xFFCBD5E1), RoundedCornerShape(8.dp))
                                                                .clickable {
                                                                    customWakeWordInput = suggestion
                                                                    chatViewModel.updateCustomWakeWord(suggestion)
                                                                }
                                                                .padding(horizontal = 10.dp, vertical = 4.dp)
                                                        ) {
                                                            Text(
                                                                text = suggestion,
                                                                fontSize = 12.sp,
                                                                fontFamily = FontFamily.Monospace,
                                                                color = Color(0xFF1E293B)
                                                            )
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    Spacer(modifier = Modifier.height(14.dp))

                                    // Wake Word Sensitivity
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "Wake Word Sensitivity",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Medium,
                                            color = Color(0xFF0F172A)
                                        )
                                        Text(
                                            text = "${(sensitivityValue * 100).toInt()}%",
                                            fontSize = 13.sp,
                                            color = Color(0xFF64748B)
                                        )
                                    }
                                    Slider(
                                        value = sensitivityValue,
                                        onValueChange = {
                                            sensitivityValue = it
                                            chatViewModel.updateWakeWordSensitivity(it)
                                        },
                                        valueRange = 0.5f..1.0f,
                                        thumb = {
                                            SliderDefaults.Thumb(
                                                interactionSource = remember { MutableInteractionSource() },
                                                thumbSize = DpSize(18.dp, 18.dp),
                                                colors = SliderDefaults.colors(thumbColor = Color(0xFF18181B))
                                            )
                                        },
                                        track = { sliderState ->
                                            SliderDefaults.Track(
                                                sliderState = sliderState,
                                                colors = SliderDefaults.colors(
                                                    activeTrackColor = Color(0xFF18181B),
                                                    inactiveTrackColor = Color(0xFFE2E8F0)
                                                ),
                                                modifier = Modifier.height(4.dp)
                                            )
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // ==========================================
                    // CARD 4: LLM RUNNER (HYBRID LOCAL & CLOUD)
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        var showAddCloudForm by remember { mutableStateOf(false) }
                        var selectedProvider by remember { mutableStateOf(LlmProviders.GROQ) }
                        var providerDropdownExpanded by remember { mutableStateOf(false) }
                        var cloudModelNameInput by remember { mutableStateOf("") }
                        var cloudApiKeyInput by remember { mutableStateOf("") }
                        var showCloudApiKey by remember { mutableStateOf(false) }
                        var cloudAliasInput by remember { mutableStateOf("") }
                        var cloudCustomBaseUrlInput by remember { mutableStateOf("") }

                        val activePreset = cloudPresets.find { it.id == activeCloudPresetId }
                        val activeBadgeText = when (llmRunnerMode) {
                            LlmRunnerMode.CLOUD -> activePreset?.displayName ?: "No Cloud Model"
                            LlmRunnerMode.LOCAL -> loadedGgufModel?.fileName
                                ?.removeSuffix(".litertlm")
                                ?.removeSuffix(".task")
                                ?: "No Local Model"
                        }

                        Column(modifier = Modifier.padding(16.dp)) {
                            // Top Header Row: Title + Active Badge
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "LLM Runner",
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0F172A),
                                    fontSize = 16.sp
                                )
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(20.dp))
                                        .background(Color(0xFF18181B))
                                        .padding(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Icon(
                                        imageVector = if (llmRunnerMode == LlmRunnerMode.CLOUD) Icons.Filled.Cloud else Icons.Filled.Memory,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(13.dp)
                                    )
                                    Text(
                                        text = "Active: $activeBadgeText",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.widthIn(max = 155.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            // Segmented Tab Switcher: Local vs Cloud API
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFFF1F5F9))
                                    .padding(4.dp),
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                val isLocal = llmRunnerMode == LlmRunnerMode.LOCAL
                                Row(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(if (isLocal) Color.White else Color.Transparent)
                                        .clickable {
                                            showAddCloudForm = false
                                            chatViewModel.switchLlmRunnerMode(LlmRunnerMode.LOCAL)
                                        }
                                        .padding(vertical = 8.dp),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Memory,
                                        contentDescription = null,
                                        tint = if (isLocal) Color(0xFF0F172A) else Color(0xFF64748B),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = "Local",
                                        fontSize = 13.sp,
                                        fontWeight = if (isLocal) FontWeight.Bold else FontWeight.Medium,
                                        color = if (isLocal) Color(0xFF0F172A) else Color(0xFF64748B)
                                    )
                                    if (isLocal) {
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Box(
                                            modifier = Modifier
                                                .size(6.dp)
                                                .clip(CircleShape)
                                                .background(Color(0xFF0F172A))
                                        )
                                    }
                                }

                                val isCloud = llmRunnerMode == LlmRunnerMode.CLOUD
                                Row(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(if (isCloud) Color.White else Color.Transparent)
                                        .clickable { chatViewModel.switchLlmRunnerMode(LlmRunnerMode.CLOUD) }
                                        .padding(vertical = 8.dp),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Cloud,
                                        contentDescription = null,
                                        tint = if (isCloud) Color(0xFF0F172A) else Color(0xFF64748B),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = "Cloud API",
                                        fontSize = 13.sp,
                                        fontWeight = if (isCloud) FontWeight.Bold else FontWeight.Medium,
                                        color = if (isCloud) Color(0xFF0F172A) else Color(0xFF64748B)
                                    )
                                    if (isCloud) {
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Box(
                                            modifier = Modifier
                                                .size(6.dp)
                                                .clip(CircleShape)
                                                .background(Color(0xFF0F172A))
                                        )
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(14.dp))

                            if (llmRunnerMode == LlmRunnerMode.LOCAL) {
                                // ------------------------------------------
                                // LOCAL TAB CONTENT (.litertlm / .task)
                                // ------------------------------------------
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Memory,
                                                contentDescription = null,
                                                tint = Color(0xFF0F172A),
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Text(
                                                text = "Local Model Presets",
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFF0F172A),
                                                fontSize = 14.sp
                                            )
                                        }
                                        Text(
                                            text = "On-device LiteRT-LM (.litertlm / .task).",
                                            fontSize = 12.sp,
                                            color = Color(0xFF64748B),
                                            modifier = Modifier.padding(top = 2.dp)
                                        )
                                    }
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(Color(0xFFF1F5F9))
                                            .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(10.dp))
                                            .clickable { pickGgufModelLauncher.launch(arrayOf("*/*")) }
                                            .padding(horizontal = 12.dp, vertical = 7.dp)
                                    ) {
                                        Text(
                                            text = "+ Add Model",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = Color(0xFF0F172A)
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                if (availableGgufModels.isEmpty()) {
                                    Text(
                                        text = "Belum ada model .litertlm. Ketuk '+ Add Model' untuk impor.",
                                        fontSize = 12.sp,
                                        color = Color(0xFF94A3B8),
                                        modifier = Modifier.padding(vertical = 8.dp)
                                    )
                                } else {
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        availableGgufModels.forEach { modelInfo ->
                                            val isSelected = loadedGgufModel?.filePath == modelInfo.filePath
                                            Box(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(10.dp))
                                                    .background(if (isSelected) Color(0xFFF8FAFC) else Color.White)
                                                    .border(
                                                        width = if (isSelected) 1.5.dp else 1.dp,
                                                        color = if (isSelected) Color(0xFF18181B) else Color(0xFFE2E8F0),
                                                        shape = RoundedCornerShape(10.dp)
                                                    )
                                                    .clickable { chatViewModel.selectGgufModel(modelInfo.filePath) }
                                                    .padding(horizontal = 14.dp, vertical = 10.dp)
                                            ) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                        Row(
                                                            verticalAlignment = Alignment.CenterVertically,
                                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                                        ) {
                                                            Text(
                                                                text = modelInfo.fileName,
                                                                fontSize = 13.sp,
                                                                fontWeight = FontWeight.Bold,
                                                                color = Color(0xFF0F172A),
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis,
                                                                modifier = Modifier.weight(1f, fill = false)
                                                            )
                                                            if (isSelected) {
                                                                Box(
                                                                    modifier = Modifier
                                                                        .clip(RoundedCornerShape(6.dp))
                                                                        .background(Color(0xFF18181B))
                                                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                                                ) {
                                                                    Text(
                                                                        text = "ACTIVE",
                                                                        fontSize = 10.sp,
                                                                        fontWeight = FontWeight.Bold,
                                                                        color = Color.White
                                                                    )
                                                                }
                                                            }
                                                        }
                                                        Text(
                                                            text = "${modelInfo.sizeMb} MB • ${modelInfo.architecture}",
                                                            fontSize = 11.sp,
                                                            color = Color(0xFF64748B),
                                                            modifier = Modifier.padding(top = 2.dp)
                                                        )
                                                    }
                                                    IconButton(
                                                        onClick = { chatViewModel.deleteLocalLlmModel(modelInfo) },
                                                        modifier = Modifier.size(30.dp)
                                                    ) {
                                                        Icon(
                                                            imageVector = Icons.Filled.Delete,
                                                            contentDescription = "Delete Model",
                                                            tint = Color(0xFF94A3B8),
                                                            modifier = Modifier.size(18.dp)
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            } else {
                                // ------------------------------------------
                                // CLOUD API TAB CONTENT
                                // ------------------------------------------
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Cloud,
                                                contentDescription = null,
                                                tint = Color(0xFF0F172A),
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Text(
                                                text = "Cloud Model Presets",
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFF0F172A),
                                                fontSize = 14.sp
                                            )
                                        }
                                        Text(
                                            text = "Connect Familia to cloud AI providers.",
                                            fontSize = 12.sp,
                                            color = Color(0xFF64748B),
                                            modifier = Modifier.padding(top = 2.dp)
                                        )
                                    }
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(Color(0xFFF1F5F9))
                                            .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(10.dp))
                                            .clickable { showAddCloudForm = !showAddCloudForm }
                                            .padding(horizontal = 12.dp, vertical = 7.dp)
                                    ) {
                                        Text(
                                            text = if (showAddCloudForm) "Close Form" else "+ Add Model",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = Color(0xFF0F172A)
                                        )
                                    }
                                }

                                // Add New Cloud Model Inline Form
                                AnimatedVisibility(visible = showAddCloudForm) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(top = 12.dp)
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(Color(0xFFF8FAFC))
                                            .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                            .padding(14.dp)
                                    ) {
                                        Column {
                                            Text(
                                                text = "Add New Cloud Model",
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 14.sp,
                                                color = Color(0xFF0F172A)
                                            )
                                            Spacer(modifier = Modifier.height(10.dp))

                                            // Provider Selector Dropdown
                                            Text(
                                                text = "Provider",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Medium,
                                                color = Color(0xFF475569),
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(bottom = 4.dp),
                                                textAlign = TextAlign.Center
                                            )
                                            Box(modifier = Modifier.fillMaxWidth()) {
                                                Row(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .clip(RoundedCornerShape(10.dp))
                                                        .background(Color.White)
                                                        .border(1.dp, Color(0xFFD1D5DB), RoundedCornerShape(10.dp))
                                                        .clickable { providerDropdownExpanded = true }
                                                        .padding(horizontal = 14.dp, vertical = 12.dp),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Text(
                                                        text = selectedProvider,
                                                        fontSize = 13.sp,
                                                        color = Color(0xFF0F172A),
                                                        fontWeight = FontWeight.Medium
                                                    )
                                                    Icon(
                                                        imageVector = Icons.Filled.KeyboardArrowDown,
                                                        contentDescription = "Select Provider",
                                                        tint = Color(0xFF64748B),
                                                        modifier = Modifier.size(20.dp)
                                                    )
                                                }
                                                DropdownMenu(
                                                    expanded = providerDropdownExpanded,
                                                    onDismissRequest = { providerDropdownExpanded = false },
                                                    modifier = Modifier.background(Color.White)
                                                ) {
                                                    LlmProviders.all.forEach { provider ->
                                                        DropdownMenuItem(
                                                            text = {
                                                                Text(
                                                                    text = provider,
                                                                    fontSize = 13.sp,
                                                                    color = Color(0xFF0F172A),
                                                                    fontWeight = if (provider == selectedProvider) FontWeight.Bold else FontWeight.Normal
                                                                )
                                                            },
                                                            onClick = {
                                                                selectedProvider = provider
                                                                providerDropdownExpanded = false
                                                            }
                                                        )
                                                    }
                                                }
                                            }

                                            // Custom Base URL (only when Other Provider is chosen)
                                            AnimatedVisibility(visible = selectedProvider == LlmProviders.OTHER) {
                                                Column(modifier = Modifier.padding(top = 10.dp)) {
                                                    Text(
                                                        text = "Base URL",
                                                        fontSize = 12.sp,
                                                        fontWeight = FontWeight.Medium,
                                                        color = Color(0xFF475569),
                                                        modifier = Modifier
                                                            .fillMaxWidth()
                                                            .padding(bottom = 4.dp),
                                                        textAlign = TextAlign.Center
                                                    )
                                                    OutlinedTextField(
                                                        value = cloudCustomBaseUrlInput,
                                                        onValueChange = { cloudCustomBaseUrlInput = it },
                                                        placeholder = { Text("https://api.example.com/v1", fontSize = 12.sp, color = Color(0xFF94A3B8)) },
                                                        singleLine = true,
                                                        shape = RoundedCornerShape(10.dp),
                                                        colors = OutlinedTextFieldDefaults.colors(
                                                            focusedContainerColor = Color.White,
                                                            unfocusedContainerColor = Color.White,
                                                            focusedBorderColor = Color(0xFF18181B),
                                                            unfocusedBorderColor = Color(0xFFD1D5DB)
                                                        ),
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                }
                                            }

                                            Spacer(modifier = Modifier.height(10.dp))

                                            // Model Name / ID
                                            Text(
                                                text = "Model Name / ID",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Medium,
                                                color = Color(0xFF475569),
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(bottom = 4.dp),
                                                textAlign = TextAlign.Center
                                            )
                                            OutlinedTextField(
                                                value = cloudModelNameInput,
                                                onValueChange = { cloudModelNameInput = it },
                                                placeholder = {
                                                    Text(
                                                        text = LlmProviders.placeholderModelFor(selectedProvider),
                                                        fontSize = 12.sp,
                                                        color = Color(0xFF94A3B8)
                                                    )
                                                },
                                                singleLine = true,
                                                shape = RoundedCornerShape(10.dp),
                                                colors = OutlinedTextFieldDefaults.colors(
                                                    focusedContainerColor = Color.White,
                                                    unfocusedContainerColor = Color.White,
                                                    focusedBorderColor = Color(0xFF18181B),
                                                    unfocusedBorderColor = Color(0xFFD1D5DB)
                                                ),
                                                modifier = Modifier.fillMaxWidth()
                                            )

                                            Spacer(modifier = Modifier.height(10.dp))

                                            // API Key
                                            Text(
                                                text = "API Key",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Medium,
                                                color = Color(0xFF475569),
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(bottom = 4.dp),
                                                textAlign = TextAlign.Center
                                            )
                                            OutlinedTextField(
                                                value = cloudApiKeyInput,
                                                onValueChange = { cloudApiKeyInput = it },
                                                placeholder = { Text("Paste your API key", fontSize = 12.sp, color = Color(0xFF94A3B8)) },
                                                singleLine = true,
                                                visualTransformation = if (showCloudApiKey) VisualTransformation.None else PasswordVisualTransformation(),
                                                trailingIcon = {
                                                    IconButton(onClick = { showCloudApiKey = !showCloudApiKey }) {
                                                        Icon(
                                                            imageVector = if (showCloudApiKey) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                                                            contentDescription = "Toggle API key visibility",
                                                            tint = Color(0xFF64748B),
                                                            modifier = Modifier.size(18.dp)
                                                        )
                                                    }
                                                },
                                                shape = RoundedCornerShape(10.dp),
                                                colors = OutlinedTextFieldDefaults.colors(
                                                    focusedContainerColor = Color.White,
                                                    unfocusedContainerColor = Color.White,
                                                    focusedBorderColor = Color(0xFF18181B),
                                                    unfocusedBorderColor = Color(0xFFD1D5DB)
                                                ),
                                                modifier = Modifier.fillMaxWidth()
                                            )

                                            Spacer(modifier = Modifier.height(10.dp))

                                            // Display Alias (Optional)
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(bottom = 4.dp),
                                                horizontalArrangement = Arrangement.Center
                                            ) {
                                                Text(
                                                    text = "Display Alias ",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Medium,
                                                    color = Color(0xFF475569)
                                                )
                                                Text(
                                                    text = "(Optional)",
                                                    fontSize = 12.sp,
                                                    color = Color(0xFF94A3B8)
                                                )
                                            }
                                            OutlinedTextField(
                                                value = cloudAliasInput,
                                                onValueChange = { cloudAliasInput = it },
                                                placeholder = { Text("e.g. My Fast Model", fontSize = 12.sp, color = Color(0xFF94A3B8)) },
                                                singleLine = true,
                                                shape = RoundedCornerShape(10.dp),
                                                colors = OutlinedTextFieldDefaults.colors(
                                                    focusedContainerColor = Color.White,
                                                    unfocusedContainerColor = Color.White,
                                                    focusedBorderColor = Color(0xFF18181B),
                                                    unfocusedBorderColor = Color(0xFFD1D5DB)
                                                ),
                                                modifier = Modifier.fillMaxWidth()
                                            )

                                            Spacer(modifier = Modifier.height(14.dp))

                                            // Action Buttons: Cancel & Save Model
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.End,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                TextButton(
                                                    onClick = {
                                                        showAddCloudForm = false
                                                        cloudModelNameInput = ""
                                                        cloudApiKeyInput = ""
                                                        cloudAliasInput = ""
                                                        cloudCustomBaseUrlInput = ""
                                                    }
                                                ) {
                                                    Text("Cancel", color = Color(0xFF475569), fontSize = 13.sp)
                                                }
                                                Spacer(modifier = Modifier.width(8.dp))
                                                Button(
                                                    onClick = {
                                                        if (cloudModelNameInput.isNotBlank()) {
                                                            val newPreset = CloudModelPreset(
                                                                alias = cloudAliasInput.trim(),
                                                                provider = selectedProvider,
                                                                modelName = cloudModelNameInput.trim(),
                                                                apiKey = cloudApiKeyInput.trim(),
                                                                customBaseUrl = cloudCustomBaseUrlInput.trim()
                                                            )
                                                            chatViewModel.addCloudPreset(newPreset)
                                                            showAddCloudForm = false
                                                            cloudModelNameInput = ""
                                                            cloudApiKeyInput = ""
                                                            cloudAliasInput = ""
                                                            cloudCustomBaseUrlInput = ""
                                                        } else {
                                                            chatViewModel.showBanner("Masukkan Model Name / ID terlebih dahulu")
                                                        }
                                                    },
                                                    shape = RoundedCornerShape(10.dp),
                                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B)),
                                                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp)
                                                ) {
                                                    Text("Save Model", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                                }
                                            }
                                        }
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                if (cloudPresets.isEmpty()) {
                                    Text(
                                        text = "Belum ada model Cloud. Ketuk '+ Add Model' untuk menghubungkan API.",
                                        fontSize = 12.sp,
                                        color = Color(0xFF94A3B8),
                                        modifier = Modifier.padding(vertical = 8.dp)
                                    )
                                } else {
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        cloudPresets.forEach { preset ->
                                            val isSelected = preset.id == activeCloudPresetId
                                            Box(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(10.dp))
                                                    .background(if (isSelected) Color(0xFFF8FAFC) else Color.White)
                                                    .border(
                                                        width = if (isSelected) 1.5.dp else 1.dp,
                                                        color = if (isSelected) Color(0xFF18181B) else Color(0xFFE2E8F0),
                                                        shape = RoundedCornerShape(10.dp)
                                                    )
                                                    .clickable { chatViewModel.selectCloudPreset(preset.id) }
                                                    .padding(horizontal = 14.dp, vertical = 12.dp)
                                            ) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                        Row(
                                                            verticalAlignment = Alignment.CenterVertically,
                                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                                        ) {
                                                            Text(
                                                                text = preset.displayName,
                                                                fontSize = 14.sp,
                                                                fontWeight = FontWeight.Bold,
                                                                color = Color(0xFF0F172A),
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis,
                                                                modifier = Modifier.weight(1f, fill = false)
                                                            )
                                                            if (isSelected) {
                                                                Box(
                                                                    modifier = Modifier
                                                                        .clip(RoundedCornerShape(6.dp))
                                                                        .background(Color(0xFF18181B))
                                                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                                                ) {
                                                                    Text(
                                                                        text = "ACTIVE",
                                                                        fontSize = 10.sp,
                                                                        fontWeight = FontWeight.Bold,
                                                                        color = Color.White
                                                                    )
                                                                }
                                                            }
                                                        }
                                                        Text(
                                                            text = "${preset.provider} • ${preset.modelName}",
                                                            fontSize = 12.sp,
                                                            fontFamily = FontFamily.Monospace,
                                                            color = Color(0xFF64748B),
                                                            maxLines = 1,
                                                            overflow = TextOverflow.Ellipsis,
                                                            modifier = Modifier.padding(top = 2.dp)
                                                        )
                                                    }
                                                    IconButton(
                                                        onClick = { chatViewModel.deleteCloudPreset(preset.id) },
                                                        modifier = Modifier.size(30.dp)
                                                    ) {
                                                        Icon(
                                                            imageVector = Icons.Filled.Delete,
                                                            contentDescription = "Delete Cloud Preset",
                                                            tint = Color(0xFF94A3B8),
                                                            modifier = Modifier.size(18.dp)
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // ==========================================
                    // CARD 5: FAMILIA P2P NETWORK (TAILSCALE)
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        val clipboardManager = LocalClipboardManager.current
                        var inviteCodeInput by remember { mutableStateOf("") }
                        var pairFeedbackMsg by remember { mutableStateOf<String?>(null) }
                        var pairFeedbackIsError by remember { mutableStateOf(false) }

                        Column(modifier = Modifier.padding(16.dp)) {
                            // Header Row + Subtitle
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Familia P2P Network (Tailscale)",
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF0F172A),
                                        fontSize = 15.sp
                                    )
                                    Text(
                                        text = "${nodeStatus.agentName} @ ${nodeStatus.deviceName}",
                                        fontSize = 12.sp,
                                        fontFamily = FontFamily.Monospace,
                                        color = Color(0xFF475569),
                                        modifier = Modifier.padding(top = 2.dp)
                                    )
                                }
                                IconButton(
                                    onClick = { chatViewModel.reconnectNetwork() },
                                    modifier = Modifier.size(34.dp)
                                ) {
                                    Icon(
                                        Icons.Filled.Refresh,
                                        contentDescription = "Refresh P2P Network",
                                        tint = Color(0xFF0F172A),
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            // Sub-card 1: TAILSCALE IP
                            val isTailscaleConnected = !tailscaleIp.isNullOrBlank()
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                    .padding(12.dp)
                            ) {
                                Column {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "TAILSCALE IP",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = Color(0xFF64748B)
                                        )
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(if (isTailscaleConnected) Color(0xFF18181B) else Color(0xFF94A3B8))
                                                .padding(horizontal = 8.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = if (isTailscaleConnected) "Connected" else "Offline",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color.White
                                            )
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = tailscaleIp ?: "Not detected (Enable Tailscale VPN)",
                                            fontSize = 13.sp,
                                            fontFamily = FontFamily.Monospace,
                                            color = Color(0xFF0F172A)
                                        )
                                        if (isTailscaleConnected) {
                                            IconButton(
                                                onClick = {
                                                    clipboardManager.setText(AnnotatedString(tailscaleIp.orEmpty()))
                                                    chatViewModel.showBanner("IP Tailscale disalin")
                                                },
                                                modifier = Modifier.size(26.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.ContentCopy,
                                                    contentDescription = "Copy IP",
                                                    tint = Color(0xFF64748B),
                                                    modifier = Modifier.size(16.dp)
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))

                            // Sub-card 2: LOCAL P2P NODE
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                    .padding(12.dp)
                            ) {
                                Column {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "LOCAL P2P NODE",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = Color(0xFF64748B)
                                        )
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(if (nodeStatus.isListening) Color(0xFF18181B) else Color(0xFF94A3B8))
                                                .padding(horizontal = 8.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = if (nodeStatus.isListening) "Listening" else "Idle",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color.White
                                            )
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        text = if (nodeStatus.tailscaleIp != null) {
                                            "${nodeStatus.tailscaleIp}:${nodeStatus.port}"
                                        } else {
                                            nodeStatus.errorMessage ?: "Waiting for Tailscale connection..."
                                        },
                                        fontSize = 13.sp,
                                        fontFamily = FontFamily.Monospace,
                                        color = Color(0xFF0F172A)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))

                            // Sub-card 3: Pair Devices (1-Time Invite)
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                    .padding(12.dp)
                            ) {
                                Column {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "Pair Devices (1-Time Invite)",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Medium,
                                            color = Color(0xFF0F172A),
                                            modifier = Modifier.weight(1f).padding(end = 8.dp)
                                        )
                                        Button(
                                            onClick = {
                                                pairFeedbackMsg = null
                                                chatViewModel.generateInvite { res ->
                                                    res.onFailure { err ->
                                                        pairFeedbackIsError = true
                                                        pairFeedbackMsg = err.message
                                                    }
                                                }
                                            },
                                            shape = RoundedCornerShape(10.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B)),
                                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Key,
                                                contentDescription = null,
                                                tint = Color.White,
                                                modifier = Modifier.size(14.dp)
                                            )
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text(
                                                text = "Generate Invite (5m)",
                                                color = Color.White,
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                        }
                                    }

                                    // Display active generated invite code if available
                                    AnimatedVisibility(visible = activeInviteResult != null) {
                                        val inv = activeInviteResult
                                        if (inv != null) {
                                            Box(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(top = 10.dp)
                                                    .clip(RoundedCornerShape(10.dp))
                                                    .background(Color.White)
                                                    .border(1.dp, Color(0xFF18181B), RoundedCornerShape(10.dp))
                                                    .padding(10.dp)
                                            ) {
                                                Column {
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Text(
                                                            text = "1x Use • Berlaku 5 menit",
                                                            fontSize = 11.sp,
                                                            fontWeight = FontWeight.Bold,
                                                            color = Color(0xFF0F172A)
                                                        )
                                                        Box(
                                                            modifier = Modifier
                                                                .clip(RoundedCornerShape(6.dp))
                                                                .background(Color(0xFF18181B))
                                                                .clickable {
                                                                    clipboardManager.setText(AnnotatedString(inv.code))
                                                                    chatViewModel.showBanner("Kode invite disalin ke clipboard")
                                                                }
                                                                .padding(horizontal = 8.dp, vertical = 3.dp)
                                                        ) {
                                                            Text("Copy", fontSize = 11.sp, color = Color.White, fontWeight = FontWeight.SemiBold)
                                                        }
                                                    }
                                                    Spacer(modifier = Modifier.height(6.dp))
                                                    Text(
                                                        text = inv.code,
                                                        fontSize = 11.sp,
                                                        fontFamily = FontFamily.Monospace,
                                                        color = Color(0xFF475569),
                                                        maxLines = 2,
                                                        overflow = TextOverflow.Ellipsis
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    Spacer(modifier = Modifier.height(10.dp))

                                    // Input paste invite code + Pair button
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        OutlinedTextField(
                                            value = inviteCodeInput,
                                            onValueChange = { inviteCodeInput = it },
                                            placeholder = {
                                                Text(
                                                    text = "Paste familia-pair://... code",
                                                    fontSize = 12.sp,
                                                    color = Color(0xFF94A3B8)
                                                )
                                            },
                                            singleLine = true,
                                            shape = RoundedCornerShape(10.dp),
                                            colors = OutlinedTextFieldDefaults.colors(
                                                focusedContainerColor = Color.White,
                                                unfocusedContainerColor = Color.White,
                                                focusedBorderColor = Color(0xFF18181B),
                                                unfocusedBorderColor = Color(0xFFD1D5DB)
                                            ),
                                            modifier = Modifier.weight(1f)
                                        )
                                        Button(
                                            onClick = {
                                                pairFeedbackMsg = null
                                                chatViewModel.pairWithInvite(inviteCodeInput) { res ->
                                                    res.onSuccess { peer ->
                                                        pairFeedbackIsError = false
                                                        pairFeedbackMsg = "Paired with ${peer.agentName} (${peer.tailscaleIp})"
                                                        inviteCodeInput = ""
                                                    }.onFailure { err ->
                                                        pairFeedbackIsError = true
                                                        pairFeedbackMsg = err.message ?: "Pairing failed"
                                                    }
                                                }
                                            },
                                            enabled = inviteCodeInput.isNotBlank(),
                                            shape = RoundedCornerShape(10.dp),
                                            colors = ButtonDefaults.buttonColors(
                                                containerColor = Color(0xFF18181B),
                                                disabledContainerColor = Color(0xFF94A3B8)
                                            ),
                                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 14.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Link,
                                                contentDescription = null,
                                                tint = Color.White,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(modifier = Modifier.width(4.dp))
                                            Text("Pair", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                    }

                                    if (pairFeedbackMsg != null) {
                                        Text(
                                            text = pairFeedbackMsg.orEmpty(),
                                            fontSize = 12.sp,
                                            color = if (pairFeedbackIsError) Color(0xFFDC2626) else Color(0xFF16A34A),
                                            modifier = Modifier.padding(top = 6.dp)
                                        )
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(14.dp))

                            // Section: Paired Peers
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Paired Peers",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0F172A)
                                )
                                Text(
                                    text = "${peerStatuses.size} peers",
                                    fontSize = 12.sp,
                                    color = Color(0xFF64748B)
                                )
                            }

                            Spacer(modifier = Modifier.height(8.dp))

                            if (peerStatuses.isEmpty()) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(Color(0xFFF8FAFC))
                                        .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(10.dp))
                                        .padding(14.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = "No paired peers yet. Generate an invite on one device and paste it on the other over Tailscale.",
                                        fontSize = 12.sp,
                                        color = Color(0xFF64748B),
                                        textAlign = TextAlign.Center,
                                        lineHeight = 17.sp
                                    )
                                }
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    peerStatuses.forEach { peer ->
                                        val isOnline = peer.status == "online"
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(Color.White)
                                                .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(10.dp))
                                                .padding(horizontal = 12.dp, vertical = 10.dp)
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                    Row(
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                                    ) {
                                                        Text(
                                                            text = peer.agentName,
                                                            fontSize = 13.sp,
                                                            fontWeight = FontWeight.Bold,
                                                            color = Color(0xFF0F172A)
                                                        )
                                                        Box(
                                                            modifier = Modifier
                                                                .clip(RoundedCornerShape(8.dp))
                                                                .background(if (isOnline) Color(0xFF18181B) else Color(0xFFF1F5F9))
                                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                                        ) {
                                                            Text(
                                                                text = if (isOnline) "Online (${peer.latencyMs}ms)" else "Offline",
                                                                fontSize = 10.sp,
                                                                fontWeight = FontWeight.SemiBold,
                                                                color = if (isOnline) Color.White else Color(0xFF64748B)
                                                            )
                                                        }
                                                    }
                                                    Text(
                                                        text = "${peer.deviceName} • ${peer.tailscaleIp}:${peer.port}",
                                                        fontSize = 11.sp,
                                                        fontFamily = FontFamily.Monospace,
                                                        color = Color(0xFF64748B),
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis,
                                                        modifier = Modifier.padding(top = 2.dp)
                                                    )
                                                }
                                                IconButton(
                                                    onClick = { chatViewModel.removePeer(peer.id) },
                                                    modifier = Modifier.size(30.dp)
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.Filled.Delete,
                                                        contentDescription = "Unpair Peer",
                                                        tint = Color(0xFF94A3B8),
                                                        modifier = Modifier.size(18.dp)
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // Quick P2P Test Message Box
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    OutlinedTextField(
                                        value = directReceiver,
                                        onValueChange = { directReceiver = it },
                                        label = { Text("Peer", fontSize = 12.sp) },
                                        modifier = Modifier.width(96.dp),
                                        singleLine = true,
                                        shape = RoundedCornerShape(10.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = Color(0xFF18181B),
                                            unfocusedBorderColor = Color(0xFFD1D5DB)
                                        )
                                    )
                                    OutlinedTextField(
                                        value = directContent,
                                        onValueChange = { directContent = it },
                                        label = { Text("Direct P2P message...", fontSize = 12.sp) },
                                        modifier = Modifier.weight(1f),
                                        singleLine = true,
                                        shape = RoundedCornerShape(10.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = Color(0xFF18181B),
                                            unfocusedBorderColor = Color(0xFFD1D5DB)
                                        )
                                    )
                                }
                                Button(
                                    onClick = {
                                        if (directContent.isNotBlank()) {
                                            chatViewModel.sendDirectToAgent(directReceiver, directContent)
                                            directContent = ""
                                        }
                                    },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 8.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B))
                                ) {
                                    Text("Send P2P Message (Fail-Fast)", color = Color.White, fontSize = 13.sp)
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // ==========================================
                    // CARD 6: FAMILIA SERVER ENDPOINTS
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "6. Konfigurasi Server Familia",
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F172A),
                                fontSize = 15.sp
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            OutlinedTextField(
                                value = serverUrlInput,
                                onValueChange = { serverUrlInput = it },
                                label = { Text("Central Server URL (:8089)", fontSize = 12.sp) },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFF18181B),
                                    unfocusedBorderColor = Color(0xFFD1D5DB)
                                )
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            OutlinedTextField(
                                value = llmUrlInput,
                                onValueChange = { llmUrlInput = it },
                                label = { Text("Fallback LLM Completions URL", fontSize = 12.sp) },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFF18181B),
                                    unfocusedBorderColor = Color(0xFFD1D5DB)
                                )
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            OutlinedTextField(
                                value = searchUrlInput,
                                onValueChange = { searchUrlInput = it },
                                label = { Text("SearXNG Search Server URL (:8090)", fontSize = 12.sp) },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = Color(0xFF18181B),
                                    unfocusedBorderColor = Color(0xFFD1D5DB)
                                )
                            )
                            Button(
                                onClick = {
                                    val newSid = ttsSidInput.toIntOrNull() ?: chatViewModel.currentTtsSid
                                    chatViewModel.updateTtsSid(newSid)
                                    chatViewModel.updateServerConfig(serverUrlInput, llmUrlInput, searchUrlInput)
                                    showSettingsHub = false
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 14.dp),
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B))
                            ) {
                                Text("Simpan & Hubungkan Ulang", color = Color.White, fontSize = 14.sp)
                            }
                        }
                    }
                }
            }
        }

        // 5. In-App Camera Capture Overlay (with integrated Gallery shortcut)
        if (showCameraOverlay) {
            CameraCaptureOverlay(
                hasCameraPermission = hasCameraPermission,
                onRequestPermission = {
                    cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                },
                onImageCaptured = { file ->
                    showCameraOverlay = false
                    chatViewModel.attachImageFromFile(file)
                },
                onGalleryClick = {
                    pickImageLauncher.launch(
                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                    )
                },
                onError = { errMsg ->
                    chatViewModel.showBanner(errMsg)
                },
                onClose = { showCameraOverlay = false }
            )
        }

        // 6. Loading Splash Overlay when switching 3D models
        AnimatedVisibility(
            visible = chatViewModel.isChangingModel,
            enter = fadeIn(),
            exit = fadeOut(animationSpec = tween(durationMillis = 400))
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.White),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator(color = Color(0xFF18181B))
                    Text(
                        text = if (chatViewModel.isInitialLoad) "Waking up Clara..." else "Changing 3D Model...",
                        color = Color(0xFF0F172A),
                        modifier = Modifier.padding(top = 16.dp),
                        style = MaterialTheme.typography.titleMedium
                    )
                }
            }
        }
    }
}

@Composable
private fun AvatarListItemRow(
    displayName: String,
    isSelected: Boolean,
    isBuiltIn: Boolean,
    onSelect: () -> Unit,
    onDelete: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(if (isSelected) Color(0xFFF8FAFC) else Color.White)
            .border(
                width = if (isSelected) 1.5.dp else 1.dp,
                color = if (isSelected) Color(0xFF18181B) else Color(0xFFE2E8F0),
                shape = RoundedCornerShape(10.dp)
            )
            .clickable { onSelect() }
            .padding(horizontal = 14.dp, vertical = 12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = displayName,
                fontSize = 14.sp,
                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                color = Color(0xFF0F172A),
                modifier = Modifier.weight(1f)
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (isSelected) {
                    Icon(
                        imageVector = Icons.Filled.Check,
                        contentDescription = "Active",
                        tint = Color(0xFF0F172A),
                        modifier = Modifier.size(18.dp)
                    )
                }
                if (!isBuiltIn) {
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier.size(28.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Delete,
                            contentDescription = "Delete",
                            tint = Color(0xFF94A3B8),
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }
    }
}
