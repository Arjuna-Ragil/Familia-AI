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

object ModelFileManager {

    const val defaultFallbackModel = "default.vrm"
    const val defaultFallback2dImage = "default.png"

    private const val DIR_3D_MODELS = "models/3d"
    private const val DIR_2D_IMAGES = "models/images"
    private const val DIR_LLM_MODELS = "models/llm"
    private const val GLTF_MAGIC = 0x46546C67 // "glTF"
    private const val MIN_LLM_SIZE_BYTES = 1024L * 1024L

    private val supported2dExtensions = listOf(".png", ".jpg", ".jpeg", ".webp")
    private val supported3dExtensions = listOf(".vrm", ".glb")
    private val supportedLlmExtensions = listOf(".litertlm", ".task")

    fun isSupported2dImageFile(fileName: String): Boolean {
        return supported2dExtensions.any { fileName.endsWith(it, ignoreCase = true) }
    }

    fun isSupported3dModelFile(fileName: String): Boolean {
        return supported3dExtensions.any { fileName.endsWith(it, ignoreCase = true) }
    }

    fun isSupportedLlmFile(fileName: String): Boolean {
        if (fileName.contains("_cache", ignoreCase = true)) return false
        return supportedLlmExtensions.any { fileName.endsWith(it, ignoreCase = true) }
    }

    fun clean2dDisplayName(fileName: String): String {
        return cleanDisplayName(fileName, Regex("\\.(png|jpe?g|webp)$", RegexOption.IGNORE_CASE))
    }

    fun cleanModelDisplayName(fileName: String): String {
        val cleaned = fileName
            .replace(Regex("\\.(vrm|glb|wrl|zip)+$", RegexOption.IGNORE_CASE), "")
        return cleanDisplayName(cleaned, Regex("\\.(vrm|glb)+$", RegexOption.IGNORE_CASE))
    }

    fun get3dModelsDir(context: Context): File = ensureSubDir(context, DIR_3D_MODELS)
    fun get2dImagesDir(context: Context): File = ensureSubDir(context, DIR_2D_IMAGES)
    fun getLlmModelsDir(context: Context): File = ensureSubDir(context, DIR_LLM_MODELS)

    fun resolve2dImageList(importedItems: List<Image2dItem>): List<Image2dItem> {
        if (importedItems.isNotEmpty()) return importedItems
        return listOf(
            Image2dItem(
                id = "asset:$defaultFallback2dImage",
                displayName = "default",
                isBuiltIn = true
            )
        )
    }

    fun listAvailable2dImages(context: Context): List<Image2dItem> {
        val imported = scanUniqueFiles(context, DIR_2D_IMAGES) { isSupported2dImageFile(it.name) }
            .map { file ->
                Image2dItem(
                    id = "file:${file.absolutePath}",
                    displayName = clean2dDisplayName(file.name),
                    isBuiltIn = false
                )
            }
        return resolve2dImageList(imported)
    }

    fun listAvailable3dModels(context: Context): List<Model3dItem> {
        val imported = scanUniqueFiles(context, DIR_3D_MODELS) { isSupported3dModelFile(it.name) }
            .map { file ->
                Model3dItem(
                    id = "file:${file.absolutePath}",
                    displayName = cleanModelDisplayName(file.name),
                    isBuiltIn = false
                )
            }
        if (imported.isNotEmpty()) return imported

        return listOf(
            Model3dItem(
                id = "asset:$defaultFallbackModel",
                displayName = "familia",
                isBuiltIn = true
            )
        )
    }

    fun listAvailableGgufModels(context: Context): List<GgufModelInfo> {
        return scanUniqueFiles(context, DIR_LLM_MODELS) { isSupportedLlmFile(it.name) }
            .map(::inspectGgufFile)
    }

    fun delete2dImage(item: Image2dItem): Boolean = deleteManagedFile(item.isBuiltIn, item.id)
    fun delete3dModel(item: Model3dItem): Boolean = deleteManagedFile(item.isBuiltIn, item.id)

    fun deleteLlmModel(filePath: String): Boolean {
        val file = File(filePath)
        val parent = file.parentFile
        val baseName = file.name
        val deleted = try {
            if (file.exists()) file.delete() else false
        } catch (_: Exception) {
            false
        }
        // Clean up any LiteRT-LM generated cache files associated with this model
        if (deleted && parent != null && parent.exists()) {
            parent.listFiles()?.forEach { candidate ->
                if (candidate.isFile && candidate.name.startsWith("${baseName}_") && candidate.name.endsWith(".bin", ignoreCase = true)) {
                    runCatching { candidate.delete() }
                }
            }
        }
        return deleted
    }

    suspend fun import2dImageFromUri(context: Context, uri: Uri): Result<Image2dItem> =
        importUriToSubDir(
            context = context,
            uri = uri,
            subDir = DIR_2D_IMAGES,
            fallbackName = "avatar_${System.currentTimeMillis()}.png",
            normalizeExtension = { name -> if (!isSupported2dImageFile(name)) "$name.png" else name },
            bufferSize = 8 * 1024,
            validateAndBuild = { targetFile ->
                if (!isValidImageFile(targetFile)) {
                    Result.failure(
                        IllegalArgumentException("File '${targetFile.name}' is not a valid 2D image (.png / .jpg / .webp).")
                    )
                } else {
                    Result.success(
                        Image2dItem(
                            id = "file:${targetFile.absolutePath}",
                            displayName = clean2dDisplayName(targetFile.name),
                            isBuiltIn = false
                        )
                    )
                }
            }
        )

    suspend fun import3dModelFromUri(context: Context, uri: Uri): Result<Model3dItem> =
        importUriToSubDir(
            context = context,
            uri = uri,
            subDir = DIR_3D_MODELS,
            fallbackName = "custom_model_${System.currentTimeMillis()}.vrm",
            normalizeExtension = { name -> if (!isSupported3dModelFile(name)) "$name.vrm" else name },
            bufferSize = 8 * 1024,
            validateAndBuild = { targetFile ->
                if (!isValidGlbOrVrm(targetFile)) {
                    Result.failure(
                        IllegalArgumentException("File '${targetFile.name}' is not a valid 3D model (.vrm / .glb).")
                    )
                } else {
                    Result.success(
                        Model3dItem(
                            id = "file:${targetFile.absolutePath}",
                            displayName = cleanModelDisplayName(targetFile.name),
                            isBuiltIn = false
                        )
                    )
                }
            }
        )

    suspend fun importGgufModelFromUri(context: Context, uri: Uri): Result<GgufModelInfo> =
        importUriToSubDir(
            context = context,
            uri = uri,
            subDir = DIR_LLM_MODELS,
            fallbackName = "model_${System.currentTimeMillis()}.litertlm",
            normalizeExtension = { name -> if (!isSupportedLlmFile(name)) "$name.litertlm" else name },
            bufferSize = 64 * 1024,
            validateAndBuild = { targetFile ->
                val info = inspectGgufFile(targetFile)
                if (!info.isValidGguf) {
                    Result.failure(
                        IllegalArgumentException("File '${targetFile.name}' is not a valid LiteRT-LM model (.litertlm / .task).")
                    )
                } else {
                    Result.success(info)
                }
            }
        )

    fun inspectGgufFile(file: File): GgufModelInfo {
        val sizeMb = file.length() / (1024 * 1024)
        if (!file.exists() || file.length() < MIN_LLM_SIZE_BYTES || !isSupportedLlmFile(file.name)) {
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

    private fun ensureSubDir(context: Context, subDir: String): File {
        val internalDir = File(context.filesDir, subDir)
        if (!internalDir.exists()) internalDir.mkdirs()
        // Keep external app-specific folder created so users can copy files via USB/File Manager
        context.getExternalFilesDir(subDir)?.mkdirs()
        return internalDir
    }

    private fun scanUniqueFiles(context: Context, subDir: String, predicate: (File) -> Boolean): List<File> {
        val results = mutableListOf<File>()
        val seenPaths = mutableSetOf<String>()
        val dirs = listOfNotNull(
            ensureSubDir(context, subDir),
            context.getExternalFilesDir(subDir)
        )

        for (dir in dirs) {
            dir.listFiles()
                ?.filter { it.isFile && predicate(it) }
                ?.sortedBy { it.name.lowercase() }
                ?.forEach { file ->
                    if (seenPaths.add(file.absolutePath)) {
                        results.add(file)
                    }
                }
        }
        return results
    }

    private fun deleteManagedFile(isBuiltIn: Boolean, itemId: String): Boolean {
        if (isBuiltIn) return false
        val file = File(itemId.removePrefix("file:"))
        return try {
            if (file.exists()) file.delete() else false
        } catch (_: Exception) {
            false
        }
    }

    private suspend fun <T> importUriToSubDir(
        context: Context,
        uri: Uri,
        subDir: String,
        fallbackName: String,
        normalizeExtension: (String) -> String,
        bufferSize: Int,
        validateAndBuild: (File) -> Result<T>
    ): Result<T> = withContext(Dispatchers.IO) {
        try {
            val rawName = queryDisplayName(context, uri) ?: fallbackName
            val safeName = normalizeExtension(sanitizeFileName(rawName))
            val targetFile = File(ensureSubDir(context, subDir), safeName)

            context.contentResolver.openInputStream(uri)?.use { input ->
                FileOutputStream(targetFile).use { output ->
                    input.copyTo(output, bufferSize = bufferSize)
                }
            } ?: return@withContext Result.failure(
                IllegalStateException("Unable to open file from device storage.")
            )

            val validation = validateAndBuild(targetFile)
            if (validation.isFailure) {
                runCatching { targetFile.delete() }
            }
            validation
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun isValidImageFile(file: File): Boolean {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.absolutePath, bounds)
        return bounds.outWidth > 0 && bounds.outHeight > 0
    }

    private fun isValidGlbOrVrm(file: File): Boolean {
        if (!file.exists() || file.length() < 20) return false
        return try {
            FileInputStream(file).use { fis ->
                val header = ByteArray(4)
                if (fis.read(header) != 4) return false
                val magic = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN).int
                magic == GLTF_MAGIC
            }
        } catch (_: Exception) {
            false
        }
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

    private fun cleanDisplayName(fileName: String, extensionRegex: Regex): String {
        return fileName
            .replace(extensionRegex, "")
            .replace("_", " ")
            .trim()
            .ifBlank { fileName }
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
