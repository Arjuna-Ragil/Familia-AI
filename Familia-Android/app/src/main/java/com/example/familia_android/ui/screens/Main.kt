package com.example.familia_android.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.familia_android.data.audio.VoiceListeningState
import com.example.familia_android.data.local.AvatarRenderMode
import com.example.familia_android.ui.components.BottomBar
import com.example.familia_android.ui.components.CameraCaptureOverlay
import com.example.familia_android.ui.components.ChatHistoryModal
import com.example.familia_android.ui.components.TopBar
import com.example.familia_android.ui.renderer.NativeVrmSceneView
import com.example.familia_android.ui.renderer.PngTuberSceneView
import com.example.familia_android.viewmodel.ChatViewModel

/**
 * Primary interactive screen hosting the avatar viewport, HUD controls, and modal overlays.
 */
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
    val statusBanner by chatViewModel.statusBanner.collectAsState()
    val isThinking by chatViewModel.isThinking.collectAsState()
    val pendingImage by chatViewModel.pendingImage.collectAsState()
    val isProcessingImage by chatViewModel.isProcessingImage.collectAsState()
    val personaState by chatViewModel.characterPersona.collectAsState()
    val voiceListeningState by chatViewModel.voiceListeningState.collectAsState()

    val context = LocalContext.current
    var showCameraOverlay by remember { mutableStateOf(false) }
    var showChatOverlay by remember { mutableStateOf(false) }
    var showSettingsHub by remember { mutableStateOf(false) }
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
            chatViewModel.showBanner("Microphone permission is required for Wake Word")
        }
    }

    val pick3dModelLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) chatViewModel.import3dModelFromPhone(uri)
    }

    val pick2dAvatarLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) chatViewModel.import2dImageFromPhone(uri)
    }

    val pickGgufModelLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) chatViewModel.importGgufModelFromPhone(uri)
    }

    Box(modifier = modifier.fillMaxSize()) {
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

                AnimatedVisibility(visible = statusBanner != null) {
                    StatusCapsule(
                        text = statusBanner.orEmpty(),
                        containerColor = Color(0xFF0F172A),
                        verticalPadding = 8.dp
                    )
                }

                AnimatedVisibility(
                    visible = voiceListeningState == VoiceListeningState.RECORDING_SPEECH ||
                        voiceListeningState == VoiceListeningState.PROCESSING_STT
                ) {
                    StatusCapsule(
                        text = if (voiceListeningState == VoiceListeningState.RECORDING_SPEECH) {
                            "🎙 Listening..."
                        } else {
                            "⏳ Transcribing speech..."
                        },
                        containerColor = Color(0xFF18181B),
                        verticalPadding = 6.dp
                    )
                }
            }

            Spacer(modifier = Modifier.weight(1f))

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
                onSendClick = { prompt -> chatViewModel.sendMessage(prompt) }
            )
        }

        if (showChatOverlay) {
            ChatHistoryModal(
                chatHistory = chatHistory,
                userName = personaState.userName,
                characterName = personaState.characterName,
                contentPadding = contentPadding,
                onClose = { showChatOverlay = false }
            )
        }

        if (showSettingsHub) {
            SettingsHubModal(
                chatViewModel = chatViewModel,
                contentPadding = contentPadding,
                onRequestMicPermission = {
                    micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                },
                onImport3dModelClick = { pick3dModelLauncher.launch(arrayOf("*/*")) },
                onImport2dImageClick = {
                    pick2dAvatarLauncher.launch(
                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                    )
                },
                onImportLocalLlmClick = { pickGgufModelLauncher.launch(arrayOf("*/*")) },
                onClose = { showSettingsHub = false }
            )
        }

        if (showCameraOverlay) {
            CameraCaptureOverlay(
                hasCameraPermission = hasCameraPermission,
                onRequestPermission = { cameraPermissionLauncher.launch(Manifest.permission.CAMERA) },
                onImageCaptured = { file ->
                    showCameraOverlay = false
                    chatViewModel.attachImageFromFile(file)
                },
                onGalleryClick = {
                    pickImageLauncher.launch(
                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                    )
                },
                onError = { errMsg -> chatViewModel.showBanner(errMsg) },
                onClose = { showCameraOverlay = false }
            )
        }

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
                        text = if (chatViewModel.isInitialLoad) {
                            "Waking up ${personaState.characterName}..."
                        } else {
                            "Changing 3D Model..."
                        },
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
private fun StatusCapsule(
    text: String,
    containerColor: Color,
    verticalPadding: androidx.compose.ui.unit.Dp
) {
    Box(
        modifier = Modifier
            .padding(horizontal = 16.dp, vertical = 4.dp)
            .clip(RoundedCornerShape(20.dp))
            .background(containerColor)
            .padding(horizontal = 16.dp, vertical = verticalPadding)
    ) {
        Text(
            text = text,
            color = Color.White,
            fontSize = 12.sp,
            fontWeight = FontWeight.Medium
        )
    }
}
