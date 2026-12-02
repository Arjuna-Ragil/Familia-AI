package com.example.familia_android.data.audio

import android.content.Context
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.StorageService
import java.io.File
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

object VoskManager {
    private const val TAG = "VoskManager"
    private const val ASSET_MODEL_NAME = "vosk-model-small-en-us-0.15"

    private var voskModel: Model? = null
    private var isInitializing = false

    val isModelLoaded: Boolean
        get() = voskModel != null

    suspend fun initModel(context: Context): Result<Model> = withContext(Dispatchers.IO) {
        voskModel?.let { return@withContext Result.success(it) }

        if (isInitializing) {
            return@withContext Result.failure(IllegalStateException("Vosk model initialization is already in progress"))
        }

        isInitializing = true
        try {
            // First check if already unpacked in internal filesDir
            val fallbackDir = File(context.filesDir, "vosk-model")
            if (File(fallbackDir, "am").exists() && File(fallbackDir, "conf/model.conf").exists()) {
                Log.i(TAG, "Loading existing Vosk model from disk: ${fallbackDir.absolutePath}")
                val model = Model(fallbackDir.absolutePath)
                voskModel = model
                return@withContext Result.success(model)
            }

            // Try Vosk StorageService.unpack
            val model = try {
                suspendCancellableCoroutine<Model> { cont ->
                    StorageService.unpack(
                        context,
                        ASSET_MODEL_NAME,
                        "vosk",
                        { loadedModel ->
                            Log.i(TAG, "Vosk model successfully unpacked via StorageService")
                            voskModel = loadedModel
                            cont.resume(loadedModel)
                        },
                        { exception ->
                            Log.w(TAG, "StorageService.unpack failed, falling back to manual copy: ${exception.message}")
                            cont.resumeWithException(exception)
                        }
                    )
                }
            } catch (e: Exception) {
                // Fallback: Copy assets manually to fallbackDir
                Log.i(TAG, "Extracting Vosk model manually to ${fallbackDir.absolutePath}...")
                copyAssetFolderRecursively(context, ASSET_MODEL_NAME, fallbackDir)
                val manualModel = Model(fallbackDir.absolutePath)
                voskModel = manualModel
                manualModel
            }

            Result.success(model)
        } catch (e: Exception) {
            Log.e(TAG, "Error initializing Vosk model: ${e.message}", e)
            Result.failure(e)
        } finally {
            isInitializing = false
        }
    }

    private fun copyAssetFolderRecursively(context: Context, srcAssetPath: String, targetDir: File) {
        if (!targetDir.exists()) targetDir.mkdirs()
        val list = context.assets.list(srcAssetPath) ?: return
        for (item in list) {
            val childSrc = "$srcAssetPath/$item"
            val childTarget = File(targetDir, item)
            val subList = context.assets.list(childSrc)
            if (subList != null && subList.isNotEmpty()) {
                copyAssetFolderRecursively(context, childSrc, childTarget)
            } else {
                context.assets.open(childSrc).use { input ->
                    java.io.FileOutputStream(childTarget).use { output ->
                        input.copyTo(output)
                    }
                }
            }
        }
    }

    fun createRecognizer(sampleRate: Float = 16000.0f, grammarWords: List<String>): Recognizer? {
        val model = voskModel ?: return null
        return try {
            if (grammarWords.isNotEmpty()) {
                val formattedWords = grammarWords
                    .map { it.lowercase().trim().replace("\"", "") }
                    .filter { it.isNotBlank() }
                    .distinct()

                val grammarJson = "[${formattedWords.joinToString(", ") { "\"$it\"" }}, \"[unk]\"]"
                Log.d(TAG, "Creating Vosk Recognizer with grammar: $grammarJson")
                Recognizer(model, sampleRate, grammarJson)
            } else {
                Recognizer(model, sampleRate)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to create Vosk Recognizer: ${e.message}", e)
            null
        }
    }
}
