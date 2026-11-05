package com.example.charlottemobile

import com.example.charlottemobile.data.model.NetworkMessage
import com.example.charlottemobile.data.network.FamiliaNetworkService
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ExampleUnitTest {

    @Test
    fun testChunkNetworkMessages() {
        val dummyMessages = listOf(
            NetworkMessage(id = 1, sender = "charlotte", receiver = "clara", content = "Pesan 1"),
            NetworkMessage(id = 2, sender = "charlotte", receiver = "clara", content = "Pesan 2"),
            NetworkMessage(id = 3, sender = "charlotte", receiver = "clara", content = "Pesan 3"),
            NetworkMessage(id = 4, sender = "charlotte", receiver = "clara", content = "Pesan 4")
        )

        val chunks = FamiliaNetworkService.chunkNetworkMessages(dummyMessages, 3)
        assertEquals(2, chunks.size)
        assertEquals(3, chunks[0].size)
        assertEquals(1, chunks[1].size)

        val (prompt1, label1) = FamiliaNetworkService.formatChunkPrompt(chunks[0], 1, chunks.size)
        assertTrue(prompt1.contains("Batch 1 of 2"))
        assertTrue(label1.contains("📬 Inbox (Batch 1/2)"))
    }

    @Test
    fun testBuildWsUrl() {
        val wsUrl = FamiliaNetworkService.buildWsUrl("http://100.111.195.90:8089", "clara")
        assertEquals("ws://100.111.195.90:8089/api/net/ws?agent=clara", wsUrl)
    }
}
