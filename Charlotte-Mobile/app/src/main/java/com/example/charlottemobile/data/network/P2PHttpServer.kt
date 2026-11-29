package com.example.charlottemobile.data.network

import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket

class P2PHttpServer(
    private val onPairRequest: (body: String) -> Pair<Int, String>,
    private val onPingRequest: (authToken: String) -> Pair<Int, String>,
    private val onMessageRequest: (authToken: String, body: String) -> Pair<Int, String>
) {
    companion object {
        private const val TAG = "P2PHttpServer"
        private const val MAX_BODY_BYTES = 32 * 1024 // 32 KB limit
    }

    private var serverSocket: ServerSocket? = null
    private var acceptJob: Job? = null

    val isRunning: Boolean
        get() = serverSocket?.let { !it.isClosed && it.isBound } == true

    fun start(scope: CoroutineScope, bindIp: String, port: Int): Result<Unit> {
        stop()
        return try {
            val socket = ServerSocket().apply {
                reuseAddress = true
                bind(InetSocketAddress(InetAddress.getByName(bindIp), port), 50)
            }
            serverSocket = socket
            acceptJob = scope.launch(Dispatchers.IO) {
                Log.i(TAG, "P2P HTTP Server bound & listening on $bindIp:$port")
                while (isActive && !socket.isClosed) {
                    try {
                        val client = socket.accept()
                        launch(Dispatchers.IO) {
                            handleClient(client)
                        }
                    } catch (e: Exception) {
                        if (isActive && !socket.isClosed) {
                            Log.w(TAG, "Socket accept error: ${e.message}")
                        }
                    }
                }
            }
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to bind P2P HTTP Server on $bindIp:$port -> ${e.message}", e)
            stop()
            Result.failure(e)
        }
    }

    fun stop() {
        acceptJob?.cancel()
        acceptJob = null
        try {
            serverSocket?.close()
        } catch (_: Exception) {}
        serverSocket = null
    }

    private fun handleClient(socket: Socket) {
        socket.use { client ->
            try {
                client.soTimeout = 5000
                val input = BufferedInputStream(client.getInputStream())
                val output = client.getOutputStream()

                val requestLine = readLineCrlf(input) ?: return
                val parts = requestLine.trim().split(" ")
                if (parts.size < 2) {
                    writeJsonResponse(output, 400, """{"ok":false,"error":"Malformed HTTP request"}""")
                    return
                }

                val method = parts[0].uppercase()
                val rawPath = parts[1].substringBefore('?')

                val headers = mutableMapOf<String, String>()
                while (true) {
                    val headerLine = readLineCrlf(input) ?: break
                    if (headerLine.isEmpty()) break
                    val colonIdx = headerLine.indexOf(':')
                    if (colonIdx > 0) {
                        val key = headerLine.substring(0, colonIdx).trim().lowercase()
                        val value = headerLine.substring(colonIdx + 1).trim()
                        headers[key] = value
                    }
                }

                val contentLength = headers["content-length"]?.toIntOrNull() ?: 0
                val isChunked = headers["transfer-encoding"]?.contains("chunked", ignoreCase = true) == true

                if (contentLength > MAX_BODY_BYTES) {
                    writeJsonResponse(output, 413, """{"ok":false,"error":"Payload exceeds 32 KB limit"}""")
                    return
                }

                val bodyString = when {
                    isChunked -> readChunkedBody(input)
                    contentLength > 0 -> readFixedBody(input, contentLength)
                    else -> ""
                }

                if (bodyString == null) {
                    writeJsonResponse(output, 413, """{"ok":false,"error":"Payload exceeds 32 KB limit"}""")
                    return
                }

                val authHeader = headers["authorization"].orEmpty()
                val bearerToken = if (authHeader.startsWith("Bearer ", ignoreCase = true)) {
                    authHeader.substring(7).trim()
                } else {
                    ""
                }

                val (statusCode, jsonResponse) = when {
                    method == "POST" && rawPath == "/p2p/pair" -> onPairRequest(bodyString)
                    method == "GET" && rawPath == "/p2p/ping" -> onPingRequest(bearerToken)
                    method == "POST" && rawPath == "/p2p/message" -> onMessageRequest(bearerToken, bodyString)
                    else -> 404 to """{"ok":false,"error":"Not found"}"""
                }

                writeJsonResponse(output, statusCode, jsonResponse)
            } catch (e: Exception) {
                Log.w(TAG, "Error handling P2P client request: ${e.message}")
            }
        }
    }

    private fun readLineCrlf(input: InputStream): String? {
        val baos = ByteArrayOutputStream()
        var prev = -1
        while (true) {
            val b = input.read()
            if (b == -1) {
                return if (baos.size() == 0) null else baos.toString(Charsets.UTF_8.name())
            }
            if (b == '\n'.code) {
                val bytes = baos.toByteArray()
                val len = if (prev == '\r'.code && bytes.isNotEmpty()) bytes.size - 1 else bytes.size
                return String(bytes, 0, len, Charsets.UTF_8)
            }
            baos.write(b)
            prev = b
            if (baos.size() > 8192) return null
        }
    }

    private fun readFixedBody(input: InputStream, length: Int): String? {
        val buf = ByteArray(length)
        var offset = 0
        while (offset < length) {
            val read = input.read(buf, offset, length - offset)
            if (read == -1) break
            offset += read
        }
        return String(buf, 0, offset, Charsets.UTF_8)
    }

    private fun readChunkedBody(input: InputStream): String? {
        val out = ByteArrayOutputStream()
        while (true) {
            val sizeLine = readLineCrlf(input)?.substringBefore(';')?.trim() ?: break
            val chunkSize = sizeLine.toIntOrNull(16) ?: break
            if (chunkSize == 0) {
                readLineCrlf(input) // Consume trailing CRLF
                break
            }
            if (out.size() + chunkSize > MAX_BODY_BYTES) return null
            val chunkBuf = ByteArray(chunkSize)
            var offset = 0
            while (offset < chunkSize) {
                val read = input.read(chunkBuf, offset, chunkSize - offset)
                if (read == -1) break
                offset += read
            }
            out.write(chunkBuf, 0, offset)
            readLineCrlf(input) // Trailing CRLF after chunk
        }
        return out.toString(Charsets.UTF_8.name())
    }

    private fun writeJsonResponse(output: OutputStream, statusCode: Int, jsonBody: String) {
        val statusText = when (statusCode) {
            200 -> "OK"
            400 -> "Bad Request"
            401 -> "Unauthorized"
            403 -> "Forbidden"
            404 -> "Not Found"
            413 -> "Payload Too Large"
            else -> "Internal Server Error"
        }
        val bodyBytes = jsonBody.toByteArray(Charsets.UTF_8)
        val header = buildString {
            append("HTTP/1.1 $statusCode $statusText\r\n")
            append("Content-Type: application/json; charset=utf-8\r\n")
            append("Content-Length: ${bodyBytes.size}\r\n")
            append("Connection: close\r\n")
            append("\r\n")
        }
        output.write(header.toByteArray(Charsets.US_ASCII))
        output.write(bodyBytes)
        output.flush()
    }
}
