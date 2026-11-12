package com.example.charlottemobile.ui.screens

import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.charlottemobile.data.audio.VoiceListeningState
import com.example.charlottemobile.data.model.CharacterPersona
import com.example.charlottemobile.ui.components.BottomBar
import com.example.charlottemobile.ui.components.TopBar
import com.example.charlottemobile.ui.renderer.NativeVrmSceneView
import com.example.charlottemobile.viewmodel.ChatViewModel
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainScreen(
    modifier: Modifier = Modifier,
    chatViewModel: ChatViewModel = viewModel()
) {
    val chatResponse by chatViewModel.response.collectAsState()
    val chatHistory by chatViewModel.chatHistory.collectAsState()
    val mouthOpen by chatViewModel.mouthOpen.collectAsState()
    val networkStatus by chatViewModel.networkStatus.collectAsState()
    val tailscaleIp by chatViewModel.tailscaleIp.collectAsState()
    val registeredAgents by chatViewModel.registeredAgents.collectAsState()
    val available3dModels by chatViewModel.available3dModels.collectAsState()
    val availableGgufModels by chatViewModel.availableGgufModels.collectAsState()
    val loadedGgufModel by chatViewModel.loadedGgufModel.collectAsState()
    val statusBanner by chatViewModel.statusBanner.collectAsState()
    val isThinking by chatViewModel.isThinking.collectAsState()
    val personaState by chatViewModel.characterPersona.collectAsState()
    val voiceListeningState by chatViewModel.voiceListeningState.collectAsState()

    val context = LocalContext.current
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

    // File Picker Launcher for importing local AI models (.litertlm) from phone storage
    val pickGgufModelLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            chatViewModel.importGgufModelFromPhone(uri)
        }
    }

    Box(modifier = modifier.fillMaxSize()) {
        // 1. Background: Native OpenGL ES 3.0 VRM/GLB 3D Character Renderer (Zero WebView!)
        NativeVrmSceneView(
            modelId = chatViewModel.currentModelId,
            mouthOpenWeight = mouthOpen,
            onModelLoaded = { chatViewModel.on3dModelLoaded() },
            modifier = Modifier.fillMaxSize()
        )

        // 2. Foreground: Interactive UI Overlays
        Column(
            verticalArrangement = Arrangement.SpaceBetween,
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier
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
            var ttsSidInput by remember(chatViewModel.currentModelId) {
                mutableStateOf(chatViewModel.currentTtsSid.toString())
            }
            var customWakeWordInput by remember(chatViewModel.customWakeWord) {
                mutableStateOf(chatViewModel.customWakeWord)
            }
            var sensitivityValue by remember(chatViewModel.wakeWordSensitivity) {
                mutableStateOf(chatViewModel.wakeWordSensitivity)
            }
            var directReceiver by remember { mutableStateOf("charlotte") }
            var directContent by remember { mutableStateOf("") }

            Box(
                modifier = Modifier
                    .fillMaxSize()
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
                    // CARD 1: CHARACTER & PERSONA (FIRST POSITION)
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
                    // CARD 2: 3D MODELS
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            // Header Row
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "3D Models",
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0F172A),
                                    fontSize = 16.sp
                                )
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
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
                                    Button(
                                        onClick = { pick3dModelLauncher.launch(arrayOf("*/*")) },
                                        shape = RoundedCornerShape(20.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B)),
                                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                                        modifier = Modifier.height(36.dp)
                                    ) {
                                        Text("+ Import VRM", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.White)
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(8.dp))

                            Text(
                                text = "Models are loaded from the models/ directory",
                                fontSize = 12.sp,
                                color = Color(0xFF64748B)
                            )

                            Spacer(modifier = Modifier.height(12.dp))

                            // Model Items List
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                available3dModels.forEach { item ->
                                    val isSelected = item.id == chatViewModel.currentModelId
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
                                            .clickable { chatViewModel.select3dModel(item.id) }
                                            .padding(horizontal = 14.dp, vertical = 12.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = item.displayName,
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
                                                if (!item.isBuiltIn) {
                                                    IconButton(
                                                        onClick = { chatViewModel.delete3dModel(item) },
                                                        modifier = Modifier.size(28.dp)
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
                    // CARD 4: ON-DEVICE AI MODEL (LiteRT-LM)
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "4. Model AI Lokal (.litertlm)",
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0F172A),
                                    fontSize = 15.sp
                                )
                                Button(
                                    onClick = { pickGgufModelLauncher.launch(arrayOf("*/*")) },
                                    shape = RoundedCornerShape(20.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B))
                                ) {
                                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text("Add Model", fontSize = 12.sp, color = Color.White)
                                }
                            }

                            Text(
                                text = loadedGgufModel?.let {
                                    "Aktif: ${it.fileName} (${it.sizeMb} MB | arch: ${it.architecture})"
                                } ?: "Belum ada model .litertlm dipilih",
                                fontSize = 12.sp,
                                color = Color(0xFF64748B),
                                modifier = Modifier.padding(top = 4.dp, bottom = 10.dp)
                            )

                            if (availableGgufModels.isNotEmpty()) {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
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
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(
                                                        text = modelInfo.fileName,
                                                        fontSize = 13.sp,
                                                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                                                        color = Color(0xFF0F172A)
                                                    )
                                                    Text(
                                                        text = "${modelInfo.sizeMb} MB | arch: ${modelInfo.architecture}",
                                                        fontSize = 11.sp,
                                                        color = Color(0xFF64748B)
                                                    )
                                                }
                                                if (isSelected) {
                                                    Box(
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(12.dp))
                                                            .background(Color(0xFF18181B))
                                                            .padding(horizontal = 8.dp, vertical = 2.dp)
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
                                        }
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // ==========================================
                    // CARD 5: FAMILIA-AI TAILSCALE NETWORK
                    // ==========================================
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "5. Jaringan Tailscale & Kantor Pos (:8089)",
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0F172A),
                                    fontSize = 15.sp
                                )
                                IconButton(
                                    onClick = { chatViewModel.reconnectNetwork() },
                                    modifier = Modifier.size(32.dp)
                                ) {
                                    Icon(
                                        Icons.Filled.Refresh,
                                        contentDescription = "Reconnect",
                                        tint = Color(0xFF0F172A),
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = "IP Tailscale: ${tailscaleIp ?: "Belum terdeteksi (Nyalakan VPN Tailscale)"}",
                                fontSize = 13.sp,
                                color = Color(0xFF475569)
                            )
                            Text(
                                text = "Status WebSocket: $networkStatus",
                                fontSize = 13.sp,
                                color = Color(0xFF475569)
                            )

                            val agentsListText = if (registeredAgents.isEmpty()) {
                                "Belum ada data agen dari server"
                            } else {
                                registeredAgents.joinToString(", ") { "${it.name} (${it.status})" }
                            }
                            Text(
                                text = "Agen Terdaftar: $agentsListText",
                                fontSize = 13.sp,
                                color = Color(0xFF64748B),
                                modifier = Modifier.padding(top = 2.dp, bottom = 12.dp)
                            )

                            // Direct Message Test Box to Charlotte
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                OutlinedTextField(
                                    value = directReceiver,
                                    onValueChange = { directReceiver = it },
                                    label = { Text("Target", fontSize = 12.sp) },
                                    modifier = Modifier.width(100.dp),
                                    singleLine = true,
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = Color(0xFF18181B),
                                        unfocusedBorderColor = Color(0xFFD1D5DB)
                                    )
                                )
                                OutlinedTextField(
                                    value = directContent,
                                    onValueChange = { directContent = it },
                                    label = { Text("Kirim surat ke Charlotte...", fontSize = 12.sp) },
                                    modifier = Modifier.weight(1f),
                                    singleLine = true,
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
                                    .padding(top = 10.dp),
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B))
                            ) {
                                Text("Kirim Surat via Kantor Pos", color = Color.White, fontSize = 13.sp)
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

        // 5. Loading Splash Overlay when switching 3D models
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
