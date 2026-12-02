package com.example.familia_android.data.local

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

data class Model3dItem(
    val id: String,          // e.g. "asset:default.vrm" or "file:/path/to/model.vrm"
    val displayName: String, // e.g. "default.vrm"
    val isBuiltIn: Boolean
)

data class Image2dItem(
    val id: String,          // e.g. "asset:default.png" or "file:/path/to/png-tuber.png"
    val displayName: String, // e.g. "default" or "png-tuber"
    val isBuiltIn: Boolean
)

data class GgufModelInfo(
    val filePath: String,
    val fileName: String,
    val sizeMb: Long,
    val isValidGguf: Boolean,
    val version: Int = 0,
    val tensorCount: Long = 0,
    val architecture: String = "llama",
    val modelName: String = ""
)

object ModelFileManager {

    val defaultFallbackModel = "default.vrm"
    const val defaultFallback2dImage = "default.png"
    private val supported2dExtensions = listOf(".png", ".jpg", ".jpeg", ".webp")

    fun isSupported2dImageFile(fileName: String): Boolean {
        return supported2dExtensions.any { fileName.endsWith(it, ignoreCase = true) }
    }

    fun clean2dDisplayName(fileName: String): String {
        return fileName
            .replace(Regex("\\.(png|jpe?g|webp)$", RegexOption.IGNORE_CASE), "")
            .replace("_", " ")
            .trim()
            .ifBlank { fileName }
    }

    fun cleanModelDisplayName(fileName: String): String {
        return fileName
            .replace(Regex("\\.(vrm|glb|wrl|zip)+$", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\.(vrm|glb)+$", RegexOption.IGNORE_CASE), "")
            .replace("_", " ")
            .trim()
            .ifBlank { fileName }
    }

    fun get3dModelsDir(context: Context): File {
        val dir = File(context.filesDir, "models/3d")
        if (!dir.exists()) dir.mkdirs()
        // Also ensure external app-specific folder exists for USB / File Manager copy-paste
        context.getExternalFilesDir("models/3d")?.mkdirs()
        return dir
    }

    fun getLlmModelsDir(context: Context): File {
        val dir = File(context.filesDir, "models/llm")
        if (!dir.exists()) dir.mkdirs()
        context.getExternalFilesDir("models/llm")?.mkdirs()
        return dir
    }

    fun get2dImagesDir(context: Context): File {
        val dir = File(context.filesDir, "models/images")
        if (!dir.exists()) dir.mkdirs()
        context.getExternalFilesDir("models/images")?.mkdirs()
        return dir
    }

    fun resolve2dImageList(importedItems: List<Image2dItem>): List<Image2dItem> {
        if (importedItems.isNotEmpty()) {
            return importedItems
        }
        return listOf(
            Image2dItem(
                id = "asset:$defaultFallback2dImage",
                displayName = "default",
                isBuiltIn = true
            )
        )
    }

    fun listAvailable2dImages(context: Context): List<Image2dItem> {
        val importedItems = mutableListOf<Image2dItem>()
        val seenPaths = mutableSetOf<String>()

        val dirs = listOfNotNull(
            get2dImagesDir(context),
            context.getExternalFilesDir("models/images")
        )

        for (dir in dirs) {
            dir.listFiles()
                ?.filter { it.isFile && isSupported2dImageFile(it.name) }
                ?.sortedBy { it.name.lowercase() }
                ?.forEach { file ->
                    if (seenPaths.add(file.absolutePath)) {
                        importedItems.add(
                            Image2dItem(
                                id = "file:${file.absolutePath}",
                                displayName = clean2dDisplayName(file.name),
                                isBuiltIn = false
                            )
                        )
                    }
                }
        }

        return resolve2dImageList(importedItems)
    }

    fun delete2dImage(item: Image2dItem): Boolean {
        if (item.isBuiltIn) return false
        val path = item.id.removePrefix("file:")
        val file = File(path)
        return try {
            if (file.exists()) file.delete() else false
        } catch (_: Exception) {
            false
        }
    }

    suspend fun import2dImageFromUri(context: Context, uri: Uri): Result<Image2dItem> =
        withContext(Dispatchers.IO) {
            try {
                val rawName = queryDisplayName(context, uri) ?: "avatar_${System.currentTimeMillis()}.png"
                val safeName = sanitizeFileName(rawName).let {
                    if (!isSupported2dImageFile(it)) "$it.png" else it
                }

                val targetFile = File(get2dImagesDir(context), safeName)
                context.contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(targetFile).use { output ->
                        input.copyTo(output)
                    }
                } ?: return@withContext Result.failure(IllegalStateException("Tidak dapat membuka gambar dari penyimpanan HP"))

                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeFile(targetFile.absolutePath, bounds)
                if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                    targetFile.delete()
                    return@withContext Result.failure(
                        IllegalArgumentException("File '$safeName' bukan gambar 2D (.png / .jpg / .webp) yang valid.")
                    )
                }

                Result.success(
                    Image2dItem(
                        id = "file:${targetFile.absolutePath}",
                        displayName = clean2dDisplayName(targetFile.name),
                        isBuiltIn = false
                    )
                )
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    fun listAvailable3dModels(context: Context): List<Model3dItem> {
        val importedItems = mutableListOf<Model3dItem>()
        val seenPaths = mutableSetOf<String>()

        val dirs = listOfNotNull(
            get3dModelsDir(context),
            context.getExternalFilesDir("models/3d")
        )

        for (dir in dirs) {
            dir.listFiles()
                ?.filter { it.isFile && (it.name.endsWith(".vrm", true) || it.name.endsWith(".glb", true)) }
                ?.sortedBy { it.name.lowercase() }
                ?.forEach { file ->
                    if (seenPaths.add(file.absolutePath)) {
                        importedItems.add(
                            Model3dItem(
                                id = "file:${file.absolutePath}",
                                displayName = cleanModelDisplayName(file.name),
                                isBuiltIn = false
                            )
                        )
                    }
                }
        }

        if (importedItems.isNotEmpty()) {
            return importedItems
        }

        return listOf(
            Model3dItem(
                id = "asset:$defaultFallbackModel",
                displayName = "familia",
                isBuiltIn = true
            )
        )
    }

    fun delete3dModel(item: Model3dItem): Boolean {
        if (item.isBuiltIn) return false
        val path = item.id.removePrefix("file:")
        val file = File(path)
        return try {
            if (file.exists()) file.delete() else false
        } catch (_: Exception) {
            false
        }
    }

    private val supportedLlmExtensions = listOf(".litertlm", ".task")

    fun isSupportedLlmFile(fileName: String): Boolean {
        if (fileName.contains("_cache", ignoreCase = true)) return false
        return supportedLlmExtensions.any { fileName.endsWith(it, ignoreCase = true) }
    }

    fun deleteLlmModel(filePath: String): Boolean {
        val file = File(filePath)
        val parent = file.parentFile
        val baseName = file.name
        val deleted = try {
            if (file.exists()) file.delete() else false
        } catch (_: Exception) {
            false
        }
        // Also clean up any LiteRT-LM generated cache files associated with this model
        if (deleted && parent != null && parent.exists()) {
            parent.listFiles()?.forEach { candidate ->
                if (candidate.isFile && candidate.name.startsWith("${baseName}_") && candidate.name.endsWith(".bin", ignoreCase = true)) {
                    runCatching { candidate.delete() }
                }
            }
        }
        return deleted
    }

    fun listAvailableGgufModels(context: Context): List<GgufModelInfo> {
        val models = mutableListOf<GgufModelInfo>()
        val seenPaths = mutableSetOf<String>()

        val dirs = listOfNotNull(
            getLlmModelsDir(context),
            context.getExternalFilesDir("models/llm")
        )

        for (dir in dirs) {
            dir.listFiles()
                ?.filter { it.isFile && isSupportedLlmFile(it.name) }
                ?.sortedBy { it.name.lowercase() }
                ?.forEach { file ->
                    if (seenPaths.add(file.absolutePath)) {
                        models.add(inspectGgufFile(file))
                    }
                }
        }
        return models
    }

    suspend fun import3dModelFromUri(context: Context, uri: Uri): Result<Model3dItem> =
        withContext(Dispatchers.IO) {
            try {
                val rawName = queryDisplayName(context, uri) ?: "custom_model_${System.currentTimeMillis()}.vrm"
                val safeName = sanitizeFileName(rawName).let {
                    if (!it.endsWith(".vrm", true) && !it.endsWith(".glb", true)) "$it.vrm" else it
                }

                val targetFile = File(get3dModelsDir(context), safeName)
                context.contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(targetFile).use { output ->
                        input.copyTo(output)
                    }
                } ?: return@withContext Result.failure(IllegalStateException("Tidak dapat membuka file dari penyimpanan HP"))

                // Validate GLB/VRM header ("glTF" = 0x46546C67)
                if (!isValidGlbOrVrm(targetFile)) {
                    targetFile.delete()
                    return@withContext Result.failure(
                        IllegalArgumentException("File '$safeName' bukan format 3D .vrm atau .glb yang valid.")
                    )
                }

                Result.success(
                    Model3dItem(
                        id = "file:${targetFile.absolutePath}",
                        displayName = cleanModelDisplayName(targetFile.name),
                        isBuiltIn = false
                    )
                )
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun importGgufModelFromUri(context: Context, uri: Uri): Result<GgufModelInfo> =
        withContext(Dispatchers.IO) {
            try {
                val rawName = queryDisplayName(context, uri) ?: "model_${System.currentTimeMillis()}.litertlm"
                val safeName = sanitizeFileName(rawName).let {
                    if (!isSupportedLlmFile(it)) "$it.litertlm" else it
                }

                val targetFile = File(getLlmModelsDir(context), safeName)
                context.contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(targetFile).use { output ->
                        input.copyTo(output, bufferSize = 64 * 1024)
                    }
                } ?: return@withContext Result.failure(IllegalStateException("Tidak dapat membuka file model LiteRT-LM dari penyimpanan HP"))

                val info = inspectGgufFile(targetFile)
                if (!info.isValidGguf) {
                    targetFile.delete()
                    return@withContext Result.failure(
                        IllegalArgumentException("File '$safeName' bukan file model LiteRT-LM (.litertlm / .task / .bin) yang valid.")
                    )
                }

                Result.success(info)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    private fun isValidGlbOrVrm(file: File): Boolean {
        if (!file.exists() || file.length() < 20) return false
        return try {
            FileInputStream(file).use { fis ->
                val header = ByteArray(4)
                if (fis.read(header) != 4) return false
                val magic = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN).int
                magic == 0x46546C67 // "glTF"
            }
        } catch (_: Exception) {
            false
        }
    }

    fun inspectGgufFile(file: File): GgufModelInfo {
        val sizeMb = file.length() / (1024 * 1024)
        // Ensure file exists, is at least 1 MB, and has a valid LiteRT-LM extension
        if (!file.exists() || file.length() < 1024 * 1024 || !isSupportedLlmFile(file.name)) {
            return GgufModelInfo(
                filePath = file.absolutePath,
                fileName = file.name,
                sizeMb = sizeMb,
                isValidGguf = false
            )
        }

        val cleanDisplayName = file.nameWithoutExtension
            .replace("-", " ")
            .replace("_", " ")

        return GgufModelInfo(
            filePath = file.absolutePath,
            fileName = file.name,
            sizeMb = sizeMb,
            isValidGguf = true,
            version = 1,
            tensorCount = 0,
            architecture = inferArchitectureFromName(file.name),
            modelName = cleanDisplayName
        )
    }

    private fun inferArchitectureFromName(name: String): String {
        val lower = name.lowercase()
        return when {
            "gemma-4" in lower || "gemma4" in lower -> "gemma4-litertlm"
            "gemma" in lower -> "gemma-litertlm"
            "qwen" in lower -> "qwen-litertlm"
            "llama" in lower -> "llama-litertlm"
            "phi" in lower -> "phi-litertlm"
            else -> "litert-lm"
        }
    }

    private fun queryDisplayName(context: Context, uri: Uri): String? {
        return try {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        if (idx >= 0) cursor.getString(idx) else null
                    } else null
                }
        } catch (_: Exception) {
            uri.lastPathSegment
        }
    }

    private fun sanitizeFileName(name: String): String {
        return name.replace(Regex("[^a-zA-Z0-9._-]"), "_")
    }
}

