package com.example.familia_android.ui.components.settings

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.familia_android.data.local.GgufModelInfo
import com.example.familia_android.data.model.CloudModelPreset
import com.example.familia_android.data.model.LlmProviders
import com.example.familia_android.data.model.LlmRunnerMode

/**
 * Settings card for switching between on-device LiteRT-LM models and Cloud API presets.
 */
@Composable
fun LlmRunnerSettingsCard(
    llmRunnerMode: LlmRunnerMode,
    availableLocalModels: List<GgufModelInfo>,
    loadedLocalModel: GgufModelInfo?,
    cloudPresets: List<CloudModelPreset>,
    activeCloudPresetId: String?,
    onSwitchMode: (LlmRunnerMode) -> Unit,
    onImportLocalModelClick: () -> Unit,
    onSelectLocalModel: (String) -> Unit,
    onDeleteLocalModel: (GgufModelInfo) -> Unit,
    onAddCloudPreset: (CloudModelPreset) -> Unit,
    onSelectCloudPreset: (String) -> Unit,
    onDeleteCloudPreset: (String) -> Unit,
    onShowBanner: (String) -> Unit
) {
    var showAddCloudForm by remember { mutableStateOf(false) }

    val activePreset = cloudPresets.find { it.id == activeCloudPresetId }
    val activeBadgeText = when (llmRunnerMode) {
        LlmRunnerMode.CLOUD -> activePreset?.displayName ?: "No Cloud Model"
        LlmRunnerMode.LOCAL -> loadedLocalModel?.fileName
            ?.removeSuffix(".litertlm")
            ?.removeSuffix(".task")
            ?: "No Local Model"
    }

    SettingsCardContainer {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "LLM Runner",
                fontWeight = FontWeight.Bold,
                color = Color(0xFF0F172A),
                fontSize = 16.sp
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                modifier = Modifier
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color(0xFF18181B))
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Icon(
                    imageVector = if (llmRunnerMode == LlmRunnerMode.CLOUD) Icons.Filled.Cloud else Icons.Filled.Memory,
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(13.dp)
                )
                Text(
                    text = "Active: $activeBadgeText",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.widthIn(max = 155.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(Color(0xFFF1F5F9))
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            LlmModeTabButton(
                title = "Local",
                icon = Icons.Filled.Memory,
                selected = llmRunnerMode == LlmRunnerMode.LOCAL,
                onClick = {
                    showAddCloudForm = false
                    onSwitchMode(LlmRunnerMode.LOCAL)
                },
                modifier = Modifier.weight(1f)
            )
            LlmModeTabButton(
                title = "Cloud API",
                icon = Icons.Filled.Cloud,
                selected = llmRunnerMode == LlmRunnerMode.CLOUD,
                onClick = { onSwitchMode(LlmRunnerMode.CLOUD) },
                modifier = Modifier.weight(1f)
            )
        }

        Spacer(modifier = Modifier.height(14.dp))

        if (llmRunnerMode == LlmRunnerMode.LOCAL) {
            PresetSectionHeader(
                icon = Icons.Filled.Memory,
                title = "Local Model Presets",
                subtitle = "On-device LiteRT-LM (.litertlm / .task).",
                actionLabel = "+ Add Model",
                onActionClick = onImportLocalModelClick
            )

            Spacer(modifier = Modifier.height(12.dp))

            if (availableLocalModels.isEmpty()) {
                Text(
                    text = "No .litertlm models yet. Tap '+ Add Model' to import.",
                    fontSize = 12.sp,
                    color = Color(0xFF94A3B8),
                    modifier = Modifier.padding(vertical = 8.dp)
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    availableLocalModels.forEach { modelInfo ->
                        ModelPresetItemCard(
                            title = modelInfo.fileName,
                            subtitle = "${modelInfo.sizeMb} MB • ${modelInfo.architecture}",
                            isSelected = loadedLocalModel?.filePath == modelInfo.filePath,
                            titleFontSize = 13.sp,
                            subtitleFontSize = 11.sp,
                            subtitleMonospace = false,
                            verticalPadding = 10.dp,
                            deleteContentDescription = "Delete Model",
                            onSelect = { onSelectLocalModel(modelInfo.filePath) },
                            onDelete = { onDeleteLocalModel(modelInfo) }
                        )
                    }
                }
            }
        } else {
            PresetSectionHeader(
                icon = Icons.Filled.Cloud,
                title = "Cloud Model Presets",
                subtitle = "Connect Familia to cloud AI providers.",
                actionLabel = if (showAddCloudForm) "Close Form" else "+ Add Model",
                onActionClick = { showAddCloudForm = !showAddCloudForm }
            )

            AnimatedVisibility(visible = showAddCloudForm) {
                AddCloudModelForm(
                    onCancel = { showAddCloudForm = false },
                    onSave = { preset ->
                        onAddCloudPreset(preset)
                        showAddCloudForm = false
                    },
                    onShowBanner = onShowBanner
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            if (cloudPresets.isEmpty()) {
                Text(
                    text = "No Cloud models yet. Tap '+ Add Model' to connect an API.",
                    fontSize = 12.sp,
                    color = Color(0xFF94A3B8),
                    modifier = Modifier.padding(vertical = 8.dp)
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    cloudPresets.forEach { preset ->
                        ModelPresetItemCard(
                            title = preset.displayName,
                            subtitle = "${preset.provider} • ${preset.modelName}",
                            isSelected = preset.id == activeCloudPresetId,
                            titleFontSize = 14.sp,
                            subtitleFontSize = 12.sp,
                            subtitleMonospace = true,
                            verticalPadding = 12.dp,
                            deleteContentDescription = "Delete Cloud Preset",
                            onSelect = { onSelectCloudPreset(preset.id) },
                            onDelete = { onDeleteCloudPreset(preset.id) }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun LlmModeTabButton(
    title: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val contentColor = if (selected) Color(0xFF0F172A) else Color(0xFF64748B)
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) Color.White else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = contentColor,
            modifier = Modifier.size(16.dp)
        )
        Spacer(modifier = Modifier.width(6.dp))
        Text(
            text = title,
            fontSize = 13.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = contentColor
        )
        if (selected) {
            Spacer(modifier = Modifier.width(6.dp))
            Box(
                modifier = Modifier
                    .size(6.dp)
                    .clip(CircleShape)
                    .background(Color(0xFF0F172A))
            )
        }
    }
}

@Composable
private fun PresetSectionHeader(
    icon: ImageVector,
    title: String,
    subtitle: String,
    actionLabel: String,
    onActionClick: () -> Unit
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
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = Color(0xFF0F172A),
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = title,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF0F172A),
                    fontSize = 14.sp
                )
            }
            Text(
                text = subtitle,
                fontSize = 12.sp,
                color = Color(0xFF64748B),
                modifier = Modifier.padding(top = 2.dp)
            )
        }
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .background(Color(0xFFF1F5F9))
                .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(10.dp))
                .clickable(onClick = onActionClick)
                .padding(horizontal = 12.dp, vertical = 7.dp)
        ) {
            Text(
                text = actionLabel,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFF0F172A)
            )
        }
    }
}

@Composable
private fun ModelPresetItemCard(
    title: String,
    subtitle: String,
    isSelected: Boolean,
    titleFontSize: TextUnit,
    subtitleFontSize: TextUnit,
    subtitleMonospace: Boolean,
    verticalPadding: Dp,
    deleteContentDescription: String,
    onSelect: () -> Unit,
    onDelete: () -> Unit
) {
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
            .clickable(onClick = onSelect)
            .padding(horizontal = 14.dp, vertical = verticalPadding)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = title,
                        fontSize = titleFontSize,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0F172A),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (isSelected) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(Color(0xFF18181B))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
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
                Text(
                    text = subtitle,
                    fontSize = subtitleFontSize,
                    fontFamily = if (subtitleMonospace) FontFamily.Monospace else FontFamily.Default,
                    color = Color(0xFF64748B),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 2.dp)
                )
            }
            IconButton(
                onClick = onDelete,
                modifier = Modifier.size(30.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.Delete,
                    contentDescription = deleteContentDescription,
                    tint = Color(0xFF94A3B8),
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}

@Composable
private fun AddCloudModelForm(
    onCancel: () -> Unit,
    onSave: (CloudModelPreset) -> Unit,
    onShowBanner: (String) -> Unit
) {
    var selectedProvider by remember { mutableStateOf(LlmProviders.GROQ) }
    var providerDropdownExpanded by remember { mutableStateOf(false) }
    var cloudModelNameInput by remember { mutableStateOf("") }
    var cloudApiKeyInput by remember { mutableStateOf("") }
    var showCloudApiKey by remember { mutableStateOf(false) }
    var cloudAliasInput by remember { mutableStateOf("") }
    var cloudCustomBaseUrlInput by remember { mutableStateOf("") }

    fun resetFields() {
        cloudModelNameInput = ""
        cloudApiKeyInput = ""
        cloudAliasInput = ""
        cloudCustomBaseUrlInput = ""
    }

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 12.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(Color(0xFFF8FAFC))
            .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
            .padding(14.dp)
    ) {
        Column {
            Text(
                text = "Add New Cloud Model",
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                color = Color(0xFF0F172A)
            )
            Spacer(modifier = Modifier.height(10.dp))

            Text(
                text = "Provider",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = Color(0xFF475569),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 4.dp),
                textAlign = TextAlign.Center
            )
            Box(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color.White)
                        .border(1.dp, Color(0xFFD1D5DB), RoundedCornerShape(10.dp))
                        .clickable { providerDropdownExpanded = true }
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = selectedProvider,
                        fontSize = 13.sp,
                        color = Color(0xFF0F172A),
                        fontWeight = FontWeight.Medium
                    )
                    Icon(
                        imageVector = Icons.Filled.KeyboardArrowDown,
                        contentDescription = "Select Provider",
                        tint = Color(0xFF64748B),
                        modifier = Modifier.size(20.dp)
                    )
                }
                DropdownMenu(
                    expanded = providerDropdownExpanded,
                    onDismissRequest = { providerDropdownExpanded = false },
                    modifier = Modifier.background(Color.White)
                ) {
                    LlmProviders.all.forEach { provider ->
                        DropdownMenuItem(
                            text = {
                                Text(
                                    text = provider,
                                    fontSize = 13.sp,
                                    color = Color(0xFF0F172A),
                                    fontWeight = if (provider == selectedProvider) FontWeight.Bold else FontWeight.Normal
                                )
                            },
                            onClick = {
                                selectedProvider = provider
                                providerDropdownExpanded = false
                            }
                        )
                    }
                }
            }

            AnimatedVisibility(visible = selectedProvider == LlmProviders.OTHER) {
                Column(modifier = Modifier.padding(top = 10.dp)) {
                    CloudFormTextField(
                        label = "Base URL",
                        value = cloudCustomBaseUrlInput,
                        onValueChange = { cloudCustomBaseUrlInput = it },
                        placeholder = "https://api.example.com/v1"
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            CloudFormTextField(
                label = "Model Name / ID",
                value = cloudModelNameInput,
                onValueChange = { cloudModelNameInput = it },
                placeholder = LlmProviders.placeholderModelFor(selectedProvider)
            )

            Spacer(modifier = Modifier.height(10.dp))

            CloudFormTextField(
                label = "API Key",
                value = cloudApiKeyInput,
                onValueChange = { cloudApiKeyInput = it },
                placeholder = "Paste your API key",
                visualTransformation = if (showCloudApiKey) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(onClick = { showCloudApiKey = !showCloudApiKey }) {
                        Icon(
                            imageVector = if (showCloudApiKey) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                            contentDescription = "Toggle API key visibility",
                            tint = Color(0xFF64748B),
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            )

            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 4.dp),
                horizontalArrangement = Arrangement.Center
            ) {
                Text(
                    text = "Display Alias ",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color(0xFF475569)
                )
                Text(
                    text = "(Optional)",
                    fontSize = 12.sp,
                    color = Color(0xFF94A3B8)
                )
            }
            CloudFormOutlinedInput(
                value = cloudAliasInput,
                onValueChange = { cloudAliasInput = it },
                placeholder = "e.g. My Fast Model"
            )

            Spacer(modifier = Modifier.height(14.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(
                    onClick = {
                        resetFields()
                        onCancel()
                    }
                ) {
                    Text("Cancel", color = Color(0xFF475569), fontSize = 13.sp)
                }
                Spacer(modifier = Modifier.width(8.dp))
                Button(
                    onClick = {
                        if (cloudModelNameInput.isNotBlank()) {
                            val newPreset = CloudModelPreset(
                                alias = cloudAliasInput.trim(),
                                provider = selectedProvider,
                                modelName = cloudModelNameInput.trim(),
                                apiKey = cloudApiKeyInput.trim(),
                                customBaseUrl = cloudCustomBaseUrlInput.trim()
                            )
                            resetFields()
                            onSave(newPreset)
                        } else {
                            onShowBanner("Please enter a Model Name / ID first")
                        }
                    },
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B)),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp)
                ) {
                    Text("Save Model", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun CloudFormTextField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailingIcon: @Composable (() -> Unit)? = null
) {
    Text(
        text = label,
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        color = Color(0xFF475569),
        modifier = Modifier
            .fillMaxWidth()
            .padding(bottom = 4.dp),
        textAlign = TextAlign.Center
    )
    CloudFormOutlinedInput(
        value = value,
        onValueChange = onValueChange,
        placeholder = placeholder,
        visualTransformation = visualTransformation,
        trailingIcon = trailingIcon
    )
}

@Composable
private fun CloudFormOutlinedInput(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailingIcon: @Composable (() -> Unit)? = null
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        placeholder = { Text(placeholder, fontSize = 12.sp, color = Color(0xFF94A3B8)) },
        singleLine = true,
        visualTransformation = visualTransformation,
        trailingIcon = trailingIcon,
        shape = RoundedCornerShape(10.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = Color.White,
            unfocusedContainerColor = Color.White,
            focusedBorderColor = Color(0xFF18181B),
            unfocusedBorderColor = Color(0xFFD1D5DB)
        ),
        modifier = Modifier.fillMaxWidth()
    )
}
