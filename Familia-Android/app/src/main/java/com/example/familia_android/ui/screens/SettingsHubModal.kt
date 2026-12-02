package com.example.familia_android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.familia_android.ui.components.settings.AppearanceSettingsCard
import com.example.familia_android.ui.components.settings.GeneralSettingsCard
import com.example.familia_android.ui.components.settings.LlmRunnerSettingsCard
import com.example.familia_android.ui.components.settings.NetworkSettingsCard
import com.example.familia_android.ui.components.settings.PersonaSettingsCard
import com.example.familia_android.ui.components.settings.ServerConfigSettingsCard
import com.example.familia_android.ui.components.settings.VoiceSettingsCard
import com.example.familia_android.viewmodel.ChatViewModel

/**
 * Full-screen overlay hub composing all modular settings cards for Familia.
 */
@Composable
fun SettingsHubModal(
    chatViewModel: ChatViewModel,
    contentPadding: PaddingValues,
    onRequestMicPermission: () -> Unit,
    onImport3dModelClick: () -> Unit,
    onImport2dImageClick: () -> Unit,
    onImportLocalLlmClick: () -> Unit,
    onClose: () -> Unit
) {
    val avatarRenderMode by chatViewModel.avatarRenderMode.collectAsState()
    val tailscaleIp by chatViewModel.tailscaleIp.collectAsState()
    val nodeStatus by chatViewModel.nodeStatus.collectAsState()
    val peerStatuses by chatViewModel.peerStatuses.collectAsState()
    val activeInviteResult by chatViewModel.activeInviteResult.collectAsState()
    val available3dModels by chatViewModel.available3dModels.collectAsState()
    val available2dImages by chatViewModel.available2dImages.collectAsState()
    val availableGgufModels by chatViewModel.availableGgufModels.collectAsState()
    val loadedGgufModel by chatViewModel.loadedGgufModel.collectAsState()
    val isThinking by chatViewModel.isThinking.collectAsState()
    val enableLocalMemory by chatViewModel.enableLocalMemory.collectAsState()
    val autoSummarizeBackground by chatViewModel.autoSummarizeBackground.collectAsState()
    val memorySnapshot by chatViewModel.memorySnapshot.collectAsState()
    val isDistilling by chatViewModel.isDistilling.collectAsState()
    val lastDistillError by chatViewModel.lastDistillError.collectAsState()
    val personaState by chatViewModel.characterPersona.collectAsState()
    val llmRunnerMode by chatViewModel.llmRunnerMode.collectAsState()
    val cloudPresets by chatViewModel.cloudPresets.collectAsState()
    val activeCloudPresetId by chatViewModel.activeCloudPresetId.collectAsState()

    var ttsSidInput by remember(
        chatViewModel.currentModelId,
        chatViewModel.current2dImageId,
        avatarRenderMode
    ) {
        mutableStateOf(chatViewModel.currentTtsSid.toString())
    }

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
                IconButton(onClick = onClose) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = Color(0xFF0F172A))
                }
            }

            HorizontalDivider(
                color = Color(0xFFE2E8F0),
                modifier = Modifier.padding(top = 8.dp, bottom = 14.dp)
            )

            GeneralSettingsCard(
                enableLocalMemory = enableLocalMemory,
                autoSummarizeBackground = autoSummarizeBackground,
                memorySnapshot = memorySnapshot,
                isDistilling = isDistilling,
                isThinking = isThinking,
                lastDistillError = lastDistillError,
                onToggleLocalMemory = { chatViewModel.setEnableLocalMemory(it) },
                onToggleAutoSummarize = { chatViewModel.setAutoSummarizeBackground(it) },
                onSummarizeNow = { chatViewModel.summarizePendingMemoryNow() }
            )

            Spacer(modifier = Modifier.height(14.dp))

            PersonaSettingsCard(
                personaState = personaState,
                onSavePersona = { chatViewModel.updatePersona(it) }
            )

            Spacer(modifier = Modifier.height(14.dp))

            AppearanceSettingsCard(
                avatarRenderMode = avatarRenderMode,
                current3dModelId = chatViewModel.currentModelId,
                current2dImageId = chatViewModel.current2dImageId,
                pngIdleBrightness = chatViewModel.pngIdleBrightness,
                available3dModels = available3dModels,
                available2dImages = available2dImages,
                onRefreshModels = { chatViewModel.refreshModelLists() },
                onSwitchRenderMode = { chatViewModel.switchAvatarRenderMode(it) },
                onImport3dClick = onImport3dModelClick,
                onImport2dClick = onImport2dImageClick,
                onIdleBrightnessChange = { chatViewModel.updatePngIdleBrightness(it) },
                onSelect3dModel = { chatViewModel.select3dModel(it) },
                onDelete3dModel = { chatViewModel.delete3dModel(it) },
                onSelect2dImage = { chatViewModel.select2dImage(it) },
                onDelete2dImage = { chatViewModel.delete2dImage(it) }
            )

            Spacer(modifier = Modifier.height(14.dp))

            VoiceSettingsCard(
                ttsVolume = chatViewModel.ttsVolume,
                voicePitch = chatViewModel.voicePitch,
                currentTtsSid = chatViewModel.currentTtsSid,
                ttsSidInput = ttsSidInput,
                wakeWordEnabled = chatViewModel.wakeWordEnabled,
                customWakeWord = chatViewModel.customWakeWord,
                wakeWordSensitivity = chatViewModel.wakeWordSensitivity,
                characterName = personaState.characterName,
                onVolumeChange = { chatViewModel.updateTtsVolume(it) },
                onPitchChange = { chatViewModel.updateVoicePitch(it) },
                onTtsSidInputChange = { ttsSidInput = it },
                onSetSid = { chatViewModel.updateTtsSid(it) },
                onToggleWakeWord = { chatViewModel.updateWakeWordEnabled(it) },
                onRequestMicPermission = onRequestMicPermission,
                onCustomWakeWordChange = { chatViewModel.updateCustomWakeWord(it) },
                onSensitivityChange = { chatViewModel.updateWakeWordSensitivity(it) }
            )

            Spacer(modifier = Modifier.height(14.dp))

            LlmRunnerSettingsCard(
                llmRunnerMode = llmRunnerMode,
                availableLocalModels = availableGgufModels,
                loadedLocalModel = loadedGgufModel,
                cloudPresets = cloudPresets,
                activeCloudPresetId = activeCloudPresetId,
                onSwitchMode = { chatViewModel.switchLlmRunnerMode(it) },
                onImportLocalModelClick = onImportLocalLlmClick,
                onSelectLocalModel = { chatViewModel.selectGgufModel(it) },
                onDeleteLocalModel = { chatViewModel.deleteLocalLlmModel(it) },
                onAddCloudPreset = { chatViewModel.addCloudPreset(it) },
                onSelectCloudPreset = { chatViewModel.selectCloudPreset(it) },
                onDeleteCloudPreset = { chatViewModel.deleteCloudPreset(it) },
                onShowBanner = { chatViewModel.showBanner(it) }
            )

            Spacer(modifier = Modifier.height(14.dp))

            NetworkSettingsCard(
                nodeStatus = nodeStatus,
                tailscaleIp = tailscaleIp,
                peerStatuses = peerStatuses,
                activeInviteResult = activeInviteResult,
                onReconnectNetwork = { chatViewModel.reconnectNetwork() },
                onGenerateInvite = { cb -> chatViewModel.generateInvite(cb) },
                onPairWithInvite = { code, cb -> chatViewModel.pairWithInvite(code, cb) },
                onRemovePeer = { chatViewModel.removePeer(it) },
                onSendDirectToAgent = { recv, msg -> chatViewModel.sendDirectToAgent(recv, msg) },
                onShowBanner = { chatViewModel.showBanner(it) }
            )

            Spacer(modifier = Modifier.height(14.dp))

            ServerConfigSettingsCard(
                initialServerUrl = chatViewModel.prefs.baseServerUrl,
                initialLlmUrl = chatViewModel.prefs.llmServerUrl,
                initialSearchUrl = chatViewModel.prefs.searchServerUrl,
                onSaveAndReconnect = { serverUrl, llmUrl, searchUrl ->
                    val newSid = ttsSidInput.toIntOrNull() ?: chatViewModel.currentTtsSid
                    chatViewModel.updateTtsSid(newSid)
                    chatViewModel.updateServerConfig(serverUrl, llmUrl, searchUrl)
                    onClose()
                }
            )
        }
    }
}
