package com.example.familia_android.data.local

import android.content.Context
import android.util.Log
import com.example.familia_android.data.model.PeerConfig
import kotlinx.serialization.json.Json
import java.io.File
import java.security.MessageDigest

object PeerStore {
    private const val TAG = "PeerStore"
    private const val PEERS_FILE_NAME = "p2p_peers.json"

    private val lock = Any()
    private val json = Json {
        ignoreUnknownKeys = true
        prettyPrint = true
        encodeDefaults = true
    }

    private var peersFile: File? = null
    private var cachedPeers: MutableList<PeerConfig> = mutableListOf()

    fun initialize(context: Context) {
        synchronized(lock) {
            if (peersFile == null) {
                peersFile = File(context.filesDir, PEERS_FILE_NAME)
                cachedPeers = readFromDiskLocked().toMutableList()
            }
        }
    }

    fun getPeers(): List<PeerConfig> {
        synchronized(lock) {
            return cachedPeers.toList()
        }
    }

    fun upsertPeer(peer: PeerConfig) {
        synchronized(lock) {
            val idx = cachedPeers.indexOfFirst {
                it.id == peer.id ||
                    (it.agentName.equals(peer.agentName, ignoreCase = true) && it.tailscaleIp == peer.tailscaleIp)
            }
            if (idx >= 0) {
                cachedPeers[idx] = peer
            } else {
                cachedPeers.add(peer)
            }
            writeToDiskLocked()
        }
    }

    fun removePeer(peerId: String): Boolean {
        synchronized(lock) {
            val removed = cachedPeers.removeAll { it.id == peerId }
            if (removed) {
                writeToDiskLocked()
            }
            return removed
        }
    }

    fun findPeerByInboundToken(token: String): PeerConfig? {
        if (token.isBlank()) return null
        val candidateBytes = token.toByteArray(Charsets.UTF_8)
        synchronized(lock) {
            for (peer in cachedPeers) {
                val peerBytes = peer.inboundToken.toByteArray(Charsets.UTF_8)
                if (peerBytes.isNotEmpty() && MessageDigest.isEqual(candidateBytes, peerBytes)) {
                    return peer
                }
            }
        }
        return null
    }

    fun findPeerByAgentName(agentName: String): PeerConfig? {
        val target = agentName.trim()
        if (target.isEmpty()) return null
        synchronized(lock) {
            return cachedPeers.firstOrNull { it.agentName.equals(target, ignoreCase = true) }
        }
    }

    private fun readFromDiskLocked(): List<PeerConfig> {
        val file = peersFile ?: return emptyList()
        if (!file.exists()) return emptyList()
        return try {
            val raw = file.readText()
            if (raw.isBlank()) emptyList() else json.decodeFromString<List<PeerConfig>>(raw)
        } catch (e: Exception) {
            Log.e(TAG, "Failed reading $PEERS_FILE_NAME: ${e.message}", e)
            emptyList()
        }
    }

    private fun writeToDiskLocked() {
        val file = peersFile ?: return
        try {
            val tmpFile = File(file.parentFile, "$PEERS_FILE_NAME.tmp")
            tmpFile.writeText(json.encodeToString(cachedPeers))
            if (file.exists()) {
                file.delete()
            }
            tmpFile.renameTo(file)
        } catch (e: Exception) {
            Log.e(TAG, "Failed writing $PEERS_FILE_NAME: ${e.message}", e)
        }
    }
}
