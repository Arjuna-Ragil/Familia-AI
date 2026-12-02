package com.example.familia_android

import com.example.familia_android.data.memory.LocalMemoryRepository
import com.example.familia_android.data.memory.MemoryService
import com.example.familia_android.data.memory.PendingExchange
import com.example.familia_android.data.memory.PendingSession
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class LocalMemoryUnitTest {

    private fun withTempRepo(block: (LocalMemoryRepository) -> Unit) {
        val tempDir = Files.createTempDirectory("familia_mem_test").toFile()
        try {
            block(LocalMemoryRepository(tempDir))
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun testZeroTokenFilter() {
        val singleTurn = PendingSession(
            sessionId = "s1",
            createdAt = 1000L,
            turns = listOf(PendingExchange("Hello there, how are you doing today my friend?", "Good!", 1001L))
        )
        assertTrue(MemoryService.shouldSkipShortSession(singleTurn))

        val tooShortText = PendingSession(
            sessionId = "s2",
            createdAt = 1000L,
            turns = listOf(
                PendingExchange("hi", "hey", 1001L),
                PendingExchange("ok", "cool", 1002L)
            )
        )
        assertTrue(MemoryService.shouldSkipShortSession(tooShortText))

        val meaningful = PendingSession(
            sessionId = "s3",
            createdAt = 1000L,
            turns = listOf(
                PendingExchange("Aku lagi ngerjain proyek Android Familia sekarang", "Mantap!", 1001L),
                PendingExchange("Nanti simpan catatan arsitektur lokalnya ya", "Siap!", 1002L)
            )
        )
        assertFalse(MemoryService.shouldSkipShortSession(meaningful))
    }

    @Test
    fun testParseDistillationJsonAndMergeCaps() = withTempRepo { repo ->
        val raw = """
            <think>analyzing transcript</think>
            ```json
            {
              "daily_note": "Worked on Familia Android local memory.",
              "topic_updates": {
                "Familia Android": "Uses external app-specific workspace."
              },
              "profile_content": "${"A".repeat(1800)}"
            }
            ```
        """.trimIndent()

        val parsed = MemoryService.parseDistillationOutput(raw)
        assertNotNull(parsed)
        repo.mergeDistillation(
            dailyDate = "2026-12-02",
            dailyNote = parsed!!.dailyNote,
            topicUpdates = parsed.topicUpdates,
            profileContent = parsed.profileContent
        )

        assertTrue(File(repo.dailyDir, "2026-12-02.md").exists())
        assertTrue(File(repo.topicsDir, "familia-android.md").exists())
        assertEquals(LocalMemoryRepository.MAX_PROFILE_CHARS, repo.profileFile.readText().length)
    }

    @Test
    fun testIndexFirstPromptContextAndSoftDeleteToTrash() = withTempRepo { repo ->
        repo.saveMemory("profile", "Prefers concise Indo-English replies.")
        repo.saveMemory("Familia Project", "Secret detail that should not appear in index body.")
        for (day in 1..7) {
            repo.mergeDistillation(
                dailyDate = "2026-12-0$day",
                dailyNote = "Daily log $day",
                topicUpdates = emptyMap(),
                profileContent = null
            )
        }

        val ctx = repo.buildPromptContext()
        assertTrue(ctx.contains("Prefers concise Indo-English replies."))
        assertTrue(ctx.contains("familia-project"))
        assertFalse(ctx.contains("Secret detail that should not appear in index body."))
        assertTrue(ctx.contains("2026-12-07"))
        assertFalse(ctx.contains("2026-12-01"))

        val readResult = repo.readMemory("familia")
        assertTrue(readResult.contains("Secret detail"))

        val removedMsg = repo.removeMemory("familia-project")
        assertTrue(removedMsg.contains(".trash/"))
        assertFalse(File(repo.topicsDir, "familia-project.md").exists())
        assertEquals(1, repo.trashDir.listFiles()?.size ?: 0)
    }

    @Test
    fun testListPendingExcludesActiveUnlessRequested() = withTempRepo { repo ->
        File(repo.pendingDir, "session_01_aa.json").writeText("{}")
        File(repo.pendingDir, "session_02_bb.json").writeText("{}")

        val bgList = repo.listPendingFiles(activeFileName = "session_02_bb.json", includeActive = false)
        assertEquals(listOf("session_01_aa.json"), bgList.map { it.name })

        val manualList = repo.listPendingFiles(activeFileName = "session_02_bb.json", includeActive = true)
        assertEquals(2, manualList.size)
    }
}
