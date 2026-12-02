package com.example.familia_android

import com.example.familia_android.data.local.Image2dItem
import com.example.familia_android.data.local.ImageAttachmentProcessor
import com.example.familia_android.data.local.ModelFileManager
import com.example.familia_android.data.model.Message
import com.example.familia_android.ui.renderer.buildBrightnessColorMatrixValues
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ImageVisionUnitTest {

    @Test
    fun testImageSamplingAndTargetDimensions() {
        assertEquals(1, ImageAttachmentProcessor.calculateInSampleSize(800, 600, 1024))
        assertEquals(2, ImageAttachmentProcessor.calculateInSampleSize(4000, 3000, 1024))
        assertEquals(4, ImageAttachmentProcessor.calculateInSampleSize(4096, 3072, 1024))

        val (unchangedW, unchangedH) = ImageAttachmentProcessor.calculateTargetDimensions(800, 600, 1024)
        assertEquals(800, unchangedW)
        assertEquals(600, unchangedH)

        val (scaledW, scaledH) = ImageAttachmentProcessor.calculateTargetDimensions(2048, 1024, 1024)
        assertEquals(1024, scaledW)
        assertEquals(512, scaledH)
    }

    @Test
    fun testMessageImagePathIsTransientInJson() {
        val msg = Message(
            role = "user",
            content = "Lihat ini",
            imagePath = "/tmp/attach_123.jpg"
        )
        val encoded = Json.encodeToString(msg)
        assertFalse(encoded.contains("imagePath"))
        assertTrue(encoded.contains("Lihat ini"))
    }

    @Test
    fun test2dImageFallbackAndExtensionFiltering() {
        assertTrue(ModelFileManager.isSupported2dImageFile("png-tuber.PNG"))
        assertTrue(ModelFileManager.isSupported2dImageFile("avatar.webp"))
        assertFalse(ModelFileManager.isSupported2dImageFile("model.vrm"))

        assertEquals("png tuber", ModelFileManager.clean2dDisplayName("png_tuber.png"))

        val fallback = ModelFileManager.resolve2dImageList(emptyList())
        assertEquals(1, fallback.size)
        assertEquals("asset:default.png", fallback[0].id)
        assertTrue(fallback[0].isBuiltIn)

        val customList = ModelFileManager.resolve2dImageList(
            listOf(Image2dItem(id = "file:/tmp/png-tuber.png", displayName = "png-tuber", isBuiltIn = false))
        )
        assertEquals(1, customList.size)
        assertEquals("png-tuber", customList[0].displayName)
        assertFalse(customList.any { it.id == "asset:default.png" })
    }

    @Test
    fun testPngBrightnessColorMatrix() {
        val dimmed = buildBrightnessColorMatrixValues(0.45f)
        assertEquals(0.45f, dimmed[0], 0.001f)
        assertEquals(0.45f, dimmed[6], 0.001f)
        assertEquals(0.45f, dimmed[12], 0.001f)
        assertEquals(1f, dimmed[18], 0.001f)
    }
}
