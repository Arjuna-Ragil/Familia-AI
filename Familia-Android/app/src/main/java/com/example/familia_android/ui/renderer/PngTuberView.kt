package com.example.familia_android.ui.renderer

import android.content.Context
import android.graphics.BitmapFactory
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Image
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.familia_android.data.local.ImageAttachmentProcessor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

internal fun buildBrightnessColorMatrixValues(brightness: Float): FloatArray {
    val b = brightness.coerceIn(0f, 1f)
    return floatArrayOf(
        b, 0f, 0f, 0f, 0f,
        0f, b, 0f, 0f, 0f,
        0f, 0f, b, 0f, 0f,
        0f, 0f, 0f, 1f, 0f
    )
}

@Composable
fun PngTuberSceneView(
    imageId: String,
    isSpeaking: Boolean,
    mouthOpenWeight: Float,
    idleBrightness: Float,
    onImageLoaded: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    var loadedBitmap by remember(imageId) { mutableStateOf<ImageBitmap?>(null) }
    var loadAttempted by remember(imageId) { mutableStateOf(false) }

    LaunchedEffect(imageId) {
        loadAttempted = false
        loadedBitmap = withContext(Dispatchers.IO) {
            decodeAvatarImage(context, imageId)
        }
        loadAttempted = true
        onImageLoaded()
    }

    val activeSpeaking = isSpeaking || mouthOpenWeight > 0.05f
    val targetBrightness = if (activeSpeaking) 1f else idleBrightness.coerceIn(0.1f, 1f)
    val animatedBrightness by animateFloatAsState(
        targetValue = targetBrightness,
        animationSpec = tween(durationMillis = 160),
        label = "pngBrightness"
    )

    val speechLevel = mouthOpenWeight.coerceIn(0f, 1f)
    val targetBouncePx = if (activeSpeaking) -(14f * speechLevel + 6f) else 0f
    val animatedBouncePx by animateFloatAsState(
        targetValue = targetBouncePx,
        animationSpec = tween(durationMillis = 90),
        label = "pngBounce"
    )

    val targetScale = if (activeSpeaking) 1f + (0.025f * speechLevel + 0.01f) else 1f
    val animatedScale by animateFloatAsState(
        targetValue = targetScale,
        animationSpec = tween(durationMillis = 90),
        label = "pngScale"
    )

    val brightnessFilter = remember(animatedBrightness) {
        ColorFilter.colorMatrix(ColorMatrix(buildBrightnessColorMatrixValues(animatedBrightness)))
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color.White),
        contentAlignment = Alignment.Center
    ) {
        val bitmap = loadedBitmap
        if (bitmap != null) {
            Image(
                bitmap = bitmap,
                contentDescription = "2D Character Avatar",
                contentScale = ContentScale.Fit,
                colorFilter = brightnessFilter,
                modifier = Modifier
                    .fillMaxSize()
                    .padding(top = 64.dp, bottom = 84.dp, start = 16.dp, end = 16.dp)
                    .graphicsLayer {
                        translationY = animatedBouncePx
                        scaleX = animatedScale
                        scaleY = animatedScale
                    }
            )
        } else if (loadAttempted) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
                modifier = Modifier.padding(horizontal = 32.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.Image,
                    contentDescription = null,
                    tint = Color(0xFF94A3B8),
                    modifier = Modifier.size(56.dp)
                )
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = "Mode 2D PNGTuber Aktif",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color(0xFF0F172A)
                )
                Spacer(modifier = Modifier.height(6.dp))
                Text(
                    text = "Tambahkan default.png di assets/ atau import gambar di Settings → Character Appearance.",
                    fontSize = 13.sp,
                    color = Color(0xFF64748B),
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

private fun decodeAvatarImage(context: Context, imageId: String): ImageBitmap? {
    return runCatching {
        val maxEdge = 2048
        if (imageId.startsWith("asset:")) {
            val assetName = imageId.removePrefix("asset:")
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.assets.open(assetName).use { stream ->
                BitmapFactory.decodeStream(stream, null, bounds)
            }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@runCatching null

            val opts = BitmapFactory.Options().apply {
                inSampleSize = ImageAttachmentProcessor.calculateInSampleSize(
                    bounds.outWidth,
                    bounds.outHeight,
                    maxEdge
                )
            }
            context.assets.open(assetName).use { stream ->
                BitmapFactory.decodeStream(stream, null, opts)?.asImageBitmap()
            }
        } else {
            val path = imageId.removePrefix("file:")
            val file = File(path)
            if (!file.exists()) return@runCatching null

            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(file.absolutePath, bounds)
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@runCatching null

            val opts = BitmapFactory.Options().apply {
                inSampleSize = ImageAttachmentProcessor.calculateInSampleSize(
                    bounds.outWidth,
                    bounds.outHeight,
                    maxEdge
                )
            }
            BitmapFactory.decodeFile(file.absolutePath, opts)?.asImageBitmap()
        }
    }.getOrNull()
}
