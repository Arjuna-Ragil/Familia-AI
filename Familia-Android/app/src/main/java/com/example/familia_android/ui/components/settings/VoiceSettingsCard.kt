package com.example.familia_android.ui.components.settings

import android.Manifest
import android.content.pm.PackageManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat

/**
 * Settings card for TTS audio controls (volume, pitch, SID) and offline wake-word listening.
 */
@Composable
fun VoiceSettingsCard(
    ttsVolume: Float,
    voicePitch: Int,
    currentTtsSid: Int,
    ttsSidInput: String,
    wakeWordEnabled: Boolean,
    customWakeWord: String,
    wakeWordSensitivity: Float,
    characterName: String,
    onVolumeChange: (Float) -> Unit,
    onPitchChange: (Int) -> Unit,
    onTtsSidInputChange: (String) -> Unit,
    onSetSid: (Int) -> Unit,
    onToggleWakeWord: (Boolean) -> Unit,
    onRequestMicPermission: () -> Unit,
    onCustomWakeWordChange: (String) -> Unit,
    onSensitivityChange: (Float) -> Unit
) {
    val context = LocalContext.current
    var volumeValue by remember { mutableFloatStateOf(ttsVolume) }
    var pitchValue by remember { mutableFloatStateOf(voicePitch.toFloat()) }
    var customWakeWordInput by remember { mutableStateOf(customWakeWord) }
    var sensitivityValue by remember { mutableFloatStateOf(wakeWordSensitivity) }

    SettingsCardContainer {
        Text(
            text = "Voice & Audio",
            fontWeight = FontWeight.Bold,
            color = Color(0xFF0F172A),
            fontSize = 16.sp
        )

        Spacer(modifier = Modifier.height(14.dp))

        SettingsLabeledSlider(
            label = "TTS Audio Volume",
            valueText = "${(volumeValue * 100).toInt()}%",
            value = volumeValue,
            onValueChange = {
                volumeValue = it
                onVolumeChange(it)
            },
            valueRange = 0f..1f
        )

        Spacer(modifier = Modifier.height(10.dp))

        SettingsLabeledSlider(
            label = "Voice Pitch / Detune",
            valueText = "${pitchValue.toInt()}",
            value = pitchValue,
            onValueChange = {
                pitchValue = it
                onPitchChange(it.toInt())
            },
            valueRange = 50f..150f
        )

        Spacer(modifier = Modifier.height(14.dp))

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
                text = "ID: $currentTtsSid",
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
                    onTtsSidInputChange(input.filter { it.isDigit() })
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
                onClick = { onSetSid(ttsSidInput.toIntOrNull() ?: 0) },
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

        Spacer(modifier = Modifier.height(14.dp))
        HorizontalDivider(color = Color(0xFFF1F5F9))
        Spacer(modifier = Modifier.height(14.dp))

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
                Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED

            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(if (wakeWordEnabled) Color(0xFF18181B) else Color.White)
                    .border(
                        1.5.dp,
                        if (wakeWordEnabled) Color(0xFF18181B) else Color(0xFFCBD5E1),
                        RoundedCornerShape(6.dp)
                    )
                    .clickable {
                        if (!wakeWordEnabled) {
                            if (hasMicPermission) onToggleWakeWord(true) else onRequestMicPermission()
                        } else {
                            onToggleWakeWord(false)
                        }
                    },
                contentAlignment = Alignment.Center
            ) {
                if (wakeWordEnabled) {
                    Icon(
                        imageVector = Icons.Filled.Check,
                        contentDescription = "Active",
                        tint = Color.White,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
        }

        AnimatedVisibility(visible = wakeWordEnabled) {
            Column(modifier = Modifier.padding(top = 14.dp)) {
                Text(
                    text = "Call Name / Wake Word",
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF0F172A),
                    fontSize = 13.sp,
                    modifier = Modifier.fillMaxWidth(),
                    textAlign = TextAlign.Center
                )
                Spacer(modifier = Modifier.height(6.dp))

                OutlinedTextField(
                    value = customWakeWordInput,
                    onValueChange = { input ->
                        customWakeWordInput = input.lowercase()
                        onCustomWakeWordChange(input)
                    },
                    placeholder = {
                        Text(
                            text = characterName.lowercase(),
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
                    text = "Leave empty to automatically use character name:\n${characterName.lowercase()}",
                    fontSize = 12.sp,
                    color = Color(0xFF64748B),
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )

                Spacer(modifier = Modifier.height(14.dp))

                WakeWordVocabularyNotice(
                    onSelectSuggestion = { suggestion ->
                        customWakeWordInput = suggestion
                        onCustomWakeWordChange(suggestion)
                    }
                )

                Spacer(modifier = Modifier.height(14.dp))

                SettingsLabeledSlider(
                    label = "Wake Word Sensitivity",
                    valueText = "${(sensitivityValue * 100).toInt()}%",
                    value = sensitivityValue,
                    onValueChange = {
                        sensitivityValue = it
                        onSensitivityChange(it)
                    },
                    valueRange = 0.5f..1.0f
                )
            }
        }
    }
}

@Composable
private fun WakeWordVocabularyNotice(
    onSelectSuggestion: (String) -> Unit
) {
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
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf("assistant", "computer").forEach { suggestion ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color.White)
                                .border(1.dp, Color(0xFFCBD5E1), RoundedCornerShape(8.dp))
                                .clickable { onSelectSuggestion(suggestion) }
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
}
