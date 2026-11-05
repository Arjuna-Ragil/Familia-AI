package com.example.charlottemobile.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.Checkroom
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.charlottemobile.data.model.NetworkConnectionStatus

@Composable
fun TopBar(
    modifier: Modifier = Modifier,
    ttsEnabled: Boolean,
    networkStatus: NetworkConnectionStatus = NetworkConnectionStatus.DISCONNECTED,
    pendingQueueCount: Int = 0,
    onTtsToggle: () -> Unit,
    onChatHistoryClick: () -> Unit,
    onModelSwapClick: () -> Unit = {},
    onSettingsClick: () -> Unit = {}
) {
    val (dotColor, statusText) = when (networkStatus) {
        NetworkConnectionStatus.ONLINE -> Color(0xFF22C55E) to "Familia Online"
        NetworkConnectionStatus.CONNECTING -> Color(0xFFF59E0B) to "Connecting..."
        NetworkConnectionStatus.TAILSCALE_OFFLINE -> Color(0xFFEF4444) to "Tailscale Off"
        NetworkConnectionStatus.ERROR -> Color(0xFFEF4444) to "Server Offline"
        NetworkConnectionStatus.DISCONNECTED -> Color(0xFF9CA3AF) to "Disconnected"
    }

    Row(
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        // Network Status Pill (tappable to open Familia & Models Hub)
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .clip(RoundedCornerShape(20.dp))
                .background(Color.White.copy(alpha = 0.85f))
                .clickable { onSettingsClick() }
                .padding(horizontal = 12.dp, vertical = 6.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(9.dp)
                    .clip(CircleShape)
                    .background(dotColor)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = if (pendingQueueCount > 0) "$statusText ($pendingQueueCount)" else statusText,
                color = Color(0xFF1F2937),
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold
            )
        }

        // Action Icons
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .clip(RoundedCornerShape(20.dp))
                .background(Color.White.copy(alpha = 0.85f))
                .padding(horizontal = 4.dp)
        ) {
            IconButton(onClick = onChatHistoryClick) {
                Icon(
                    imageVector = Icons.Filled.ChatBubble,
                    contentDescription = "Chat History",
                    tint = Color(0xFF1F2937)
                )
            }
            IconButton(onClick = onModelSwapClick) {
                Icon(
                    imageVector = Icons.Filled.Checkroom,
                    contentDescription = "Swap 3D Outfit",
                    tint = Color(0xFF1F2937)
                )
            }
            IconButton(onClick = onTtsToggle) {
                Icon(
                    imageVector = if (ttsEnabled) Icons.Filled.VolumeUp else Icons.Filled.VolumeOff,
                    contentDescription = "Toggle TTS",
                    tint = Color(0xFF1F2937)
                )
            }
            IconButton(onClick = onSettingsClick) {
                Icon(
                    imageVector = Icons.Filled.Tune,
                    contentDescription = "Models & Familia Settings",
                    tint = Color(0xFF1F2937)
                )
            }
        }
    }
}
