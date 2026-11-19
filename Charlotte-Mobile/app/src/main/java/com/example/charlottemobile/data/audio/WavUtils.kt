package com.example.charlottemobile.data.audio

import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.sqrt

object WavUtils {

    fun calculateRms(buffer: ShortArray, readSize: Int): Float {
        if (readSize <= 0) return 0f
        var sumSquares = 0.0
        for (i in 0 until readSize) {
            val sample = buffer[i].toDouble() / 32768.0
            sumSquares += sample * sample
        }
        return sqrt(sumSquares / readSize).toFloat()
    }

    fun pcmToWav(
        pcmData: ByteArray,
        sampleRate: Int = 16000,
        channels: Int = 1,
        bitsPerSample: Int = 16
    ): ByteArray {
        val totalAudioLen = pcmData.size.toLong()
        val totalDataLen = totalAudioLen + 36
        val byteRate = (sampleRate * channels * bitsPerSample / 8).toLong()

        val header = ByteArray(44)
        val buf = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN)

        // RIFF header
        buf.put('R'.code.toByte())
        buf.put('I'.code.toByte())
        buf.put('F'.code.toByte())
        buf.put('F'.code.toByte())
        buf.putInt(totalDataLen.toInt())
        buf.put('W'.code.toByte())
        buf.put('A'.code.toByte())
        buf.put('V'.code.toByte())
        buf.put('E'.code.toByte())

        // fmt chunk
        buf.put('f'.code.toByte())
        buf.put('m'.code.toByte())
        buf.put('t'.code.toByte())
        buf.put(' '.code.toByte())
        buf.putInt(16) // Subchunk1Size for PCM
        buf.putShort(1.toShort()) // AudioFormat 1 = PCM
        buf.putShort(channels.toShort())
        buf.putInt(sampleRate)
        buf.putInt(byteRate.toInt())
        buf.putShort((channels * bitsPerSample / 8).toShort()) // BlockAlign
        buf.putShort(bitsPerSample.toShort())

        // data chunk
        buf.put('d'.code.toByte())
        buf.put('a'.code.toByte())
        buf.put('t'.code.toByte())
        buf.put('a'.code.toByte())
        buf.putInt(totalAudioLen.toInt())

        val out = ByteArrayOutputStream(44 + pcmData.size)
        out.write(header)
        out.write(pcmData)
        return out.toByteArray()
    }
}

