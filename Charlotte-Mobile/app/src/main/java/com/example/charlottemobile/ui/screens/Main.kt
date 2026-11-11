package com.example.charlottemobile.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.FileUpload
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.charlottemobile.ui.components.BottomBar
import com.example.charlottemobile.ui.components.TopBar
import com.example.charlottemobile.ui.renderer.NativeVrmSceneView
import com.example.charlottemobile.viewmodel.ChatViewModel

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
    val pendingQueueCount by chatViewModel.pendingQueueCount.collectAsState()
    val available3dModels by chatViewModel.available3dModels.collectAsState()
    val availableGgufModels by chatViewModel.availableGgufModels.collectAsState()
    val loadedGgufModel by chatViewModel.loadedGgufModel.collectAsState()
    val statusBanner by chatViewModel.statusBanner.collectAsState()
    val isThinking by chatViewModel.isThinking.collectAsState()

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

    // File Picker Launcher for importing local AI models (.gguf) from phone storage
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
                TopBar(
                    modifier = Modifier,
                    ttsEnabled = chatViewModel.ttsEnabled,
                    networkStatus = networkStatus,
                    pendingQueueCount = pendingQueueCount,
                    onTtsToggle = { chatViewModel.toggleTts() },
                    onChatHistoryClick = { showChatOverlay = true },
                    onModelSwapClick = { chatViewModel.cycleModel() },
                    onSettingsClick = {
                        chatViewModel.refreshModelLists()
                        showSettingsHub = true
                    }
                )

                AnimatedVisibility(visible = statusBanner != null) {
                    Box(
                        modifier = Modifier
                            .padding(horizontal = 16.dp, vertical = 4.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFF1F2937).copy(alpha = 0.88f))
                            .padding(horizontal = 14.dp, vertical = 8.dp)
                    ) {
                        Text(
                            text = statusBanner.orEmpty(),
                            color = Color.White,
                            fontSize = 12.sp
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.weight(1f))

            // Subtitle Bubble
            if (chatResponse.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .padding(horizontal = 16.dp, vertical = 6.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color.White.copy(alpha = 0.88f))
                        .padding(horizontal = 16.dp, vertical = 12.dp)
                ) {
                    Text(
                        text = chatResponse,
                        color = Color(0xFF111827),
                        textAlign = TextAlign.Center,
                        fontSize = 15.sp
                    )
                }
            }

            BottomBar(
                modifier = Modifier,
                enabled = !isThinking,
                onSendClick = { prompt ->
                    chatViewModel.sendMessage(prompt)
                }
            )
        }

        // 3. Chat History Modal
        if (showChatOverlay) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp)
                    .background(Color.White.copy(alpha = 0.96f), shape = RoundedCornerShape(20.dp))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Clara Chat & Familia Log",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF111827)
                        )
                        IconButton(onClick = { showChatOverlay = false }) {
                            Icon(Icons.Filled.Close, contentDescription = "Close", tint = Color(0xFF111827))
                        }
                    }
                    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp))
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(top = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(chatHistory.filter { it.role != "system" }) { msg ->
                            val isUser = msg.role == "user"
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(
                                        if (isUser) Color(0xFFEEF2FF) else Color(0xFFF3F4F6)
                                    )
                                    .padding(12.dp)
                            ) {
                                Column {
                                    Text(
                                        text = if (isUser) "JUNA / NETWORK" else "CLARA",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (isUser) Color(0xFF4F46E5) else Color(0xFF059669)
                                    )
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Text(
                                        text = msg.content.orEmpty(),
                                        color = Color(0xFF1F2937),
                                        fontSize = 14.sp
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // 4. Clara Settings, Model Picker (.vrm / .gguf) & Familia Network Hub
        if (showSettingsHub) {
            var serverUrlInput by remember { mutableStateOf(chatViewModel.prefs.baseServerUrl) }
            var llmUrlInput by remember { mutableStateOf(chatViewModel.prefs.llmServerUrl) }
            var searchUrlInput by remember { mutableStateOf(chatViewModel.prefs.searchServerUrl) }
            var ttsSidInput by remember(chatViewModel.currentModelId) {
                mutableStateOf(chatViewModel.currentTtsSid.toString())
            }
            var directReceiver by remember { mutableStateOf("charlotte") }
            var directContent by remember { mutableStateOf("") }

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp)
                    .background(Color.White.copy(alpha = 0.97f), shape = RoundedCornerShape(20.dp))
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
                            text = "Clara & Familia Hub",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF111827)
                        )
                        IconButton(onClick = { showSettingsHub = false }) {
                            Icon(Icons.Filled.Close, contentDescription = "Close", tint = Color(0xFF111827))
                        }
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp))

                    // --- SECTION A: FAMILIA-AI TAILSCALE NETWORK ---
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "1. Jaringan Tailscale & Kantor Pos (:8089)",
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF1F2937),
                            fontSize = 15.sp
                        )
                        IconButton(onClick = { chatViewModel.reconnectNetwork() }) {
                            Icon(
                                Icons.Filled.Refresh,
                                contentDescription = "Reconnect",
                                tint = Color(0xFF4F46E5)
                            )
                        }
                    }

                    Text(
                        text = "IP Tailscale Clara: ${tailscaleIp ?: "Belum terdeteksi (Nyalakan VPN Tailscale)"}",
                        fontSize = 13.sp,
                        color = Color(0xFF4B5563)
                    )
                    Text(
                        text = "Status WebSocket: $networkStatus",
                        fontSize = 13.sp,
                        color = Color(0xFF4B5563)
                    )

                    val agentsListText = if (registeredAgents.isEmpty()) {
                        "Belum ada data agen dari server"
                    } else {
                        registeredAgents.joinToString(", ") { "${it.name} (${it.status})" }
                    }
                    Text(
                        text = "Agen Terdaftar: $agentsListText",
                        fontSize = 13.sp,
                        color = Color(0xFF4B5563),
                        modifier = Modifier.padding(top = 2.dp, bottom = 8.dp)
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
                            label = { Text("Target Agent") },
                            modifier = Modifier.width(120.dp),
                            singleLine = true
                        )
                        OutlinedTextField(
                            value = directContent,
                            onValueChange = { directContent = it },
                            label = { Text("Kirim pesan ke Charlotte...") },
                            modifier = Modifier.weight(1f),
                            singleLine = true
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
                            .padding(top = 6.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5))
                    ) {
                        Text("Kirim Surat via Kantor Pos", color = Color.White)
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp))

                    // --- SECTION B: 3D MODEL FILE PICKER (.VRM / .GLB) ---
                    Text(
                        text = "2. Model 3D Native (.vrm / .glb)",
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF1F2937),
                        fontSize = 15.sp
                    )
                    Text(
                        text = "Aktif: ${chatViewModel.currentModelId.substringAfterLast(':').substringAfterLast('/')}",
                        fontSize = 13.sp,
                        color = Color(0xFF4B5563),
                        modifier = Modifier.padding(vertical = 4.dp)
                    )

                    OutlinedButton(
                        onClick = {
                            pick3dModelLauncher.launch(arrayOf("*/*"))
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Filled.FileUpload, contentDescription = null)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Import File 3D (.vrm / .glb) dari HP")
                    }

                    Column(modifier = Modifier.padding(top = 6.dp)) {
                        available3dModels.forEach { item ->
                            val isSelected = item.id == chatViewModel.currentModelId
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 2.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (isSelected) Color(0xFFEEF2FF) else Color(0xFFF9FAFB))
                                    .clickable { chatViewModel.select3dModel(item.id) }
                                    .padding(horizontal = 12.dp, vertical = 8.dp)
                            ) {
                                Text(
                                    text = if (isSelected) "✓ ${item.displayName}" else item.displayName,
                                    fontSize = 13.sp,
                                    fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                                    color = if (isSelected) Color(0xFF4F46E5) else Color(0xFF374151)
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // TTS Voice Speaker ID (SID) per Character
                    Text(
                        text = "Suara Karakter (TTS Speaker ID / SID)",
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF1F2937),
                        fontSize = 14.sp
                    )
                    Text(
                        text = "Atur SID suara khusus untuk karakter aktif (${chatViewModel.currentModelId.substringAfterLast(':').substringAfterLast('/')}):",
                        fontSize = 12.sp,
                        color = Color(0xFF6B7280),
                        modifier = Modifier.padding(top = 2.dp, bottom = 4.dp)
                    )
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
                            label = { Text("Speaker ID (SID)") },
                            modifier = Modifier.weight(1f),
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                        )
                        Button(
                            onClick = {
                                val sid = ttsSidInput.toIntOrNull() ?: 0
                                chatViewModel.updateTtsSid(sid)
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5))
                        ) {
                            Text("Set SID", color = Color.White)
                        }
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp))

                    // --- SECTION C: ON-DEVICE AI MODEL PICKER (.LITERTLM) ---
                    Text(
                        text = "3. Model AI Lokal LiteRT-LM (.litertlm)",
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF1F2937),
                        fontSize = 15.sp
                    )
                    Text(
                        text = loadedGgufModel?.let {
                            "Aktif: ${it.fileName} (${it.sizeMb} MB | arch: ${it.architecture})"
                        } ?: "Belum ada file .litertlm dipilih",
                        fontSize = 13.sp,
                        color = Color(0xFF4B5563),
                        modifier = Modifier.padding(vertical = 4.dp)
                    )

                    OutlinedButton(
                        onClick = {
                            pickGgufModelLauncher.launch(arrayOf("*/*"))
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Filled.FileUpload, contentDescription = null)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Pilih File Model AI (.litertlm) dari HP")
                    }

                    if (availableGgufModels.isNotEmpty()) {
                        Column(modifier = Modifier.padding(top = 6.dp)) {
                            availableGgufModels.forEach { gguf ->
                                val isSelected = loadedGgufModel?.filePath == gguf.filePath
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 2.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (isSelected) Color(0xFFECFDF5) else Color(0xFFF9FAFB))
                                        .clickable { chatViewModel.selectGgufModel(gguf.filePath) }
                                        .padding(horizontal = 12.dp, vertical = 8.dp)
                                ) {
                                    Text(
                                        text = "${if (isSelected) "✓ " else ""}${gguf.fileName} (${gguf.sizeMb} MB)",
                                        fontSize = 13.sp,
                                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                                        color = if (isSelected) Color(0xFF059669) else Color(0xFF374151)
                                    )
                                }
                            }
                        }
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp))

                    // --- SECTION D: SERVER ENDPOINTS CONFIGURATION ---
                    Text(
                        text = "4. Konfigurasi Server Familia",
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF1F2937),
                        fontSize = 15.sp
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    OutlinedTextField(
                        value = serverUrlInput,
                        onValueChange = { serverUrlInput = it },
                        label = { Text("Central Server URL (Port 8089)") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    OutlinedTextField(
                        value = llmUrlInput,
                        onValueChange = { llmUrlInput = it },
                        label = { Text("Fallback / Local LLM Completions URL") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    OutlinedTextField(
                        value = searchUrlInput,
                        onValueChange = { searchUrlInput = it },
                        label = { Text("SearXNG Search Server URL (Port 8090)") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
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
                            .padding(top = 8.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1F2937))
                    ) {
                        Text("Simpan & Hubungkan Ulang", color = Color.White)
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
                    CircularProgressIndicator(color = Color(0xFF4F46E5))
                    Text(
                        text = if (chatViewModel.isInitialLoad) "Waking up Clara..." else "Changing 3D Model...",
                        color = Color(0xFF111827),
                        modifier = Modifier.padding(top = 16.dp),
                        style = MaterialTheme.typography.titleMedium
                    )
                }
            }
        }
    }
}
