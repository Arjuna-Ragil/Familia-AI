package com.example.charlottemobile.ui.screens

import android.annotation.SuppressLint
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import com.example.charlottemobile.ui.components.BottomBar
import com.example.charlottemobile.ui.components.TopBar

import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.charlottemobile.viewmodel.ChatViewModel
import android.webkit.JavascriptInterface
import androidx.compose.runtime.LaunchedEffect

class WebAppInterface(private val chatViewModel: ChatViewModel) {
    @JavascriptInterface
    fun onAudioStarted(text: String) {
        // Must run on main thread since it updates ViewModel StateFlow
        android.os.Handler(android.os.Looper.getMainLooper()).post {
            chatViewModel.onTtsStarted(text)
        }
    }
    
    @JavascriptInterface
    fun onModelLoaded() {
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
            chatViewModel.isChangingModel = false
            chatViewModel.isInitialLoad = false
        }, 2000)
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun MainScreen(
    modifier: Modifier = Modifier,
    chatViewModel: ChatViewModel = viewModel()
) {
    val context = LocalContext.current
    val assetLoader = remember {
        val audioDir = java.io.File(context.filesDir, "tts_audio")
        audioDir.mkdirs()
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
            .addPathHandler("/audio/", WebViewAssetLoader.InternalStoragePathHandler(context, audioDir))
            .build()
    }
    
    val chatResponse by chatViewModel.response.collectAsState()
    val pendingTtsData by chatViewModel.pendingTtsData.collectAsState()
    val chatHistory by chatViewModel.chatHistory.collectAsState()
    var showChatOverlay by remember { mutableStateOf(false) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }

    LaunchedEffect(pendingTtsData) {
        pendingTtsData?.let { data ->
            if (data.text.isNotBlank()) {
                val escapedResponse = data.text
                    .replace("\\", "\\\\")
                    .replace("'", "\\'")
                    .replace("\n", "\\n")
                    .replace("\r", "")
                webViewRef?.evaluateJavascript("if (window.playNativeAudio) { window.playNativeAudio('${data.wavUri}', '$escapedResponse'); }", null)
            }
        }
    }

    LaunchedEffect(chatViewModel.currentModelIndex) {
        val modelName = chatViewModel.models[chatViewModel.currentModelIndex]
        webViewRef?.evaluateJavascript("if (window.loadModel) { window.loadModel('$modelName'); }", null)
    }

    Box(modifier = modifier.fillMaxSize()) {
        // Background: 3D Model
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                WebView(ctx).apply {
                    layoutParams = android.view.ViewGroup.LayoutParams(
                        android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                        android.view.ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    setBackgroundColor(0x00000000)
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.mediaPlaybackRequiresUserGesture = false
                    
                    settings.allowFileAccessFromFileURLs = true
                    settings.allowUniversalAccessFromFileURLs = true
                    
                    // Allow mixed content so the WebView can fetch HTTP audio from the local backend
                    settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                    
                    WebView.setWebContentsDebuggingEnabled(true)
                    
                    addJavascriptInterface(WebAppInterface(chatViewModel), "Android")
                    
                    webChromeClient = object : android.webkit.WebChromeClient() {
                        override fun onConsoleMessage(consoleMessage: android.webkit.ConsoleMessage): Boolean {
                            android.util.Log.d("WebViewConsole", "${consoleMessage.message()} -- From line ${consoleMessage.lineNumber()} of ${consoleMessage.sourceId()}")
                            return true
                        }
                    }
                    
                    webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(
                            view: WebView,
                            request: WebResourceRequest
                        ): WebResourceResponse? {
                            return assetLoader.shouldInterceptRequest(request.url)
                        }
                    }
                    loadUrl("https://appassets.androidplatform.net/assets/index.html")
                    webViewRef = this
                }
            }
        )

        // Foreground: UI Overlays
        Column(
            verticalArrangement = Arrangement.SpaceBetween,
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier
                .padding(5.dp)
                .fillMaxSize()
                .imePadding()
        ) {
            TopBar(
                modifier = Modifier,
                ttsEnabled = chatViewModel.ttsEnabled,
                onTtsToggle = { chatViewModel.ttsEnabled = !chatViewModel.ttsEnabled },
                onChatHistoryClick = { showChatOverlay = true },
                onModelSwapClick = { chatViewModel.cycleModel() }
            )
            
            // This pushes the chat text and bottom bar to the bottom of the screen
            androidx.compose.foundation.layout.Spacer(modifier = Modifier.weight(1f))
            // This pushes the chat text and bottom bar to the bottom of the screen

            Text(
                text = chatResponse,
                color = Color.Black,
                modifier = Modifier.padding(10.dp)
            )

            BottomBar(
                modifier = Modifier,
                onSendClick = { prompt ->
                    chatViewModel.sendMessage(prompt)
                }
            )
        }

        if (showChatOverlay) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(20.dp)
                    .background(Color.White.copy(alpha = 0.9f), shape = RoundedCornerShape(16.dp))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Chat History", style = MaterialTheme.typography.titleLarge, color = Color.Black)
                        IconButton(onClick = { showChatOverlay = false }) {
                            Icon(Icons.Filled.Close, contentDescription = "Close", tint = Color.Black)
                        }
                    }
                    LazyColumn(modifier = Modifier.fillMaxSize().padding(top = 10.dp)) {
                        items(chatHistory) { msg ->
                            Text(
                                text = "${msg.role.uppercase()}: ${msg.content}",
                                color = Color.Black,
                                modifier = Modifier.padding(vertical = 6.dp)
                            )
                        }
                    }
                }
            }
        }
        
        // Full Screen Loading Splash
        androidx.compose.animation.AnimatedVisibility(
            visible = chatViewModel.isChangingModel,
            enter = androidx.compose.animation.fadeIn(),
            exit = androidx.compose.animation.fadeOut(animationSpec = androidx.compose.animation.core.tween(durationMillis = 500))
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.White),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    androidx.compose.material3.CircularProgressIndicator(color = Color.Black)
                    Text(
                        text = if (chatViewModel.isInitialLoad) "Waking up Charlotte..." else "Changing Outfit...", 
                        color = Color.Black, 
                        modifier = Modifier.padding(top = 16.dp),
                        style = MaterialTheme.typography.titleMedium
                    )
                }
            }
        }
    }
}