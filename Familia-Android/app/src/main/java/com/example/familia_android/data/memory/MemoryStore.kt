package com.example.familia_android.data.memory

import android.content.Context
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class MemorySnapshot(
    val pendingCount: Int = 0,
    val topicCount: Int = 0,
    val dailyCount: Int = 0,
    val hasProfile: Boolean = false
)

class LocalMemoryRepository(val workspaceDir: File) {

    val memoryDir: File = File(workspaceDir, "memory")
    val dailyDir: File = File(memoryDir, "daily")
    val topicsDir: File = File(memoryDir, "topics")
    val pendingDir: File = File(memoryDir, ".pending")
    val trashDir: File = File(memoryDir, ".trash")
    val skillsDir: File = File(workspaceDir, "skills")
    val profileFile: File = File(memoryDir, "profile.md")

    init {
        ensureDirectories()
    }

    fun ensureDirectories() {
        listOf(workspaceDir, memoryDir, dailyDir, topicsDir, pendingDir, trashDir, skillsDir).forEach { dir ->
            if (!dir.exists()) dir.mkdirs()
        }
    }

    fun atomicWriteText(target: File, content: String) {
        target.parentFile?.let { parent ->
            if (!parent.exists()) parent.mkdirs()
        }
        val tmp = File(target.parentFile, "${target.name}.tmp")
        tmp.writeText(content, Charsets.UTF_8)
        if (target.exists() && !tmp.renameTo(target)) {
            target.delete()
            if (!tmp.renameTo(target)) {
                target.writeText(content, Charsets.UTF_8)
                tmp.delete()
            }
        } else if (!target.exists() && !tmp.renameTo(target)) {
            target.writeText(content, Charsets.UTF_8)
            tmp.delete()
        }
    }

    fun sanitizeSlug(raw: String): String {
        val cleaned = raw.trim()
            .lowercase(Locale.ROOT)
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')
        return cleaned.ifBlank { "general-note" }.take(64)
    }

    fun listTopicSlugs(): List<String> {
        ensureDirectories()
        return topicsDir.listFiles()
            ?.filter { it.isFile && it.name.endsWith(".md", ignoreCase = true) }
            ?.map { it.nameWithoutExtension }
            ?.sorted()
            ?: emptyList()
    }

    fun listDailyDates(): List<String> {
        ensureDirectories()
        return dailyDir.listFiles()
            ?.filter { it.isFile && it.name.endsWith(".md", ignoreCase = true) }
            ?.map { it.nameWithoutExtension }
            ?.sortedDescending()
            ?: emptyList()
    }

    fun listPendingFiles(activeFileName: String? = null, includeActive: Boolean = false): List<File> {
        ensureDirectories()
        return pendingDir.listFiles()
            ?.filter { file ->
                file.isFile &&
                    file.name.endsWith(".json", ignoreCase = true) &&
                    (includeActive || activeFileName == null || file.name != activeFileName)
            }
            ?.sortedBy { it.name }
            ?: emptyList()
    }

    fun getSnapshot(): MemorySnapshot {
        ensureDirectories()
        return MemorySnapshot(
            pendingCount = listPendingFiles(includeActive = true).size,
            topicCount = listTopicSlugs().size,
            dailyCount = listDailyDates().size,
            hasProfile = profileFile.exists() && profileFile.length() > 0L
        )
    }

    fun buildPromptContext(): String {
        ensureDirectories()
        val profileText = if (profileFile.exists()) {
            profileFile.readText(Charsets.UTF_8).trim().take(MAX_PROFILE_CHARS)
        } else {
            ""
        }
        val topicSlugs = listTopicSlugs()
        val recentDaily = listDailyDates().take(MAX_DAILY_INDEX_COUNT)

        if (profileText.isBlank() && topicSlugs.isEmpty() && recentDaily.isEmpty()) {
            return ""
        }

        return buildString {
            appendLine("--- LOCAL MEMORY INDEX ---")
            if (profileText.isNotBlank()) {
                appendLine("Communication Profile (profile.md):")
                appendLine(profileText)
                appendLine()
            }
            if (topicSlugs.isNotEmpty()) {
                appendLine("Available Topics (topics/<slug>.md): ${topicSlugs.joinToString(", ")}")
            }
            if (recentDaily.isNotEmpty()) {
                appendLine("Recent Daily Notes (daily/YYYY-MM-DD.md): ${recentDaily.joinToString(", ")}")
            }
            append("If any topic or daily date is relevant, call read_memory(query) to read its details.")
        }.trim()
    }

    fun saveMemory(title: String, content: String): String {
        ensureDirectories()
        val cleanTitle = title.trim()
        val cleanContent = content.trim()
        if (cleanTitle.isBlank() || cleanContent.isBlank()) {
            return "Error: title and content must not be empty."
        }

        if (cleanTitle.equals("profile", ignoreCase = true) || cleanTitle.equals("profile.md", ignoreCase = true)) {
            atomicWriteText(profileFile, cleanContent.take(MAX_PROFILE_CHARS))
            return "Saved profile.md (${cleanContent.take(MAX_PROFILE_CHARS).length} chars)."
        }

        val slug = sanitizeSlug(cleanTitle)
        val file = File(topicsDir, "$slug.md")
        val updated = if (file.exists()) {
            val existing = file.readText(Charsets.UTF_8).trim()
            if (existing.contains(cleanContent)) existing else "$existing\n\n$cleanContent"
        } else {
            "# $cleanTitle\n\n$cleanContent"
        }
        atomicWriteText(file, updated)
        return "Saved topic memory: topics/$slug.md"
    }

    fun updateMemory(title: String, content: String): String {
        ensureDirectories()
        val cleanTitle = title.trim()
        val cleanContent = content.trim()
        if (cleanTitle.isBlank() || cleanContent.isBlank()) {
            return "Error: title and content must not be empty."
        }

        if (cleanTitle.equals("profile", ignoreCase = true) || cleanTitle.equals("profile.md", ignoreCase = true)) {
            atomicWriteText(profileFile, cleanContent.take(MAX_PROFILE_CHARS))
            return "Updated profile.md."
        }

        val dailyCandidate = File(dailyDir, "${cleanTitle.removeSuffix(".md")}.md")
        if (dailyCandidate.exists()) {
            atomicWriteText(dailyCandidate, cleanContent)
            return "Updated daily/${dailyCandidate.name}."
        }

        val slug = sanitizeSlug(cleanTitle)
        val topicFile = File(topicsDir, "$slug.md")
        val body = if (cleanContent.startsWith("#")) cleanContent else "# $cleanTitle\n\n$cleanContent"
        atomicWriteText(topicFile, body)
        return "Updated topics/$slug.md."
    }

    fun removeMemory(title: String): String {
        ensureDirectories()
        val cleanTitle = title.trim()
        if (cleanTitle.isBlank()) {
            return "Error: title must not be empty."
        }

        val slug = sanitizeSlug(cleanTitle)
        val candidates = listOf(
            File(topicsDir, "$slug.md"),
            File(topicsDir, "${cleanTitle.removeSuffix(".md")}.md"),
            File(dailyDir, "${cleanTitle.removeSuffix(".md")}.md")
        )
        val target = candidates.firstOrNull { it.exists() && it.isFile }
            ?: return "No memory file found matching '$cleanTitle'."

        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        val trashed = File(trashDir, "${stamp}_${target.name}")
        val moved = target.renameTo(trashed)
        if (!moved) {
            trashed.writeText(target.readText(Charsets.UTF_8), Charsets.UTF_8)
            target.delete()
        }
        return "Moved ${target.name} to .trash/."
    }

    fun readMemory(query: String): String {
        ensureDirectories()
        val trimmedQuery = query.trim()
        val tokens = trimmedQuery
            .lowercase(Locale.ROOT)
            .split(Regex("\\s+"))
            .filter { it.isNotBlank() }

        val allFiles = buildList {
            if (profileFile.exists()) add("profile.md" to profileFile)
            topicsDir.listFiles()
                ?.filter { it.isFile && it.name.endsWith(".md", ignoreCase = true) }
                ?.sortedBy { it.name }
                ?.forEach { add("topics/${it.name}" to it) }
            dailyDir.listFiles()
                ?.filter { it.isFile && it.name.endsWith(".md", ignoreCase = true) }
                ?.sortedByDescending { it.name }
                ?.forEach { add("daily/${it.name}" to it) }
        }

        if (allFiles.isEmpty()) {
            return "Local memory is empty."
        }

        val matchAll = tokens.isEmpty() || trimmedQuery == "*" || trimmedQuery.equals("all", ignoreCase = true)
        val matched = allFiles.mapNotNull { (relPath, file) ->
            val content = runCatching { file.readText(Charsets.UTF_8).trim() }.getOrNull().orEmpty()
            if (content.isBlank()) return@mapNotNull null

            if (matchAll) {
                relPath to content
            } else {
                val haystack = "${relPath.lowercase(Locale.ROOT)}\n${content.lowercase(Locale.ROOT)}"
                val slugForm = sanitizeSlug(trimmedQuery)
                val hits = tokens.count { haystack.contains(it) }
                val exactSlugMatch = relPath.lowercase(Locale.ROOT).contains(slugForm)
                if (hits > 0 || exactSlugMatch) {
                    relPath to content
                } else {
                    null
                }
            }
        }

        if (matched.isEmpty()) {
            val available = (listTopicSlugs() + listDailyDates().take(MAX_DAILY_INDEX_COUNT)).joinToString(", ")
            return if (available.isBlank()) {
                "No memory matched '$trimmedQuery'."
            } else {
                "No memory matched '$trimmedQuery'. Available entries: $available"
            }
        }

        val out = StringBuilder()
        for ((relPath, content) in matched) {
            val block = "=== $relPath ===\n$content\n\n"
            if (out.length + block.length > MAX_READ_MEMORY_CHARS) {
                val remaining = (MAX_READ_MEMORY_CHARS - out.length).coerceAtLeast(0)
                if (remaining > 32) {
                    out.append(block.take(remaining - 24)).append("\n...[truncated]")
                }
                break
            }
            out.append(block)
        }
        return out.toString().trim()
    }

    fun mergeDistillation(
        dailyDate: String,
        dailyNote: String?,
        topicUpdates: Map<String, String>,
        profileContent: String?
    ) {
        ensureDirectories()
        val cleanDaily = dailyNote?.trim().orEmpty()
        if (cleanDaily.isNotBlank()) {
            val dailyFile = File(dailyDir, "$dailyDate.md")
            val updated = if (dailyFile.exists()) {
                val existing = dailyFile.readText(Charsets.UTF_8).trim()
                if (existing.contains(cleanDaily)) existing else "$existing\n\n$cleanDaily"
            } else {
                "# Daily Note ($dailyDate)\n\n$cleanDaily"
            }
            atomicWriteText(dailyFile, updated)
        }

        for ((rawSlug, rawContent) in topicUpdates) {
            val cleanTopic = rawContent.trim()
            if (cleanTopic.isBlank()) continue
            val slug = sanitizeSlug(rawSlug)
            val topicFile = File(topicsDir, "$slug.md")
            val updated = if (topicFile.exists()) {
                val existing = topicFile.readText(Charsets.UTF_8).trim()
                if (existing.contains(cleanTopic)) existing else "$existing\n\n$cleanTopic"
            } else {
                if (cleanTopic.startsWith("#")) cleanTopic else "# $slug\n\n$cleanTopic"
            }
            atomicWriteText(topicFile, updated)
        }

        val cleanProfile = profileContent?.trim().orEmpty()
        if (cleanProfile.isNotBlank()) {
            atomicWriteText(profileFile, cleanProfile.take(MAX_PROFILE_CHARS))
        }
    }

    companion object {
        const val MAX_PROFILE_CHARS = 1500
        const val MAX_READ_MEMORY_CHARS = 12_000
        const val MAX_DAILY_INDEX_COUNT = 5
    }
}

object MemoryStore {
    @Volatile
    private var repository: LocalMemoryRepository? = null

    fun initialize(context: Context): LocalMemoryRepository {
        val existing = repository
        if (existing != null) {
            existing.ensureDirectories()
            return existing
        }
        val workspaceDir = context.getExternalFilesDir("workspace")
            ?: File(context.filesDir, "workspace")
        return LocalMemoryRepository(workspaceDir).also {
            repository = it
        }
    }

    fun repo(): LocalMemoryRepository? = repository

    fun buildPromptContext(): String = repository?.buildPromptContext().orEmpty()
    fun saveMemory(title: String, content: String): String =
        repository?.saveMemory(title, content) ?: "Error: Local memory not initialized."
    fun readMemory(query: String): String =
        repository?.readMemory(query) ?: "Error: Local memory not initialized."
    fun updateMemory(title: String, content: String): String =
        repository?.updateMemory(title, content) ?: "Error: Local memory not initialized."
    fun removeMemory(title: String): String =
        repository?.removeMemory(title) ?: "Error: Local memory not initialized."
}
