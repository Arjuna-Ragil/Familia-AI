package com.example.charlottemobile.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.Checkroom
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

@Composable
fun TopBar(
    modifier: Modifier = Modifier,
    ttsEnabled: Boolean,
    onTtsToggle: () -> Unit,
    onChatHistoryClick: () -> Unit,
    onModelSwapClick: () -> Unit = {},
    onSettingsClick: () -> Unit = {}
) {
    // Wide top action bar spanning across the top with 90% opacity
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceAround,
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp)
            .clip(RoundedCornerShape(24.dp))
            .background(Color.White.copy(alpha = 0.90f))
            .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(24.dp))
            .padding(horizontal = 12.dp, vertical = 4.dp)
    ) {
        IconButton(
            onClick = onChatHistoryClick,
            modifier = Modifier.size(42.dp)
        ) {
            Icon(
                imageVector = Icons.Filled.ChatBubble,
                contentDescription = "Chat History",
                tint = Color(0xFF1E293B),
                modifier = Modifier.size(20.dp)
            )
        }
        IconButton(
            onClick = onModelSwapClick,
            modifier = Modifier.size(42.dp)
        ) {
            Icon(
                imageVector = Icons.Filled.Checkroom,
                contentDescription = "Swap 3D Character",
                tint = Color(0xFF1E293B),
                modifier = Modifier.size(21.dp)
            )
        }
        IconButton(
            onClick = onTtsToggle,
            modifier = Modifier.size(42.dp)
        ) {
            Icon(
                imageVector = if (ttsEnabled) Icons.Filled.VolumeUp else Icons.Filled.VolumeOff,
                contentDescription = "Toggle TTS",
                tint = if (ttsEnabled) Color(0xFF1E293B) else Color(0xFF94A3B8),
                modifier = Modifier.size(21.dp)
            )
        }
        IconButton(
            onClick = onSettingsClick,
            modifier = Modifier.size(42.dp)
        ) {
            Icon(
                imageVector = Icons.Filled.Tune,
                contentDescription = "Settings Hub",
                tint = Color(0xFF1E293B),
                modifier = Modifier.size(21.dp)
            )
        }
    }
}
