package com.example.charlottemobile.data.local

import android.content.Context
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
    val id: String,          // e.g. "asset:Charlotte.vrm" or "file:/path/to/model.vrm"
    val displayName: String, // e.g. "Charlotte.vrm (Default)" or "Clara_Casual.vrm"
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

    val builtIn3dModels = listOf(
        "Charlotte.vrm",
        "Charlotte-Home.vrm",
        "Charlotte-formal.vrm",
        "Charlotte-walk.vrm"
    )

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

    fun listAvailable3dModels(context: Context): List<Model3dItem> {
        val items = mutableListOf<Model3dItem>()

        // 1. Default built-in Charlotte VRM models in assets/
        builtIn3dModels.forEachIndexed { index, assetName ->
            val label = if (index == 0) "$assetName (Default)" else assetName
            items.add(
                Model3dItem(
                    id = "asset:$assetName",
                    displayName = label,
                    isBuiltIn = true
                )
            )
        }

        // 2. Imported models in internal app storage
        val internalDir = get3dModelsDir(context)
        internalDir.listFiles()
            ?.filter { it.isFile && (it.name.endsWith(".vrm", true) || it.name.endsWith(".glb", true)) }
            ?.sortedBy { it.name.lowercase() }
            ?.forEach { file ->
                items.add(
                    Model3dItem(
                        id = "file:${file.absolutePath}",
                        displayName = "${file.name} (Imported)",
                        isBuiltIn = false
                    )
                )
            }

        // 3. Models placed in external app storage (Android/data/.../files/models/3d)
        context.getExternalFilesDir("models/3d")?.listFiles()
            ?.filter { it.isFile && (it.name.endsWith(".vrm", true) || it.name.endsWith(".glb", true)) }
            ?.sortedBy { it.name.lowercase() }
            ?.forEach { file ->
                items.add(
                    Model3dItem(
                        id = "file:${file.absolutePath}",
                        displayName = "${file.name} (External)",
                        isBuiltIn = false
                    )
                )
            }

        return items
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
                ?.filter { it.isFile && it.name.endsWith(".gguf", ignoreCase = true) }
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
                        displayName = "${targetFile.name} (Imported)",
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
                val rawName = queryDisplayName(context, uri) ?: "model_${System.currentTimeMillis()}.gguf"
                val safeName = sanitizeFileName(rawName).let {
                    if (!it.endsWith(".gguf", true)) "$it.gguf" else it
                }

                val targetFile = File(getLlmModelsDir(context), safeName)
                context.contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(targetFile).use { output ->
                        input.copyTo(output, bufferSize = 64 * 1024)
                    }
                } ?: return@withContext Result.failure(IllegalStateException("Tidak dapat membuka file GGUF dari penyimpanan HP"))

                val info = inspectGgufFile(targetFile)
                if (!info.isValidGguf) {
                    targetFile.delete()
                    return@withContext Result.failure(
                        IllegalArgumentException("File '$safeName' bukan file model GGUF yang valid (Header GGUF tidak ditemukan).")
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
        if (!file.exists() || file.length() < 24) {
            return GgufModelInfo(
                filePath = file.absolutePath,
                fileName = file.name,
                sizeMb = sizeMb,
                isValidGguf = false
            )
        }

        return try {
            FileInputStream(file).use { fis ->
                val header = ByteArray(24)
                if (fis.read(header) != 24) {
                    return GgufModelInfo(file.absolutePath, file.name, sizeMb, false)
                }
                val buf = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN)
                val magic = buf.int
                // "GGUF" in little-endian is 0x46554747
                if (magic != 0x46554747) {
                    return GgufModelInfo(file.absolutePath, file.name, sizeMb, false)
                }
                val version = buf.int
                val tensorCount = buf.long
                val cleanDisplayName = file.nameWithoutExtension
                    .replace("-", " ")
                    .replace("_", " ")

                GgufModelInfo(
                    filePath = file.absolutePath,
                    fileName = file.name,
                    sizeMb = sizeMb,
                    isValidGguf = true,
                    version = version,
                    tensorCount = tensorCount,
                    architecture = inferArchitectureFromName(file.name),
                    modelName = cleanDisplayName
                )
            }
        } catch (_: Exception) {
            GgufModelInfo(file.absolutePath, file.name, sizeMb, false)
        }
    }

    private fun inferArchitectureFromName(name: String): String {
        val lower = name.lowercase()
        return when {
            "qwen" in lower -> "qwen2"
            "llama" in lower -> "llama"
            "gemma" in lower -> "gemma"
            "phi" in lower -> "phi3"
            "smollm" in lower -> "smollm"
            else -> "llama-gguf"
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

