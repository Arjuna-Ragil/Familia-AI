package com.example.familia_android.ui.components.settings

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.familia_android.data.model.CharacterPersona
import kotlinx.coroutines.delay

@Composable
fun PersonaSettingsCard(
    personaState: CharacterPersona,
    onSavePersona: (CharacterPersona) -> Unit
) {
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

    SettingsCardContainer {
        Text(
            text = "Character & Persona",
            fontWeight = FontWeight.Bold,
            color = Color(0xFF0F172A),
            fontSize = 16.sp
        )
        Spacer(modifier = Modifier.height(12.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            LabeledSettingsField(
                label = "Character Name",
                value = charNameInput,
                onValueChange = { charNameInput = it },
                modifier = Modifier.weight(1f)
            )
            LabeledSettingsField(
                label = "User Name",
                value = userNameInput,
                onValueChange = { userNameInput = it },
                modifier = Modifier.weight(1f)
            )
        }

        Spacer(modifier = Modifier.height(10.dp))
        LabeledSettingsField(
            label = "Personality",
            value = personalityInput,
            onValueChange = { personalityInput = it },
            minLines = 2,
            maxLines = 4
        )

        Spacer(modifier = Modifier.height(10.dp))
        LabeledSettingsField(
            label = "Visual Appearance",
            value = appearanceInput,
            onValueChange = { appearanceInput = it },
            minLines = 2,
            maxLines = 4
        )

        Spacer(modifier = Modifier.height(10.dp))
        LabeledSettingsField(
            label = "Role & Working Relationship",
            value = roleInput,
            onValueChange = { roleInput = it },
            minLines = 2,
            maxLines = 4
        )

        Spacer(modifier = Modifier.height(10.dp))
        LabeledSettingsField(
            label = "Additional Guidelines",
            value = guidelinesInput,
            onValueChange = { guidelinesInput = it },
            minLines = 2,
            maxLines = 4
        )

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
                        onSavePersona(currentEditingPersona)
                        showPersonaSavedNotice = true
                    },
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B))
                ) {
                    Text("Save", color = Color.White, fontSize = 13.sp)
                }
            }
        }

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
