package com.example.familia_android.ui.components.settings

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.familia_android.data.model.InviteResult
import com.example.familia_android.data.model.P2PNodeStatus
import com.example.familia_android.data.model.PeerConfig
import com.example.familia_android.data.model.PeerStatus

/**
 * Settings card for Familia P2P networking over Tailscale, 1-time invites, and paired peers.
 */
@Composable
fun NetworkSettingsCard(
    nodeStatus: P2PNodeStatus,
    tailscaleIp: String?,
    peerStatuses: List<PeerStatus>,
    activeInviteResult: InviteResult?,
    onReconnectNetwork: () -> Unit,
    onGenerateInvite: ((Result<InviteResult>) -> Unit) -> Unit,
    onPairWithInvite: (String, (Result<PeerConfig>) -> Unit) -> Unit,
    onRemovePeer: (String) -> Unit,
    onSendDirectToAgent: (String, String) -> Unit,
    onShowBanner: (String) -> Unit
) {
    val context = LocalContext.current
    var inviteCodeInput by remember { mutableStateOf("") }
    var pairFeedbackMsg by remember { mutableStateOf<String?>(null) }
    var pairFeedbackIsError by remember { mutableStateOf(false) }
    var directReceiver by remember { mutableStateOf("elaina") }
    var directContent by remember { mutableStateOf("") }

    SettingsCardContainer {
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
                onClick = onReconnectNetwork,
                modifier = Modifier.size(34.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.Refresh,
                    contentDescription = "Refresh P2P Network",
                    tint = Color(0xFF0F172A),
                    modifier = Modifier.size(18.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        val isTailscaleConnected = !tailscaleIp.isNullOrBlank()
        P2pSubCard {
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
                StatusPill(
                    text = if (isTailscaleConnected) "Connected" else "Offline",
                    active = isTailscaleConnected
                )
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
                            copyTextToClipboard(context, "Tailscale IP", tailscaleIp.orEmpty())
                            onShowBanner("Tailscale IP copied")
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

        Spacer(modifier = Modifier.height(10.dp))

        P2pSubCard {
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
                StatusPill(
                    text = if (nodeStatus.isListening) "Listening" else "Idle",
                    active = nodeStatus.isListening
                )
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

        Spacer(modifier = Modifier.height(10.dp))

        P2pSubCard {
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
                        onGenerateInvite { res ->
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

            AnimatedVisibility(visible = activeInviteResult != null) {
                activeInviteResult?.let { inv ->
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
                                    text = "1x Use • Valid for 5 min",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0F172A)
                                )
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(Color(0xFF18181B))
                                        .clickable {
                                            copyTextToClipboard(context, "Invite Code", inv.code)
                                            onShowBanner("Invite code copied to clipboard")
                                        }
                                        .padding(horizontal = 8.dp, vertical = 3.dp)
                                ) {
                                    Text(
                                        text = "Copy",
                                        fontSize = 11.sp,
                                        color = Color.White,
                                        fontWeight = FontWeight.SemiBold
                                    )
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
                        onPairWithInvite(inviteCodeInput) { res ->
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

        Spacer(modifier = Modifier.height(14.dp))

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
                    PairedPeerRow(peer = peer, onRemove = { onRemovePeer(peer.id) })
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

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
                        onSendDirectToAgent(directReceiver, directContent)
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

/**
 * Settings card for configuring Familia server endpoints.
 */
@Composable
fun ServerConfigSettingsCard(
    initialServerUrl: String,
    initialLlmUrl: String,
    initialSearchUrl: String,
    onSaveAndReconnect: (serverUrl: String, llmUrl: String, searchUrl: String) -> Unit
) {
    var serverUrlInput by remember { mutableStateOf(initialServerUrl) }
    var llmUrlInput by remember { mutableStateOf(initialLlmUrl) }
    var searchUrlInput by remember { mutableStateOf(initialSearchUrl) }

    SettingsCardContainer {
        Text(
            text = "Familia Server Configuration",
            fontWeight = FontWeight.Bold,
            color = Color(0xFF0F172A),
            fontSize = 15.sp
        )
        Spacer(modifier = Modifier.height(10.dp))
        ServerEndpointField(
            value = serverUrlInput,
            onValueChange = { serverUrlInput = it },
            label = "Central Server URL (:8089)"
        )
        Spacer(modifier = Modifier.height(8.dp))
        ServerEndpointField(
            value = llmUrlInput,
            onValueChange = { llmUrlInput = it },
            label = "Fallback LLM Completions URL"
        )
        Spacer(modifier = Modifier.height(8.dp))
        ServerEndpointField(
            value = searchUrlInput,
            onValueChange = { searchUrlInput = it },
            label = "SearXNG Search Server URL (:8090)"
        )
        Button(
            onClick = { onSaveAndReconnect(serverUrlInput, llmUrlInput, searchUrlInput) },
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 14.dp),
            shape = RoundedCornerShape(10.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B))
        ) {
            Text("Save & Reconnect", color = Color.White, fontSize = 14.sp)
        }
    }
}

@Composable
private fun P2pSubCard(
    content: @Composable ColumnScope.() -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(Color(0xFFF8FAFC))
            .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
            .padding(12.dp)
    ) {
        Column(content = content)
    }
}

@Composable
private fun StatusPill(
    text: String,
    active: Boolean
) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .background(if (active) Color(0xFF18181B) else Color(0xFF94A3B8))
            .padding(horizontal = 8.dp, vertical = 2.dp)
    ) {
        Text(
            text = text,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            color = Color.White
        )
    }
}

@Composable
private fun PairedPeerRow(
    peer: PeerStatus,
    onRemove: () -> Unit
) {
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
                onClick = onRemove,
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

@Composable
private fun ServerEndpointField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label, fontSize = 12.sp) },
        modifier = Modifier.fillMaxWidth(),
        singleLine = true,
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = Color(0xFF18181B),
            unfocusedBorderColor = Color(0xFFD1D5DB)
        )
    )
}
