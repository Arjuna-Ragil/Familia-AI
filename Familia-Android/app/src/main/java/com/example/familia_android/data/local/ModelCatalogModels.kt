package com.example.familia_android.data.local

data class Model3dItem(
    val id: String,          // e.g. "asset:default.vrm" or "file:/path/to/model.vrm"
    val displayName: String, // e.g. "familia" or "Charlotte"
    val isBuiltIn: Boolean
)

data class Image2dItem(
    val id: String,          // e.g. "asset:default.png" or "file:/path/to/avatar.png"
    val displayName: String, // e.g. "default" or "png-tuber"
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
