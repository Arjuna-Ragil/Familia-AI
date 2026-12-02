package com.example.familia_android.ui.components.settings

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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ViewInAr
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.familia_android.data.local.AvatarRenderMode
import com.example.familia_android.data.local.Image2dItem
import com.example.familia_android.data.local.Model3dItem

@Composable
fun AppearanceSettingsCard(
    avatarRenderMode: AvatarRenderMode,
    current3dModelId: String,
    current2dImageId: String,
    pngIdleBrightness: Float,
    available3dModels: List<Model3dItem>,
    available2dImages: List<Image2dItem>,
    onRefreshModels: () -> Unit,
    onSwitchRenderMode: (AvatarRenderMode) -> Unit,
    onImport3dClick: () -> Unit,
    onImport2dClick: () -> Unit,
    onIdleBrightnessChange: (Float) -> Unit,
    onSelect3dModel: (String) -> Unit,
    onDelete3dModel: (Model3dItem) -> Unit,
    onSelect2dImage: (String) -> Unit,
    onDelete2dImage: (Image2dItem) -> Unit
) {
    val is2dMode = avatarRenderMode == AvatarRenderMode.IMAGE_2D

    SettingsCardContainer {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Character Appearance",
                fontWeight = FontWeight.Bold,
                color = Color(0xFF0F172A),
                fontSize = 16.sp,
                modifier = Modifier
                    .weight(1f)
                    .padding(end = 8.dp)
            )
            IconButton(
                onClick = onRefreshModels,
                modifier = Modifier.size(36.dp)
            ) {
                Icon(
                    Icons.Filled.Refresh,
                    contentDescription = "Refresh",
                    tint = Color(0xFF64748B),
                    modifier = Modifier.size(18.dp)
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
            val modes = listOf(
                Triple(AvatarRenderMode.VRM_3D, "3D VRM", Icons.Filled.ViewInAr),
                Triple(AvatarRenderMode.IMAGE_2D, "2D Image", Icons.Filled.Image)
            )
            modes.forEach { (mode, label, icon) ->
                val selected = avatarRenderMode == mode
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(9.dp))
                        .background(if (selected) Color.White else Color.Transparent)
                        .clickable { onSwitchRenderMode(mode) }
                        .padding(vertical = 8.dp, horizontal = 10.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = label,
                        tint = if (selected) Color(0xFF0F172A) else Color(0xFF64748B),
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = label,
                        fontSize = 13.sp,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                        color = if (selected) Color(0xFF0F172A) else Color(0xFF64748B),
                        maxLines = 1,
                        softWrap = false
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
        }

        Spacer(modifier = Modifier.height(10.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (is2dMode) {
                    "2D avatars are loaded from local models/images/"
                } else {
                    "Models are loaded from local models/3d/"
                },
                fontSize = 12.sp,
                color = Color(0xFF64748B),
                lineHeight = 16.sp,
                modifier = Modifier
                    .weight(1f)
                    .padding(end = 10.dp)
            )
            Button(
                onClick = { if (is2dMode) onImport2dClick() else onImport3dClick() },
                shape = RoundedCornerShape(20.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF18181B)),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                modifier = Modifier.heightIn(min = 36.dp)
            ) {
                Text(
                    text = if (is2dMode) "+ Import Image" else "+ Import VRM",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    maxLines = 1,
                    softWrap = false
                )
            }
        }

        if (is2dMode) {
            Spacer(modifier = Modifier.height(12.dp))

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0xFFF8FAFC))
                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                    .padding(12.dp)
            ) {
                Column {
                    SettingsLabeledSlider(
                        label = "Idle Brightness (Dimmed when silent)",
                        valueText = "${(pngIdleBrightness * 100).toInt()}%",
                        value = pngIdleBrightness,
                        onValueChange = onIdleBrightnessChange,
                        valueRange = 0.1f..1f
                    )
                    Text(
                        text = "3D OpenGL is disabled in 2D mode. Character lights up to 100% when speaking.",
                        fontSize = 11.sp,
                        color = Color(0xFF64748B)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (is2dMode) {
                available2dImages.forEach { item ->
                    AvatarListItemRow(
                        displayName = item.displayName,
                        isSelected = item.id == current2dImageId,
                        isBuiltIn = item.isBuiltIn,
                        onSelect = { onSelect2dImage(item.id) },
                        onDelete = { onDelete2dImage(item) }
                    )
                }
            } else {
                available3dModels.forEach { item ->
                    AvatarListItemRow(
                        displayName = item.displayName,
                        isSelected = item.id == current3dModelId,
                        isBuiltIn = item.isBuiltIn,
                        onSelect = { onSelect3dModel(item.id) },
                        onDelete = { onDelete3dModel(item) }
                    )
                }
            }
        }
    }
}

@Composable
private fun AvatarListItemRow(
    displayName: String,
    isSelected: Boolean,
    isBuiltIn: Boolean,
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
            .clickable { onSelect() }
            .padding(horizontal = 14.dp, vertical = 12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = displayName,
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
                if (!isBuiltIn) {
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier.size(28.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Delete,
                            contentDescription = "Delete",
                            tint = Color(0xFF94A3B8),
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }
    }
}
