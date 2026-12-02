package com.example.familia_android.data.local

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.util.Base64
import androidx.exifinterface.media.ExifInterface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream

data class PreparedImage(
    val cachePath: String,
    val jpegBytes: ByteArray,
    val base64DataUrl: String
) {
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is PreparedImage) return false
        return cachePath == other.cachePath &&
            jpegBytes.contentEquals(other.jpegBytes) &&
            base64DataUrl == other.base64DataUrl
    }

    override fun hashCode(): Int {
        var result = cachePath.hashCode()
        result = 31 * result + jpegBytes.contentHashCode()
        result = 31 * result + base64DataUrl.hashCode()
        return result
    }
}

object ImageAttachmentProcessor {

    private const val ATTACHMENTS_DIR = "attachments"
    const val DEFAULT_MAX_EDGE_PX = 1024
    const val DEFAULT_JPEG_QUALITY = 85

    fun getAttachmentsCacheDir(context: Context): File {
        val dir = File(context.cacheDir, ATTACHMENTS_DIR)
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    fun calculateInSampleSize(width: Int, height: Int, maxEdgePx: Int): Int {
        if (width <= 0 || height <= 0 || maxEdgePx <= 0) return 1
        var inSampleSize = 1
        val longestEdge = maxOf(width, height)
        while (longestEdge / (inSampleSize * 2) >= maxEdgePx) {
            inSampleSize *= 2
        }
        return inSampleSize
    }

    fun calculateTargetDimensions(width: Int, height: Int, maxEdgePx: Int): Pair<Int, Int> {
        if (width <= 0 || height <= 0 || maxEdgePx <= 0) return width to height
        val longestEdge = maxOf(width, height)
        if (longestEdge <= maxEdgePx) return width to height
        val scale = maxEdgePx.toFloat() / longestEdge.toFloat()
        val targetW = (width * scale).toInt().coerceAtLeast(1)
        val targetH = (height * scale).toInt().coerceAtLeast(1)
        return targetW to targetH
    }

    suspend fun prepareFromUri(
        context: Context,
        uri: Uri,
        maxEdgePx: Int = DEFAULT_MAX_EDGE_PX,
        jpegQuality: Int = DEFAULT_JPEG_QUALITY
    ): Result<PreparedImage> = withContext(Dispatchers.IO) {
        runCatching {
            val orientation = context.contentResolver.openInputStream(uri)?.use { stream ->
                ExifInterface(stream).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL
                )
            } ?: ExifInterface.ORIENTATION_NORMAL

            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, bounds)
            } ?: throw IllegalStateException("Tidak dapat membuka gambar dari galeri")

            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                throw IllegalArgumentException("File gambar tidak valid")
            }

            val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = calculateInSampleSize(bounds.outWidth, bounds.outHeight, maxEdgePx)
            }
            val sampled = context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, decodeOpts)
            } ?: throw IllegalStateException("Gagal membaca bitmap gambar")

            finalizeBitmap(context, sampled, orientation, maxEdgePx, jpegQuality)
        }
    }

    suspend fun prepareFromFile(
        context: Context,
        file: File,
        maxEdgePx: Int = DEFAULT_MAX_EDGE_PX,
        jpegQuality: Int = DEFAULT_JPEG_QUALITY,
        deleteSourceFile: Boolean = false
    ): Result<PreparedImage> = withContext(Dispatchers.IO) {
        try {
            runCatching {
                if (!file.exists()) {
                    throw IllegalStateException("File kamera tidak ditemukan")
                }
                val orientation = ExifInterface(file.absolutePath).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL
                )
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeFile(file.absolutePath, bounds)
                if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                    throw IllegalArgumentException("Foto hasil kamera tidak valid")
                }

                val decodeOpts = BitmapFactory.Options().apply {
                    inSampleSize = calculateInSampleSize(bounds.outWidth, bounds.outHeight, maxEdgePx)
                }
                val sampled = BitmapFactory.decodeFile(file.absolutePath, decodeOpts)
                    ?: throw IllegalStateException("Gagal memproses foto kamera")

                finalizeBitmap(context, sampled, orientation, maxEdgePx, jpegQuality)
            }
        } finally {
            if (deleteSourceFile && file.exists()) {
                runCatching { file.delete() }
            }
        }
    }

    private fun finalizeBitmap(
        context: Context,
        sampled: Bitmap,
        exifOrientation: Int,
        maxEdgePx: Int,
        jpegQuality: Int
    ): PreparedImage {
        val oriented = applyExifOrientation(sampled, exifOrientation)
        if (oriented !== sampled) sampled.recycle()

        val (targetW, targetH) = calculateTargetDimensions(oriented.width, oriented.height, maxEdgePx)
        val resized = if (targetW != oriented.width || targetH != oriented.height) {
            Bitmap.createScaledBitmap(oriented, targetW, targetH, true).also {
                if (it !== oriented) oriented.recycle()
            }
        } else {
            oriented
        }

        val jpegBytes = ByteArrayOutputStream().use { out ->
            resized.compress(Bitmap.CompressFormat.JPEG, jpegQuality.coerceIn(50, 95), out)
            resized.recycle()
            out.toByteArray()
        }

        val cacheFile = File(getAttachmentsCacheDir(context), "attach_${System.currentTimeMillis()}.jpg")
        FileOutputStream(cacheFile).use { fos ->
            fos.write(jpegBytes)
        }

        val base64 = Base64.encodeToString(jpegBytes, Base64.NO_WRAP)
        val base64DataUrl = "data:image/jpeg;base64,$base64"

        return PreparedImage(
            cachePath = cacheFile.absolutePath,
            jpegBytes = jpegBytes,
            base64DataUrl = base64DataUrl
        )
    }

    private fun applyExifOrientation(bitmap: Bitmap, orientation: Int): Bitmap {
        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {
                matrix.postRotate(90f)
                matrix.postScale(-1f, 1f)
            }
            ExifInterface.ORIENTATION_TRANSVERSE -> {
                matrix.postRotate(270f)
                matrix.postScale(-1f, 1f)
            }
            else -> return bitmap
        }
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    }
}
