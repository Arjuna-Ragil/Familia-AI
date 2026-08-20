package com.example.charlottemobile.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

import androidx.compose.material.icons.filled.Checkroom

@Composable
fun TopBar(modifier: Modifier, ttsEnabled: Boolean, onTtsToggle: () -> Unit, onChatHistoryClick: () -> Unit, onModelSwapClick: () -> Unit = {}) {
    Row(
        horizontalArrangement = Arrangement.SpaceAround,
        verticalAlignment = Alignment.CenterVertically,
        modifier = modifier
            .fillMaxWidth()
            .padding(10.dp)
    ) {
        IconButton(
            onClick = onChatHistoryClick
        ) {
            Icon(
                imageVector = Icons.Filled.ChatBubble,
                contentDescription = "Chat History",
                tint = LocalContentColor.current
            )
        }
        IconButton(
            onClick = onModelSwapClick
        ) {
            Icon(
                imageVector = Icons.Filled.Checkroom,
                contentDescription = "Swap Outfit",
                tint = LocalContentColor.current
            )
        }
        IconButton(
            onClick = onTtsToggle
        ) {
            Icon(
                imageVector = if (ttsEnabled) Icons.Filled.VolumeUp else Icons.Filled.VolumeOff,
                contentDescription = "Toggle TTS",
                tint = LocalContentColor.current
            )
        }
    }
}