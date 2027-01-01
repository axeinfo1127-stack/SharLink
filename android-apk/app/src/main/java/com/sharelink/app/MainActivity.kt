package com.sharelink.app

import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.app.PictureInPictureParams
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.AudioManager
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.view.WindowManager
import android.util.Base64
import android.util.Rational
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.BufferedReader
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors
import java.util.regex.Pattern
import kotlin.math.max

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var lastBackPressTimeMs: Long = 0L
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingLocalMediaCallbackId: String? = null
    private var pendingLocalMediaKind: String = "video"
    private var pendingLocalMediaMultiCallbackId: String? = null
    private var pendingLocalMediaMultiKind: String = "video"
    private var pendingDeviceAuthCallbackId: String? = null
    private var pendingBackupDirCallbackId: String? = null
    private var pendingDownloadDirCallbackId: String? = null
    private var pendingBackupSaveCallbackId: String? = null
    private var pendingBackupSaveJson: String? = null
    private var pendingBackupSaveName: String = "sharelink-backup.json"
    private var pageReady = false
    private var pendingPayloadJson: String? = null
    private var pendingShortcut: String? = null
    @Volatile
    private var isVideoPipEligible = false
    @Volatile
    private var isVideoRotationActive = false
    private lateinit var rootContainerRef: FrameLayout
    @Volatile
    private var localMediaServerSocket: ServerSocket? = null
    @Volatile
    private var localMediaServerPort: Int = -1
    private val localMediaServerToken: String =
        UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "")
    private val localMediaExecutor = Executors.newFixedThreadPool(8)

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        fileChooserCallback?.onReceiveValue(uris)
        fileChooserCallback = null
    }

    private val backupDirPickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cbId = pendingBackupDirCallbackId
        pendingBackupDirCallbackId = null
        if (cbId == null) return@registerForActivityResult
        val treeUri = if (result.resultCode == RESULT_OK) result.data?.data else null
        if (treeUri == null) {
            resolveBackupCallback(cbId, JSONObject().apply { put("cancelled", true) }.toString())
            return@registerForActivityResult
        }
        try {
            val takeFlags = (result.data?.flags ?: 0) and
                (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            val finalFlags = if (takeFlags != 0) takeFlags else
                (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            contentResolver.takePersistableUriPermission(treeUri, finalFlags)
        } catch (_: Exception) {
            // Best-effort persistable grant
        }
        val label = formatTreeUriLabel(treeUri)
        getSharedPreferences("sharelink_backup_prefs", Context.MODE_PRIVATE)
            .edit()
            .putString("backup_tree_uri", treeUri.toString())
            .putString("backup_tree_label", label)
            .apply()
        resolveBackupCallback(
            cbId,
            JSONObject().apply {
                put("cancelled", false)
                put("uri", treeUri.toString())
                put("name", label)
            }.toString()
        )
    }

    private val downloadDirPickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cbId = pendingDownloadDirCallbackId
        pendingDownloadDirCallbackId = null
        if (cbId == null) return@registerForActivityResult
        val treeUri = if (result.resultCode == RESULT_OK) result.data?.data else null
        if (treeUri == null) {
            resolveDownloadCallback(cbId, JSONObject().apply { put("cancelled", true) }.toString())
            return@registerForActivityResult
        }
        try {
            val takeFlags = (result.data?.flags ?: 0) and
                (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            val finalFlags = if (takeFlags != 0) takeFlags else
                (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            contentResolver.takePersistableUriPermission(treeUri, finalFlags)
        } catch (_: Exception) {
            // Best-effort persistable grant
        }
        val label = formatTreeUriLabel(treeUri)
        getSharedPreferences("sharelink_download_prefs", Context.MODE_PRIVATE)
            .edit()
            .putString("download_tree_uri", treeUri.toString())
            .putString("download_tree_label", label)
            .apply()
        resolveDownloadCallback(
            cbId,
            JSONObject().apply {
                put("cancelled", false)
                put("uri", treeUri.toString())
                put("name", label)
            }.toString()
        )
    }

    private val backupSaveAsLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cbId = pendingBackupSaveCallbackId
        val jsonText = pendingBackupSaveJson
        val fallbackName = pendingBackupSaveName
        pendingBackupSaveCallbackId = null
        pendingBackupSaveJson = null
        if (cbId == null || jsonText == null) return@registerForActivityResult
        val docUri = if (result.resultCode == RESULT_OK) result.data?.data else null
        if (docUri == null) {
            resolveBackupCallback(cbId, JSONObject().apply { put("cancelled", true) }.toString())
            return@registerForActivityResult
        }
        Thread {
            try {
                contentResolver.openOutputStream(docUri, "wt")?.use { out ->
                    out.write(jsonText.toByteArray(Charsets.UTF_8))
                    out.flush()
                } ?: throw IllegalStateException("output_stream_null")
                try {
                    val takeFlags = (result.data?.flags ?: 0) and
                        (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                    if (takeFlags != 0) {
                        contentResolver.takePersistableUriPermission(docUri, takeFlags)
                    }
                } catch (_: Exception) {
                    // Provider may not support persistable grants for single documents
                }
                val savedTreeStr = getSharedPreferences("sharelink_backup_prefs", Context.MODE_PRIVATE)
                    .getString("backup_tree_uri", null)
                val savedTreeUri = if (!savedTreeStr.isNullOrBlank()) {
                    try { Uri.parse(savedTreeStr) } catch (_: Exception) { null }
                } else null
                deleteOldBackupFilesAfterSave(docUri, savedTreeUri)
                val actualName = queryDisplayName(docUri).ifBlank { fallbackName }
                val locationLabel = formatDocumentUriLocation(docUri).ifBlank { actualName }
                resolveBackupCallback(
                    cbId,
                    JSONObject().apply {
                        put("ok", true)
                        put("cancelled", false)
                        put("fileName", actualName)
                        put("location", locationLabel)
                    }.toString()
                )
            } catch (e: Exception) {
                resolveBackupCallback(
                    cbId,
                    JSONObject().apply {
                        put("ok", false)
                        put("cancelled", false)
                        put("error", e.message ?: "write_failed")
                    }.toString()
                )
            }
        }.start()
    }

    private val localMediaPickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cbId = pendingLocalMediaCallbackId
        val kind = pendingLocalMediaKind
        pendingLocalMediaCallbackId = null
        if (cbId == null) return@registerForActivityResult

        val uri = if (result.resultCode == RESULT_OK) result.data?.data else null
        if (uri == null) {
            resolveLocalMediaCallback(
                cbId,
                JSONObject().apply { put("cancelled", true) }.toString()
            )
            return@registerForActivityResult
        }

        var persisted = false
        try {
            val takeFlags = (result.data?.flags ?: 0) and Intent.FLAG_GRANT_READ_URI_PERMISSION
            contentResolver.takePersistableUriPermission(
                uri,
                if (takeFlags != 0) takeFlags else Intent.FLAG_GRANT_READ_URI_PERMISSION
            )
            persisted = true
        } catch (_: Exception) {
            // Some document providers (e.g. Xiaomi Gallery/File Manager) do not support persistable grants
        }

        Thread {
            val obj = JSONObject()
            try {
                var displayName = ""
                var sizeBytes = 0L
                try {
                    contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                        if (cursor.moveToFirst()) {
                            val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            if (nameIdx >= 0 && !cursor.isNull(nameIdx)) {
                                displayName = cursor.getString(nameIdx) ?: ""
                            }
                            val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                            if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                                sizeBytes = cursor.getLong(sizeIdx)
                            }
                        }
                    }
                } catch (_: Exception) {
                }
                val rawMime = try { contentResolver.getType(uri) } catch (_: Exception) { null }
                val mimeType = inferMediaMimeType(
                    uri.toString(),
                    displayName,
                    rawMime,
                    fallback = if (kind == "audio") "audio/mpeg" else "video/mp4"
                )
                val resolvedType = if (mimeType.startsWith("audio/", ignoreCase = true) || kind == "audio") {
                    "audio"
                } else {
                    "video"
                }
                val thumbDataUrl = if (resolvedType == "video") {
                    extractVideoFrameDataUrl(uri)
                } else {
                    extractAudioCoverDataUrl(uri)
                }

                // Always copy ephemeral picker URIs or non-persistable grants into internal app storage
                // so the saved video/audio keeps working reliably across restarts on Poco/HyperOS.
                var savedUriStr = uri.toString()
                if (!persisted || isEphemeralPickerUri(uri)) {
                    val copied = copyUriToInternalLocalMedia(uri, displayName, mimeType)
                    if (copied != null) {
                        savedUriStr = "android-local://${copied.name}"
                        if (sizeBytes <= 0L) sizeBytes = copied.length()
                    }
                }

                obj.put("cancelled", false)
                obj.put("uri", savedUriStr)
                obj.put("fileName", displayName.ifBlank { if (resolvedType == "audio") "audio" else "video" })
                obj.put("mimeType", mimeType)
                obj.put("size", sizeBytes.coerceAtLeast(0L))
                obj.put("mediaType", resolvedType)
                obj.put("thumbnailDataUrl", thumbDataUrl)
            } catch (_: Exception) {
                obj.put("cancelled", true)
            }
            resolveLocalMediaCallback(cbId, obj.toString())
        }.start()
    }

    private val localMediaMultiPickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cbId = pendingLocalMediaMultiCallbackId
        val kind = pendingLocalMediaMultiKind
        pendingLocalMediaMultiCallbackId = null
        if (cbId == null) return@registerForActivityResult

        val data = result.data
        val uris = ArrayList<Uri>()
        if (result.resultCode == RESULT_OK && data != null) {
            val clip = data.clipData
            if (clip != null && clip.itemCount > 0) {
                for (i in 0 until clip.itemCount) {
                    val u = clip.getItemAt(i)?.uri
                    if (u != null) uris.add(u)
                }
            } else if (data.data != null) {
                uris.add(data.data!!)
            }
        }

        if (uris.isEmpty()) {
            resolveLocalMediaMultiCallback(
                cbId,
                JSONObject().apply { put("cancelled", true) }.toString()
            )
            return@registerForActivityResult
        }

        val takeFlags = (data?.flags ?: 0) and Intent.FLAG_GRANT_READ_URI_PERMISSION
        val effectiveFlags = if (takeFlags != 0) takeFlags else Intent.FLAG_GRANT_READ_URI_PERMISSION
        val persistedSet = HashSet<Uri>()
        for (uri in uris) {
            try {
                contentResolver.takePersistableUriPermission(uri, effectiveFlags)
                persistedSet.add(uri)
            } catch (_: Exception) {
                // Ignore providers without persistable grants; we'll copy below
            }
        }

        Thread {
            val outItems = org.json.JSONArray()
            val extractThumbs = uris.size <= 15
            for (uri in uris) {
                try {
                    var displayName = ""
                    var sizeBytes = 0L
                    try {
                        contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                            if (cursor.moveToFirst()) {
                                val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                                if (nameIdx >= 0 && !cursor.isNull(nameIdx)) {
                                    displayName = cursor.getString(nameIdx) ?: ""
                                }
                                val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                                if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                                    sizeBytes = cursor.getLong(sizeIdx)
                                }
                            }
                        }
                    } catch (_: Exception) {
                    }
                    val rawMime = try { contentResolver.getType(uri) } catch (_: Exception) { null }
                    val mimeType = inferMediaMimeType(
                        uri.toString(),
                        displayName,
                        rawMime,
                        fallback = if (kind == "audio") "audio/mpeg" else "video/mp4"
                    )
                    val resolvedType = if (mimeType.startsWith("audio/", ignoreCase = true) || kind == "audio") {
                        "audio"
                    } else {
                        "video"
                    }
                    val thumbDataUrl = if (extractThumbs) {
                        if (resolvedType == "video") extractVideoFrameDataUrl(uri)
                        else extractAudioCoverDataUrl(uri)
                    } else {
                        ""
                    }
                    var savedUriStr = uri.toString()
                    if (!persistedSet.contains(uri) || isEphemeralPickerUri(uri)) {
                        val copied = copyUriToInternalLocalMedia(uri, displayName, mimeType)
                        if (copied != null) {
                            savedUriStr = "android-local://${copied.name}"
                            if (sizeBytes <= 0L) sizeBytes = copied.length()
                        }
                    }
                    outItems.put(
                        JSONObject().apply {
                            put("cancelled", false)
                            put("uri", savedUriStr)
                            put("fileName", displayName.ifBlank { if (resolvedType == "audio") "audio" else "video" })
                            put("mimeType", mimeType)
                            put("size", sizeBytes.coerceAtLeast(0L))
                            put("mediaType", resolvedType)
                            put("thumbnailDataUrl", thumbDataUrl)
                        }
                    )
                } catch (_: Exception) {
                    // Skip unreadable URI
                }
            }
            val resultJson = JSONObject().apply {
                put("cancelled", outItems.length() == 0)
                put("items", outItems)
            }
            resolveLocalMediaMultiCallback(cbId, resultJson.toString())
        }.start()
    }

    private val deviceAuthLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cbId = pendingDeviceAuthCallbackId
        pendingDeviceAuthCallbackId = null
        if (cbId != null) {
            resolveDeviceAuthCallback(cbId, result.resultCode == RESULT_OK)
        }
    }

    private fun resolveLocalMediaMultiCallback(callbackId: String, json: String) {
        val quotedId = JSONObject.quote(callbackId)
        val quotedJson = JSONObject.quote(json)
        webView.post {
            val script = "if (window.__resolveShareLinkLocalMediaMulti) { window.__resolveShareLinkLocalMediaMulti($quotedId, $quotedJson); }"
            webView.evaluateJavascript(script, null)
        }
    }

    private fun resolveDeviceAuthCallback(callbackId: String, ok: Boolean) {
        val quotedId = JSONObject.quote(callbackId)
        webView.post {
            val script = "if (window.__resolveShareLinkAuth) { window.__resolveShareLinkAuth($quotedId, ${if (ok) "true" else "false"}); }"
            webView.evaluateJavascript(script, null)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val rootContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.WHITE)
        }
        webView = WebView(this).apply {
            setBackgroundColor(Color.WHITE)
        }
        rootContainer.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootContainer)
        rootContainerRef = rootContainer

        WindowCompat.getInsetsController(window, rootContainer).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
            windowInsets
        }
        ViewCompat.requestApplyInsets(rootContainer)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val callbackRef = this
                webView.evaluateJavascript(
                    "(function(){ try { return typeof window.ShareLinkHandleBack === 'function' ? Boolean(window.ShareLinkHandleBack()) : false; } catch(e) { return false; } })()"
                ) { result ->
                    val handled = result == "true"
                    if (!handled) {
                        runOnUiThread {
                            if (webView.canGoBack()) {
                                webView.goBack()
                            } else {
                                val now = System.currentTimeMillis()
                                if (now - lastBackPressTimeMs > 2000L) {
                                    lastBackPressTimeMs = now
                                    webView.evaluateJavascript(
                                        "(function(){ try { if (typeof window.ShareLinkShowExitToast === 'function') { window.ShareLinkShowExitToast(); return true; } } catch(e) {} return false; })()"
                                    ) { toastResult ->
                                        if (toastResult != "true") {
                                            runOnUiThread {
                                                android.widget.Toast.makeText(
                                                    this@MainActivity,
                                                    "اضغط مرة أخرى للخروج",
                                                    android.widget.Toast.LENGTH_SHORT
                                                ).show()
                                            }
                                        }
                                    }
                                } else {
                                    callbackRef.isEnabled = false
                                    onBackPressedDispatcher.onBackPressed()
                                    callbackRef.isEnabled = true
                                }
                            }
                        }
                    }
                }
            }
        })

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        startLocalMediaServer()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            mediaPlaybackRequiresUserGesture = false
        }

        MediaPlaybackService.onMediaAction = { action ->
            if (!isFinishing && !isDestroyed) {
                webView.post {
                    val quoted = JSONObject.quote(action)
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('sharelink-media-action', { detail: { action: $quoted } }));",
                        null
                    )
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback
                val intent = fileChooserParams?.createIntent() ?: return false
                return try {
                    filePickerLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val reqUrl = request.url
                if (reqUrl.host == "appassets.androidplatform.net" && reqUrl.path == LOCAL_MEDIA_PATH) {
                    return serveLocalMediaRequest(request)
                }
                return assetLoader.shouldInterceptRequest(reqUrl)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val url = request.url.toString()
                if (url.startsWith("https://appassets.androidplatform.net/")) {
                    return false
                }
                val lower = url.lowercase(Locale.US)
                if (lower.startsWith("local-media://") || lower.startsWith("content://") || lower.startsWith("android-local://")) {
                    return true
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    true
                } catch (_: Exception) {
                    true
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                pageReady = true
                pendingPayloadJson?.let { json ->
                    dispatchSharePayload(json)
                    pendingPayloadJson = null
                }
                pendingShortcut?.let { code ->
                    dispatchShortcut(code)
                    pendingShortcut = null
                }
            }
        }

        webView.addJavascriptInterface(NativePreviewBridge(), "ShareLinkNative")

        extractShortcutIntent(intent)
        extractShareIntent(intent)
        clearHandledShareIntent(intent)
        webView.loadUrl("https://appassets.androidplatform.net/index.html")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        extractShortcutIntent(intent)
        extractShareIntent(intent)
        clearHandledShareIntent(intent)
    }

    private fun isNativePipSupported(): Boolean {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
    }

    private fun triggerEnterPip(): Boolean {
        if (!isNativePipSupported()) return false
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val params = PictureInPictureParams.Builder()
                    .setAspectRatio(Rational(16, 9))
                    .build()
                enterPictureInPictureMode(params)
            } else {
                false
            }
        } catch (_: Exception) {
            false
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (isVideoPipEligible && isNativePipSupported()) {
            triggerEnterPip()
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        if (pageReady) {
            val active = if (isInPictureInPictureMode) "true" else "false"
            webView.post {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('sharelink-pip-change', { detail: { active: $active } }));",
                    null
                )
            }
        }
    }

    private fun applyImmersiveSystemBars(immersive: Boolean) {
        if (!::rootContainerRef.isInitialized) return
        val controller = WindowCompat.getInsetsController(window, rootContainerRef)
        if (immersive) {
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
            controller.isAppearanceLightStatusBars = false
            controller.isAppearanceLightNavigationBars = false
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
            controller.isAppearanceLightStatusBars = true
            controller.isAppearanceLightNavigationBars = true
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        val isLandscape = newConfig.orientation == Configuration.ORIENTATION_LANDSCAPE
        if (isVideoRotationActive) {
            applyImmersiveSystemBars(isLandscape)
        } else {
            applyImmersiveSystemBars(false)
        }
        if (pageReady) {
            val landStr = if (isLandscape) "true" else "false"
            webView.post {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('sharelink-orientation-change', { detail: { landscape: $landStr } }));",
                    null
                )
            }
        }
    }

    override fun onDestroy() {
        isVideoPipEligible = false
        isVideoRotationActive = false
        MediaPlaybackService.onMediaAction = null
        stopLocalMediaServer()
        try {
            stopService(Intent(this, MediaPlaybackService::class.java))
        } catch (_: Exception) {
            // Ignore if not running
        }
        super.onDestroy()
    }

    private fun extractFirstHttpUrl(raw: String?): String {
        if (raw.isNullOrBlank()) return ""
        val matcher = Pattern.compile("https?://[^\\s<>\"'`]+", Pattern.CASE_INSENSITIVE).matcher(raw)
        return if (matcher.find()) {
            matcher.group().trimEnd(')', ',', '.', ';', '"', '\'')
        } else {
            ""
        }
    }

    private fun extractHttpUrlFromHtml(html: String?): String {
        if (html.isNullOrBlank()) return ""
        // Prefer <img src="https://..."> for image shares, then <a href="https://...">
        val imgMatcher = Pattern.compile("<img[^>]+src=[\"'](https?://[^\"']+)[\"']", Pattern.CASE_INSENSITIVE).matcher(html)
        if (imgMatcher.find()) {
            val candidate = imgMatcher.group(1)?.replace("&amp;", "&") ?: ""
            if (candidate.isNotBlank()) return candidate
        }
        val hrefMatcher = Pattern.compile("<a[^>]+href=[\"'](https?://[^\"']+)[\"']", Pattern.CASE_INSENSITIVE).matcher(html)
        if (hrefMatcher.find()) {
            val candidate = hrefMatcher.group(1)?.replace("&amp;", "&") ?: ""
            if (candidate.isNotBlank()) return candidate
        }
        return extractFirstHttpUrl(html.replace("&amp;", "&"))
    }

    private fun isPhoneLocalPath(raw: String?): Boolean {
        if (raw.isNullOrBlank()) return false
        val low = raw.trim().lowercase(Locale.ROOT)
        return low.startsWith("content://") ||
            low.startsWith("file://") ||
            low.startsWith("/storage/") ||
            low.startsWith("/sdcard/") ||
            low.startsWith("/mnt/") ||
            low.startsWith("/data/user/") ||
            low.startsWith("/data/data/")
    }

    private fun extractShareIntent(intent: Intent?) {
        if (intent == null) return
        val action = intent.action
        if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return

        var subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)
            ?: intent.getStringExtra(Intent.EXTRA_TITLE)
            ?: ""
        var text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: ""
        val htmlExtra = intent.getStringExtra(Intent.EXTRA_HTML_TEXT) ?: ""

        var webUrl = ""
        webUrl = extractFirstHttpUrl(text)
            .ifBlank { extractFirstHttpUrl(subject) }
            .ifBlank { extractHttpUrlFromHtml(htmlExtra) }

        if (webUrl.isBlank()) {
            val dataUri = intent.data
            if (dataUri != null && (dataUri.scheme.equals("http", true) || dataUri.scheme.equals("https", true))) {
                webUrl = dataUri.toString()
            }
        }

        val clip = intent.clipData
        val collectedStreamUris = ArrayList<Uri>()
        if (action == Intent.ACTION_SEND) {
            val single = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            if (single != null) collectedStreamUris.add(single)
        } else {
            val list = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
            }
            list?.forEach { if (it != null && !collectedStreamUris.contains(it)) collectedStreamUris.add(it) }
        }

        if (clip != null) {
            for (idx in 0 until clip.itemCount) {
                val item = clip.getItemAt(idx)
                val itemText = item.text?.toString() ?: ""
                val itemHtml = item.htmlText ?: ""
                val itemUri = item.uri
                if (webUrl.isBlank()) {
                    if (itemUri != null && (itemUri.scheme.equals("http", true) || itemUri.scheme.equals("https", true))) {
                        webUrl = itemUri.toString()
                    } else {
                        webUrl = extractFirstHttpUrl(itemText)
                            .ifBlank { extractHttpUrlFromHtml(itemHtml) }
                    }
                }
                if (text.isBlank() && itemText.isNotBlank() && !isPhoneLocalPath(itemText)) {
                    text = itemText
                }
                if (itemUri != null && !itemUri.scheme.equals("http", true) && !itemUri.scheme.equals("https", true)) {
                    if (!collectedStreamUris.contains(itemUri)) {
                        collectedStreamUris.add(itemUri)
                    }
                }
            }
        }

        val imageUri: Uri? = collectedStreamUris.firstOrNull()

        // Multi-file share (SEND_MULTIPLE with 2+ images, videos, or audio files)
        if (collectedStreamUris.size >= 2) {
            val urisCopy = ArrayList(collectedStreamUris)
            val intentMimeMulti = (intent.type ?: "").lowercase(Locale.US)
            val takeFlagsMulti = intent.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION
            val persistedSet = HashSet<Uri>()
            for (u in urisCopy) {
                try {
                    if (takeFlagsMulti != 0) {
                        contentResolver.takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        persistedSet.add(u)
                    }
                } catch (_: Exception) {
                }
            }
            val capturedMultiText = if (isPhoneLocalPath(text)) "" else text
            Thread {
                val itemsArr = org.json.JSONArray()
                val extractThumbs = urisCopy.size <= 15
                for (u in urisCopy) {
                    try {
                        val disp = queryDisplayName(u)
                        val rawMime = try { (contentResolver.getType(u) ?: "").lowercase(Locale.US) } catch (_: Exception) { "" }
                        val lowDisp = disp.lowercase(Locale.US)
                        val isVidExt = Regex("\\.(mp4|m4v|webm|ogv|mov|mkv|avi|flv|wmv|3gp|3g2|ts)$").containsMatchIn(lowDisp)
                        val isAudExt = Regex("\\.(mp3|m4a|aac|wav|flac|opus|ogg|oga|amr|wma|weba)$").containsMatchIn(lowDisp)
                        val isMediaItem =
                            rawMime.startsWith("video/") ||
                            rawMime.startsWith("audio/") ||
                            intentMimeMulti.startsWith("video/") ||
                            intentMimeMulti.startsWith("audio/") ||
                            isVidExt ||
                            isAudExt
                        if (isMediaItem) {
                            var sizeBytes = 0L
                            try {
                                contentResolver.query(u, null, null, null, null)?.use { cursor ->
                                    if (cursor.moveToFirst()) {
                                        val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                                        if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) sizeBytes = cursor.getLong(sizeIdx)
                                    }
                                }
                            } catch (_: Exception) {
                            }
                            val fallbackKind = if (rawMime.startsWith("audio/") || intentMimeMulti.startsWith("audio/") || isAudExt) "audio" else "video"
                            val mimeType = inferMediaMimeType(
                                u.toString(),
                                disp,
                                rawMime.ifBlank { intentMimeMulti.ifBlank { null } },
                                fallback = if (fallbackKind == "audio") "audio/mpeg" else "video/mp4"
                            )
                            val resolvedType = if (mimeType.startsWith("audio/", ignoreCase = true) || fallbackKind == "audio") "audio" else "video"
                            val thumbDataUrl = if (extractThumbs) {
                                if (resolvedType == "video") extractVideoFrameDataUrl(u)
                                else extractAudioCoverDataUrl(u)
                            } else ""
                            var savedUriStr = u.toString()
                            if (!persistedSet.contains(u) || isEphemeralPickerUri(u)) {
                                val copied = copyUriToInternalLocalMedia(u, disp, mimeType)
                                if (copied != null) {
                                    savedUriStr = "android-local://${copied.name}"
                                    if (sizeBytes <= 0L) sizeBytes = copied.length()
                                }
                            }
                            val cleanFileName = disp.ifBlank { if (resolvedType == "audio") "audio" else "video" }
                            val cleanTitle = cleanFileName
                                .replace(Regex("\\.(mp4|m4v|webm|ogv|mov|mkv|avi|flv|wmv|3gp|3g2|ts|mp3|m4a|aac|wav|flac|opus|ogg|oga|amr|wma|weba)$", RegexOption.IGNORE_CASE), "")
                                .replace(Regex("[-_]+"), " ")
                                .trim()
                                .ifBlank { cleanFileName }
                            itemsArr.put(JSONObject().apply {
                                put("title", cleanTitle)
                                put("text", capturedMultiText)
                                put("url", savedUriStr)
                                put("imageDataUrl", thumbDataUrl)
                                put("localImageUri", "")
                                put("mediaType", resolvedType)
                                put("mediaMime", mimeType)
                                put("mediaSize", sizeBytes.coerceAtLeast(0L))
                                put("mediaFileName", cleanFileName)
                            })
                        } else {
                            val imgData = readUriAsDataUrl(u)
                            if (imgData.isNotBlank()) {
                                val cleanTitle = disp
                                    .replace(Regex("\\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$", RegexOption.IGNORE_CASE), "")
                                    .replace(Regex("[-_]+"), " ")
                                    .trim()
                                itemsArr.put(JSONObject().apply {
                                    put("title", if (isPhoneLocalPath(cleanTitle)) "" else cleanTitle)
                                    put("text", capturedMultiText)
                                    put("url", "")
                                    put("imageDataUrl", imgData)
                                    put("localImageUri", u.toString())
                                })
                            }
                        }
                    } catch (_: Exception) {
                    }
                }
                if (itemsArr.length() > 0) {
                    val json = JSONObject().apply {
                        put("title", "")
                        put("text", capturedMultiText)
                        put("url", "")
                        put("imageDataUrl", "")
                        put("multiItems", itemsArr)
                    }.toString()
                    runOnUiThread {
                        if (pageReady) dispatchSharePayload(json)
                        else pendingPayloadJson = json
                    }
                }
            }.start()
            return
        }

        // Never leak phone local filesystem / content paths as title, text, or url
        if (isPhoneLocalPath(subject)) subject = ""
        if (isPhoneLocalPath(text)) text = ""
        if (isPhoneLocalPath(webUrl)) webUrl = ""

        val intentMime = (intent.type ?: "").lowercase(Locale.US)
        val streamMime = if (imageUri != null) {
            try { (contentResolver.getType(imageUri) ?: "").lowercase(Locale.US) } catch (_: Exception) { "" }
        } else ""
        val streamNameForDetect = if (imageUri != null) queryDisplayName(imageUri) else ""
        val lowerStreamName = streamNameForDetect.lowercase(Locale.US)
        val looksLikeVideoExt = Regex("\\.(mp4|m4v|webm|ogv|mov|mkv|avi|flv|wmv|3gp|3g2|ts)$").containsMatchIn(lowerStreamName)
        val looksLikeAudioExt = Regex("\\.(mp3|m4a|aac|wav|flac|opus|ogg|oga|amr|wma|weba)$").containsMatchIn(lowerStreamName)
        val isSharedMedia = imageUri != null && (
            intentMime.startsWith("video/") ||
            intentMime.startsWith("audio/") ||
            streamMime.startsWith("video/") ||
            streamMime.startsWith("audio/") ||
            looksLikeVideoExt ||
            looksLikeAudioExt
        )

        if (isSharedMedia && imageUri != null) {
            val mediaUri = imageUri
            var persisted = false
            try {
                val takeFlags = intent.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION
                if (takeFlags != 0) {
                    contentResolver.takePersistableUriPermission(mediaUri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    persisted = true
                }
            } catch (_: Exception) {
                // Gallery/file manager/WhatsApp temporary grants are copied into internal storage below
            }

            val fallbackKind = if (intentMime.startsWith("audio/") || streamMime.startsWith("audio/") || looksLikeAudioExt) {
                "audio"
            } else {
                "video"
            }
            val capturedSubject = subject
            val capturedText = text
            val capturedDisplayName = streamNameForDetect
            val capturedRawMime = streamMime.ifBlank { intentMime }

            Thread {
                try {
                    var sizeBytes = 0L
                    try {
                        contentResolver.query(mediaUri, null, null, null, null)?.use { cursor ->
                            if (cursor.moveToFirst()) {
                                val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                                if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                                    sizeBytes = cursor.getLong(sizeIdx)
                                }
                            }
                        }
                    } catch (_: Exception) {
                    }

                    val mimeType = inferMediaMimeType(
                        mediaUri.toString(),
                        capturedDisplayName,
                        capturedRawMime.ifBlank { null },
                        fallback = if (fallbackKind == "audio") "audio/mpeg" else "video/mp4"
                    )
                    val resolvedType = if (mimeType.startsWith("audio/", ignoreCase = true) || fallbackKind == "audio") {
                        "audio"
                    } else {
                        "video"
                    }
                    val thumbDataUrl = if (resolvedType == "video") {
                        extractVideoFrameDataUrl(mediaUri)
                    } else {
                        extractAudioCoverDataUrl(mediaUri)
                    }

                    // Copy non-persistable / ephemeral URIs into internal app storage so shared media stays playable offline
                    var savedUriStr = mediaUri.toString()
                    if (!persisted || isEphemeralPickerUri(mediaUri)) {
                        val copied = copyUriToInternalLocalMedia(mediaUri, capturedDisplayName, mimeType)
                        if (copied != null) {
                            savedUriStr = "android-local://${copied.name}"
                            if (sizeBytes <= 0L) sizeBytes = copied.length()
                        }
                    }

                    val cleanFileName = capturedDisplayName.ifBlank {
                        if (resolvedType == "audio") "audio" else "video"
                    }
                    val cleanTitle = capturedSubject.ifBlank {
                        cleanFileName
                            .replace(Regex("\\.(mp4|m4v|webm|ogv|mov|mkv|avi|flv|wmv|3gp|3g2|ts|mp3|m4a|aac|wav|flac|opus|ogg|oga|amr|wma|weba)$", RegexOption.IGNORE_CASE), "")
                            .replace(Regex("[-_]+"), " ")
                            .trim()
                            .ifBlank { cleanFileName }
                    }

                    val json = JSONObject().apply {
                        put("title", cleanTitle)
                        put("text", capturedText)
                        put("url", savedUriStr)
                        put("imageDataUrl", thumbDataUrl)
                        put("localImageUri", "")
                        put("mediaType", resolvedType)
                        put("mediaMime", mimeType)
                        put("mediaSize", sizeBytes.coerceAtLeast(0L))
                        put("mediaFileName", cleanFileName)
                    }.toString()

                    runOnUiThread {
                        if (pageReady) {
                            dispatchSharePayload(json)
                        } else {
                            pendingPayloadJson = json
                        }
                    }
                } catch (_: Exception) {
                    // Ignore unreadable shared media URI
                }
            }.start()
            return
        }

        val imageDataUrl = if (imageUri != null) readUriAsDataUrl(imageUri) else ""

        // Keep original phone image URI separately (never as link url) so user can open it in Gallery
        var localImageUri = ""
        if (imageUri != null && webUrl.isBlank()) {
            try {
                val takeFlags = (intent.flags) and Intent.FLAG_GRANT_READ_URI_PERMISSION
                if (takeFlags != 0) {
                    contentResolver.takePersistableUriPermission(imageUri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
            } catch (_: Exception) {
                // Gallery/temporary providers may not support persistable grants
            }
            localImageUri = imageUri.toString()
        }

        // If sharing an image with no title/text, use its clean file name as title
        if (imageUri != null && subject.isBlank() && text.isBlank()) {
            val fileName = streamNameForDetect
                .replace(Regex("\\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$", RegexOption.IGNORE_CASE), "")
                .replace(Regex("[-_]+"), " ")
                .trim()
            if (fileName.isNotBlank() && !isPhoneLocalPath(fileName)) {
                subject = fileName
            }
        }

        val json = JSONObject().apply {
            put("title", subject)
            put("text", text)
            put("url", webUrl)
            put("imageDataUrl", imageDataUrl)
            put("localImageUri", localImageUri)
        }.toString()

        if (pageReady) {
            dispatchSharePayload(json)
        } else {
            pendingPayloadJson = json
        }
    }

    private fun readUriAsDataUrl(uri: Uri): String {
        return try {
            val rawBytes = contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return ""
            if (rawBytes.isEmpty()) return ""
            val decoded = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size)
            if (decoded != null) {
                val maxSide = 480
                val longest = max(decoded.width, decoded.height)
                val scaled = if (longest > maxSide) {
                    val ratio = maxSide.toFloat() / longest.toFloat()
                    Bitmap.createScaledBitmap(
                        decoded,
                        (decoded.width * ratio).toInt().coerceAtLeast(1),
                        (decoded.height * ratio).toInt().coerceAtLeast(1),
                        true
                    )
                } else {
                    decoded
                }
                val out = ByteArrayOutputStream()
                scaled.compress(Bitmap.CompressFormat.JPEG, 72, out)
                if (scaled !== decoded) scaled.recycle()
                decoded.recycle()
                "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            } else {
                val mime = contentResolver.getType(uri) ?: "image/jpeg"
                if (rawBytes.size > 350 * 1024) return ""
                "data:$mime;base64," + Base64.encodeToString(rawBytes, Base64.NO_WRAP)
            }
        } catch (_: Exception) {
            ""
        }
    }

    private fun clearHandledShareIntent(intent: Intent?) {
        if (intent == null) return
        val action = intent.action
        if (action == Intent.ACTION_SEND || action == Intent.ACTION_SEND_MULTIPLE) {
            intent.action = Intent.ACTION_MAIN
            intent.removeExtra(Intent.EXTRA_TEXT)
            intent.removeExtra(Intent.EXTRA_HTML_TEXT)
            intent.removeExtra(Intent.EXTRA_SUBJECT)
            intent.removeExtra(Intent.EXTRA_TITLE)
            intent.removeExtra(Intent.EXTRA_STREAM)
            intent.clipData = null
        }
    }

    private fun dispatchSharePayload(json: String) {
        val quoted = JSONObject.quote(json)
        val script = """
            (function() {
              var payload = JSON.parse($quoted);
              window.__SHARELINK_PENDING__ = payload;
              window.dispatchEvent(new CustomEvent('sharelink-native-share', { detail: payload }));
            })();
        """.trimIndent()
        runOnUiThread {
            webView.evaluateJavascript(script, null)
        }
    }

    private fun extractShortcutIntent(intent: Intent?) {
        if (intent == null) return
        val code = intent.getStringExtra("amj_shortcut")
            ?: intent.data?.getQueryParameter("shortcut")
            ?: return
        val clean = code.trim().lowercase(Locale.US)
        if (clean.isEmpty()) return
        if (pageReady) {
            webView.post { dispatchShortcut(clean) }
        } else {
            pendingShortcut = clean
        }
    }

    private fun dispatchShortcut(code: String) {
        val quoted = JSONObject.quote(code)
        val script = """
            (function() {
              var code = $quoted;
              window.__SHARELINK_SHORTCUT__ = code;
              window.dispatchEvent(new CustomEvent('sharelink-shortcut', { detail: { shortcut: code } }));
            })();
        """.trimIndent()
        webView.evaluateJavascript(script, null)
    }

    private fun resolvePreviewCallback(callbackId: String, title: String, thumbnailDataUrl: String) {
        val json = JSONObject().apply {
            put("title", title)
            put("thumbnailDataUrl", thumbnailDataUrl)
        }.toString()
        val quotedId = JSONObject.quote(callbackId)
        val quotedJson = JSONObject.quote(json)
        webView.post {
            val script = "if (window.__resolveShareLinkPreview) { window.__resolveShareLinkPreview($quotedId, $quotedJson); }"
            webView.evaluateJavascript(script, null)
        }
    }

    private fun resolveLinkCheckCallback(callbackId: String, json: String) {
        val quotedId = JSONObject.quote(callbackId)
        val quotedJson = JSONObject.quote(json)
        webView.post {
            val script = "if (window.__resolveShareLinkCheck) { window.__resolveShareLinkCheck($quotedId, $quotedJson); }"
            webView.evaluateJavascript(script, null)
        }
    }

    private fun resolveLocalMediaCallback(callbackId: String, json: String) {
        val quotedId = JSONObject.quote(callbackId)
        val quotedJson = JSONObject.quote(json)
        webView.post {
            val script = "if (window.__resolveShareLinkLocalMedia) { window.__resolveShareLinkLocalMedia($quotedId, $quotedJson); }"
            webView.evaluateJavascript(script, null)
        }
    }

    private fun resolvePlaylistCallback(callbackId: String, json: String) {
        val quotedId = JSONObject.quote(callbackId)
        val quotedJson = JSONObject.quote(json)
        webView.post {
            val script = "if (window.__resolveShareLinkPlaylist) { window.__resolveShareLinkPlaylist($quotedId, $quotedJson); }"
            webView.evaluateJavascript(script, null)
        }
    }

    private fun resolveBackupCallback(callbackId: String, json: String) {
        val quotedId = JSONObject.quote(callbackId)
        val quotedJson = JSONObject.quote(json)
        webView.post {
            val script = "if (window.__resolveShareLinkBackup) { window.__resolveShareLinkBackup($quotedId, $quotedJson); }"
            webView.evaluateJavascript(script, null)
        }
    }

    private fun resolveDownloadCallback(callbackId: String, json: String) {
        val quotedId = JSONObject.quote(callbackId)
        val quotedJson = JSONObject.quote(json)
        webView.post {
            val script = "if (window.__resolveShareLinkDownload) { window.__resolveShareLinkDownload($quotedId, $quotedJson); }"
            webView.evaluateJavascript(script, null)
        }
    }

    private fun emitDownloadProgress(callbackId: String, percent: Int, downloaded: Long, total: Long) {
        val quotedId = JSONObject.quote(callbackId)
        webView.post {
            val script = "window.dispatchEvent(new CustomEvent('sharelink-download-progress', { detail: { id: $quotedId, percent: $percent, downloaded: $downloaded, total: $total } }));"
            webView.evaluateJavascript(script, null)
        }
    }

    private fun queryDisplayName(uri: Uri): String {
        return try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0 && !cursor.isNull(idx)) cursor.getString(idx) ?: "" else ""
                } else ""
            } ?: ""
        } catch (_: Exception) {
            ""
        }
    }

    private fun formatTreeUriLabel(treeUri: Uri): String {
        return try {
            val docId = DocumentsContract.getTreeDocumentId(treeUri)
            if (docId.contains(":")) {
                val parts = docId.split(":", limit = 2)
                val vol = parts[0]
                val path = parts[1].trim('/')
                when {
                    vol.equals("primary", ignoreCase = true) && path.isNotEmpty() -> path
                    vol.equals("primary", ignoreCase = true) -> "Internal Storage"
                    path.isNotEmpty() -> "$vol/$path"
                    else -> vol
                }
            } else {
                docId
            }
        } catch (_: Exception) {
            treeUri.lastPathSegment ?: "Selected Folder"
        }
    }

    private fun formatDocumentUriLocation(docUri: Uri): String {
        return try {
            val docId = DocumentsContract.getDocumentId(docUri)
            if (docId.contains(":")) {
                val parts = docId.split(":", limit = 2)
                val path = parts[1].trim('/')
                if (path.isNotEmpty()) path else queryDisplayName(docUri)
            } else {
                queryDisplayName(docUri)
            }
        } catch (_: Exception) {
            queryDisplayName(docUri)
        }
    }

    private fun hasPersistedWritePermission(treeUri: Uri): Boolean {
        return try {
            val target = treeUri.toString()
            contentResolver.persistedUriPermissions.any {
                it.uri.toString() == target && it.isWritePermission
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun deleteOldBackupFilesAfterSave(newDocUri: Uri, treeUri: Uri?) {
        val prefs = getSharedPreferences("sharelink_backup_prefs", Context.MODE_PRIVATE)
        val newUriStr = newDocUri.toString()
        val newDocId = try {
            DocumentsContract.getDocumentId(newDocUri)
        } catch (_: Exception) {
            ""
        }
        val backupNameRegex = Regex("""^sharelink-backup-.*\.json$""", RegexOption.IGNORE_CASE)

        // 1) Delete previously saved single backup URI (if different from the new one)
        val oldUriStr = prefs.getString("last_backup_doc_uri", null)
        if (!oldUriStr.isNullOrBlank() && oldUriStr != newUriStr) {
            try {
                val oldUri = Uri.parse(oldUriStr)
                val oldDocId = try {
                    DocumentsContract.getDocumentId(oldUri)
                } catch (_: Exception) {
                    ""
                }
                if (oldDocId.isEmpty() || oldDocId != newDocId) {
                    DocumentsContract.deleteDocument(contentResolver, oldUri)
                }
            } catch (_: Exception) {
                // Ignore if old file was already moved/deleted or provider denies delete
            }
        }

        // 2) Clean any older sharelink-backup-*.json files in the remembered backup folder
        if (treeUri != null && hasPersistedWritePermission(treeUri)) {
            try {
                val treeDocId = DocumentsContract.getTreeDocumentId(treeUri)
                val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, treeDocId)
                val projection = arrayOf(
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE
                )
                contentResolver.query(childrenUri, projection, null, null, null)?.use { cursor ->
                    val idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
                    val nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
                    val mimeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE)
                    while (cursor.moveToNext()) {
                        if (idIdx < 0 || nameIdx < 0) continue
                        val childId = cursor.getString(idIdx) ?: continue
                        val childName = cursor.getString(nameIdx) ?: continue
                        val childMime = if (mimeIdx >= 0) cursor.getString(mimeIdx) ?: "" else ""
                        if (childMime == DocumentsContract.Document.MIME_TYPE_DIR) continue
                        if (!backupNameRegex.matches(childName.trim())) continue
                        val childUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childId)
                        if (childUri.toString() == newUriStr || (newDocId.isNotEmpty() && childId == newDocId)) {
                            continue
                        }
                        try {
                            DocumentsContract.deleteDocument(contentResolver, childUri)
                        } catch (_: Exception) {
                            // Ignore individual delete failures
                        }
                    }
                }
            } catch (_: Exception) {
                // Ignore folder query failures
            }
        }

        // 3) Remember the newly saved backup file as the current latest backup
        prefs.edit().putString("last_backup_doc_uri", newUriStr).apply()
    }

    private fun launchCreateBackupDocument(fileName: String, jsonContent: String, callbackId: String) {
        pendingBackupSaveCallbackId = callbackId
        pendingBackupSaveJson = jsonContent
        pendingBackupSaveName = fileName
        webView.post {
            try {
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                    putExtra(Intent.EXTRA_TITLE, fileName)
                    val savedStr = getSharedPreferences("sharelink_backup_prefs", Context.MODE_PRIVATE)
                        .getString("backup_tree_uri", null)
                    if (!savedStr.isNullOrBlank() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        try {
                            putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(savedStr))
                        } catch (_: Exception) {
                        }
                    }
                }
                backupSaveAsLauncher.launch(intent)
            } catch (e: Exception) {
                pendingBackupSaveCallbackId = null
                pendingBackupSaveJson = null
                resolveBackupCallback(
                    callbackId,
                    JSONObject().apply {
                        put("ok", false)
                        put("cancelled", false)
                        put("error", e.message ?: "picker_error")
                    }.toString()
                )
            }
        }
    }

    private fun extractBalancedJsonObject(source: String, marker: String): String? {
        val idx = source.indexOf(marker)
        if (idx == -1) return null
        val start = source.indexOf('{', idx + marker.length - 1)
        if (start == -1) return null
        var depth = 0
        var inStr = false
        var escaped = false
        for (i in start until source.length) {
            val ch = source[i]
            if (inStr) {
                if (escaped) {
                    escaped = false
                } else if (ch == '\\') {
                    escaped = true
                } else if (ch == '"') {
                    inStr = false
                }
                continue
            }
            when (ch) {
                '"' -> inStr = true
                '{' -> depth += 1
                '}' -> {
                    depth -= 1
                    if (depth == 0) return source.substring(start, i + 1)
                }
            }
        }
        return null
    }

    private fun readYouTubeTextNode(obj: JSONObject?): String {
        if (obj == null) return ""
        val simple = obj.optString("simpleText", "").trim()
        if (simple.isNotEmpty()) return simple
        val runs = obj.optJSONArray("runs") ?: return ""
        val sb = StringBuilder()
        for (i in 0 until runs.length()) {
            val r = runs.optJSONObject(i) ?: continue
            sb.append(r.optString("text", ""))
        }
        return sb.toString().trim()
    }

    private fun extractYouTubeContinuationToken(node: Any?): String? {
        if (node == null) return null
        if (node is org.json.JSONArray) {
            for (i in 0 until node.length()) {
                val found = extractYouTubeContinuationToken(node.opt(i))
                if (found != null) return found
            }
            return null
        }
        if (node !is JSONObject) return null
        val cir = node.optJSONObject("continuationItemRenderer")
        if (cir != null) {
            val ep = cir.optJSONObject("continuationEndpoint")
            val token = ep?.optJSONObject("continuationCommand")
                ?.optString("token", "")
                ?.trim()
            if (!token.isNullOrEmpty()) return token
            val cmds = ep?.optJSONObject("commandExecutorCommand")?.optJSONArray("commands")
            if (cmds != null) {
                for (i in 0 until cmds.length()) {
                    val cmdTok = cmds.optJSONObject(i)
                        ?.optJSONObject("continuationCommand")
                        ?.optString("token", "")
                        ?.trim()
                    if (!cmdTok.isNullOrEmpty()) return cmdTok
                }
            }
        }
        val keys = node.keys()
        while (keys.hasNext()) {
            val found = extractYouTubeContinuationToken(node.opt(keys.next()))
            if (found != null) return found
        }
        return null
    }

    private fun toLatinDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            when (ch) {
                in '\u0660'..'\u0669' -> sb.append(('0'.code + (ch.code - 0x0660)).toChar())
                in '\u06F0'..'\u06F9' -> sb.append(('0'.code + (ch.code - 0x06F0)).toChar())
                else -> sb.append(ch)
            }
        }
        return sb.toString()
    }

    private fun readLockupDuration(lvm: JSONObject): String {
        val overlays = lvm.optJSONObject("contentImage")
            ?.optJSONObject("thumbnailViewModel")
            ?.optJSONArray("overlays") ?: return ""
        for (i in 0 until overlays.length()) {
            val badges = overlays.optJSONObject(i)
                ?.optJSONObject("thumbnailBottomOverlayViewModel")
                ?.optJSONArray("badges") ?: continue
            for (j in 0 until badges.length()) {
                val txt = badges.optJSONObject(j)
                    ?.optJSONObject("thumbnailBadgeViewModel")
                    ?.optString("text", "")
                    ?.trim() ?: ""
                if (txt.isNotEmpty()) return txt
            }
        }
        return ""
    }

    private fun addPlaylistVideoItem(
        vid: String,
        rawTitle: String,
        rawDuration: String,
        seenIds: HashSet<String>,
        outItems: org.json.JSONArray
    ) {
        val cleanId = vid.trim()
        if (!cleanId.matches(Regex("^[a-zA-Z0-9_-]{6,20}$"))) return
        val cleanTitle = toLatinDigits(decodeHtmlEntities(rawTitle).replace(Regex("\\s+"), " ").trim())
        if (cleanTitle.isEmpty() || !seenIds.add(cleanId)) return
        val cleanDur = toLatinDigits(rawDuration.trim())
        outItems.put(
            JSONObject().apply {
                put("videoId", cleanId)
                put("url", "https://www.youtube.com/watch?v=$cleanId")
                put("title", cleanTitle)
                put("thumbnailUrl", "https://i.ytimg.com/vi/$cleanId/hqdefault.jpg")
                if (cleanDur.isNotEmpty()) put("duration", cleanDur)
            }
        )
    }

    private fun walkYouTubePlaylistNode(
        node: Any?,
        seenIds: HashSet<String>,
        outItems: org.json.JSONArray,
        titleHolder: Array<String>
    ) {
        if (node == null) return
        if (node is org.json.JSONArray) {
            for (i in 0 until node.length()) {
                walkYouTubePlaylistNode(node.opt(i), seenIds, outItems, titleHolder)
            }
            return
        }
        if (node !is JSONObject) return

        if (titleHolder[0].isEmpty()) {
            val phr = node.optJSONObject("playlistHeaderRenderer")
            if (phr != null) {
                val t = readYouTubeTextNode(phr.optJSONObject("title"))
                if (t.isNotEmpty()) titleHolder[0] = toLatinDigits(t)
            }
            val pageHr = node.optJSONObject("pageHeaderRenderer")
            if (titleHolder[0].isEmpty() && pageHr != null) {
                val pt = pageHr.optString("pageTitle", "").trim()
                if (pt.isNotEmpty()) titleHolder[0] = toLatinDigits(pt)
            }
        }

        val pvr = node.optJSONObject("playlistVideoRenderer")
        if (pvr != null) {
            addPlaylistVideoItem(
                pvr.optString("videoId", ""),
                readYouTubeTextNode(pvr.optJSONObject("title")),
                readYouTubeTextNode(pvr.optJSONObject("lengthText")),
                seenIds,
                outItems
            )
        }

        val ppvr = node.optJSONObject("playlistPanelVideoRenderer")
        if (ppvr != null) {
            addPlaylistVideoItem(
                ppvr.optString("videoId", ""),
                readYouTubeTextNode(ppvr.optJSONObject("title")),
                readYouTubeTextNode(ppvr.optJSONObject("lengthText")),
                seenIds,
                outItems
            )
        }

        val lvm = node.optJSONObject("lockupViewModel")
        if (lvm != null) {
            val ctype = lvm.optString("contentType", "").trim()
            if (ctype.isEmpty() || ctype == "LOCKUP_CONTENT_TYPE_VIDEO") {
                val vid = lvm.optString("contentId", "")
                val titleObj = lvm.optJSONObject("metadata")
                    ?.optJSONObject("lockupMetadataViewModel")
                    ?.optJSONObject("title")
                val vTitle = titleObj?.optString("content", "")?.trim().orEmpty()
                    .ifEmpty { readYouTubeTextNode(titleObj) }
                val dur = readLockupDuration(lvm)
                addPlaylistVideoItem(vid, vTitle, dur, seenIds, outItems)
            }
        }

        val keys = node.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            walkYouTubePlaylistNode(node.opt(k), seenIds, outItems, titleHolder)
        }
    }

    private fun extractVideoFrameDataUrl(uri: Uri): String {
        val retriever = MediaMetadataRetriever()
        return try {
            retriever.setDataSource(this, uri)
            val bitmap = retriever.getFrameAtTime(1_000_000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                ?: retriever.getFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                ?: return ""
            val maxSide = 640
            val longest = max(bitmap.width, bitmap.height)
            val scaled = if (longest > maxSide) {
                val ratio = maxSide.toFloat() / longest.toFloat()
                Bitmap.createScaledBitmap(
                    bitmap,
                    (bitmap.width * ratio).toInt().coerceAtLeast(1),
                    (bitmap.height * ratio).toInt().coerceAtLeast(1),
                    true
                )
            } else {
                bitmap
            }
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 78, out)
            if (scaled !== bitmap) scaled.recycle()
            bitmap.recycle()
            "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (_: Exception) {
            ""
        } finally {
            try {
                retriever.release()
            } catch (_: Exception) {
                // Ignore release errors
            }
        }
    }

    private fun extractAudioCoverDataUrl(uri: Uri): String {
        val retriever = MediaMetadataRetriever()
        return try {
            retriever.setDataSource(this, uri)
            val pic = retriever.embeddedPicture ?: return ""
            val bitmap = BitmapFactory.decodeByteArray(pic, 0, pic.size) ?: return ""
            val maxSide = 480
            val longest = max(bitmap.width, bitmap.height)
            val scaled = if (longest > maxSide) {
                val ratio = maxSide.toFloat() / longest.toFloat()
                Bitmap.createScaledBitmap(
                    bitmap,
                    (bitmap.width * ratio).toInt().coerceAtLeast(1),
                    (bitmap.height * ratio).toInt().coerceAtLeast(1),
                    true
                )
            } else {
                bitmap
            }
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 72, out)
            if (scaled !== bitmap) scaled.recycle()
            bitmap.recycle()
            "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (_: Exception) {
            ""
        } finally {
            try {
                retriever.release()
            } catch (_: Exception) {
            }
        }
    }

    private fun localMediaDir(): File {
        val dir = File(filesDir, "local_media")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun inferMediaMimeType(
        uriStr: String,
        displayName: String,
        rawMime: String?,
        fallback: String = "video/mp4"
    ): String {
        val cleanRaw = rawMime?.substringBefore(';')?.trim()?.lowercase(Locale.US) ?: ""
        val probe = (displayName.ifBlank { uriStr }).lowercase(Locale.US).substringBefore('?')
        val ext = probe.substringAfterLast('.', "")
        val byExt = when (ext) {
            "mp3" -> "audio/mpeg"
            "m4a" -> "audio/mp4"
            "aac" -> "audio/aac"
            "wav" -> "audio/wav"
            "flac" -> "audio/flac"
            "opus" -> "audio/opus"
            "ogg", "oga" -> "audio/ogg"
            "amr" -> "audio/amr"
            "wma" -> "audio/x-ms-wma"
            "weba" -> "audio/webm"
            "mp4", "m4v" -> "video/mp4"
            "webm" -> "video/webm"
            "mkv" -> "video/x-matroska"
            "mov" -> "video/quicktime"
            "3gp" -> "video/3gpp"
            "3g2" -> "video/3gpp2"
            "avi" -> "video/x-msvideo"
            "ogv" -> "video/ogg"
            "ts" -> "video/mp2t"
            else -> ""
        }
        if (cleanRaw.isEmpty() ||
            cleanRaw == "application/octet-stream" ||
            cleanRaw == "audio/*" ||
            cleanRaw == "video/*" ||
            cleanRaw == "*/*"
        ) {
            return byExt.ifEmpty { fallback }
        }
        // Normalize aliases Chromium WebView sometimes rejects
        return when (cleanRaw) {
            "audio/x-wav" -> "audio/wav"
            "audio/x-m4a", "audio/m4a" -> "audio/mp4"
            "audio/x-mpeg", "audio/mp3" -> "audio/mpeg"
            "audio/x-flac" -> "audio/flac"
            "application/ogg" -> if (ext == "ogv") "video/ogg" else "audio/ogg"
            else -> cleanRaw
        }
    }

    private fun copyUriToInternalLocalMedia(uri: Uri, displayName: String, mimeType: String): File? {
        return try {
            val rawExt = displayName.substringAfterLast('.', "")
                .lowercase(Locale.US)
                .replace(Regex("[^a-z0-9]"), "")
            val ext = if (rawExt.length in 2..5) {
                rawExt
            } else when {
                mimeType.contains("mpeg") -> "mp3"
                mimeType.contains("audio/mp4") -> "m4a"
                mimeType.contains("aac") -> "aac"
                mimeType.contains("wav") -> "wav"
                mimeType.contains("flac") -> "flac"
                mimeType.contains("opus") -> "opus"
                mimeType.contains("ogg") -> "ogg"
                mimeType.contains("webm") -> "webm"
                mimeType.contains("matroska") -> "mkv"
                mimeType.contains("quicktime") -> "mov"
                mimeType.contains("3gpp") -> "3gp"
                else -> if (mimeType.startsWith("audio/")) "mp3" else "mp4"
            }
            val dest = File(localMediaDir(), "${UUID.randomUUID()}.$ext")
            contentResolver.openInputStream(uri)?.use { input ->
                FileOutputStream(dest).use { output ->
                    input.copyTo(output, bufferSize = 64 * 1024)
                }
            } ?: return null
            if (dest.exists() && dest.length() > 0L) dest else {
                dest.delete()
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun hasMediaReadPermissions(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_MEDIA_VIDEO) ==
                PackageManager.PERMISSION_GRANTED &&
                ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_MEDIA_AUDIO) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_EXTERNAL_STORAGE) ==
                PackageManager.PERMISSION_GRANTED
        }
    }

    private fun isEphemeralPickerUri(uri: Uri): Boolean {
        val auth = uri.authority?.lowercase(Locale.US) ?: ""
        val path = uri.path?.lowercase(Locale.US) ?: ""
        return auth.contains("picker") || path.contains("/picker/")
    }

    private fun startLocalMediaServer() {
        if (localMediaServerSocket != null && localMediaServerPort > 0) return
        try {
            val server = ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"))
            localMediaServerSocket = server
            localMediaServerPort = server.localPort
            Thread {
                while (!server.isClosed) {
                    val client = try {
                        server.accept()
                    } catch (_: Exception) {
                        break
                    }
                    try {
                        localMediaExecutor.execute {
                            handleLocalMediaSocket(client)
                        }
                    } catch (_: Exception) {
                        try { client.close() } catch (_: Exception) {}
                    }
                }
            }.apply {
                isDaemon = true
                name = "sharelink-local-media"
            }.start()
        } catch (_: Exception) {
            localMediaServerSocket = null
            localMediaServerPort = -1
        }
    }

    private fun stopLocalMediaServer() {
        try { localMediaServerSocket?.close() } catch (_: Exception) {}
        localMediaServerSocket = null
        localMediaServerPort = -1
        try { localMediaExecutor.shutdownNow() } catch (_: Exception) {}
    }

    private fun openResolvedLocalMedia(
        uriParam: String,
        nameHint: String,
        sizeHint: Long
    ): ResolvedLocalMedia? {
        val parsedUri = Uri.parse(uriParam)
        val scheme = parsedUri.scheme?.lowercase(Locale.US) ?: return null

        if (scheme == "android-local") {
            val safeBaseName = parsedUri.host?.ifBlank { null }
                ?: parsedUri.lastPathSegment
                ?: return null
            if (safeBaseName.contains('/') || safeBaseName.contains('\\') || safeBaseName.contains("..")) {
                return null
            }
            val baseDir = localMediaDir().canonicalFile
            val targetFile = File(baseDir, safeBaseName).canonicalFile
            if (!targetFile.path.startsWith(baseDir.path + File.separator) || !targetFile.exists() || !targetFile.isFile) {
                return null
            }
            val mimeType = inferMediaMimeType(safeBaseName, nameHint.ifBlank { safeBaseName }, null)
            val totalSize = targetFile.length()
            return ResolvedLocalMedia(
                mimeType = mimeType,
                totalSize = totalSize,
                openSeekable = { start ->
                    val fis = FileInputStream(targetFile)
                    if (start > 0L) fis.channel.position(start)
                    fis
                }
            )
        }

        if (scheme != "content") return null

        var resolvedUri = parsedUri
        var pfd = try {
            contentResolver.openFileDescriptor(resolvedUri, "r")
        } catch (_: Exception) {
            null
        }
        if (pfd == null) {
            val recovered = findMediaStoreFallbackUri(resolvedUri, nameHint, sizeHint)
            if (recovered != null) {
                resolvedUri = recovered
                pfd = try {
                    contentResolver.openFileDescriptor(resolvedUri, "r")
                } catch (_: Exception) {
                    null
                }
            }
        }

        var displayName = nameHint
        var queriedSize = -1L
        try {
            contentResolver.query(resolvedUri, null, null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (displayName.isBlank() && nameIdx >= 0 && !cursor.isNull(nameIdx)) {
                        displayName = cursor.getString(nameIdx) ?: ""
                    }
                    val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                        queriedSize = cursor.getLong(sizeIdx)
                    }
                }
            }
        } catch (_: Exception) {
        }

        val rawMime = try { contentResolver.getType(resolvedUri) } catch (_: Exception) { null }
        val mimeType = inferMediaMimeType(resolvedUri.toString(), displayName, rawMime)

        if (pfd != null) {
            val statSize = pfd.statSize
            val channelSize = if (statSize <= 0L && queriedSize <= 0L && sizeHint <= 0L) {
                try {
                    android.system.Os.fstat(pfd.fileDescriptor).st_size
                } catch (_: Exception) {
                    -1L
                }
            } else {
                -1L
            }
            val totalSize = when {
                statSize > 0L -> statSize
                queriedSize > 0L -> queriedSize
                sizeHint > 0L -> sizeHint
                channelSize > 0L -> channelSize
                else -> -1L
            }
            pfd.close()

            return ResolvedLocalMedia(
                mimeType = mimeType,
                totalSize = totalSize,
                openSeekable = { start ->
                    val activePfd = contentResolver.openFileDescriptor(resolvedUri, "r")
                        ?: throw java.io.IOException("Failed to open FD")
                    try {
                        val fis = FileInputStream(activePfd.fileDescriptor)
                        var fallbackStream: InputStream? = null
                        if (start > 0L) {
                            try {
                                fis.channel.position(start)
                            } catch (_: Exception) {
                                try { fis.close() } catch (_: Exception) {}
                                try { activePfd.close() } catch (_: Exception) {}
                                val stream = contentResolver.openInputStream(resolvedUri)
                                    ?: throw java.io.IOException("Failed to open stream")
                                skipFully(stream, start)
                                fallbackStream = stream
                            }
                        }
                        if (fallbackStream != null) {
                            fallbackStream
                        } else {
                            object : InputStream() {
                                override fun read(): Int = fis.read()
                                override fun read(b: ByteArray, off: Int, len: Int): Int = fis.read(b, off, len)
                                override fun available(): Int = fis.available()
                                override fun skip(n: Long): Long = fis.skip(n)
                                override fun close() {
                                    try { fis.close() } finally { activePfd.close() }
                                }
                            }
                        }
                    } catch (e: Exception) {
                        try { activePfd.close() } catch (_: Exception) {}
                        throw e
                    }
                }
            )
        }

        // Verify InputStream fallback is actually readable before returning 200/206
        val testStream = try {
            contentResolver.openInputStream(resolvedUri)
        } catch (_: Exception) {
            null
        } ?: return null
        try { testStream.close() } catch (_: Exception) {}

        val fallbackTotal = if (queriedSize > 0L) queriedSize else sizeHint
        return ResolvedLocalMedia(
            mimeType = mimeType,
            totalSize = fallbackTotal,
            openSeekable = { start ->
                val stream = contentResolver.openInputStream(resolvedUri)
                    ?: throw java.io.IOException("Failed to open input stream")
                if (start > 0L) skipFully(stream, start)
                stream
            }
        )
    }

    private data class ResolvedLocalMedia(
        val mimeType: String,
        val totalSize: Long,
        val openSeekable: (start: Long) -> InputStream
    )

    private fun writeHttpStatus(out: OutputStream, statusLine: String, headers: Map<String, String>) {
        val sb = StringBuilder()
        sb.append("HTTP/1.1 ").append(statusLine).append("\r\n")
        for ((k, v) in headers) {
            sb.append(k).append(": ").append(v).append("\r\n")
        }
        sb.append("Connection: close\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.ISO_8859_1))
        out.flush()
    }

    private fun handleLocalMediaSocket(socket: Socket) {
        try {
            socket.soTimeout = 15000
            socket.tcpNoDelay = true
            val reader = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.ISO_8859_1))
            val out = socket.getOutputStream()

            val requestLine = reader.readLine() ?: return
            val parts = requestLine.split(' ')
            if (parts.size < 2) return
            val method = parts[0].uppercase(Locale.US)
            val target = parts[1]

            var rangeHeader: String? = null
            var reqAllowHeaders: String? = null
            var reqOrigin: String? = null
            while (true) {
                val line = reader.readLine() ?: break
                if (line.isEmpty()) break
                val colon = line.indexOf(':')
                if (colon > 0) {
                    val key = line.substring(0, colon).trim()
                    val value = line.substring(colon + 1).trim()
                    when {
                        key.equals("Range", ignoreCase = true) -> rangeHeader = value
                        key.equals("Access-Control-Request-Headers", ignoreCase = true) -> reqAllowHeaders = value
                        key.equals("Origin", ignoreCase = true) -> reqOrigin = value
                    }
                }
            }

            val allowOrigin = if (!reqOrigin.isNullOrBlank() && reqOrigin != "null") reqOrigin else "*"
            val allowHeaders = if (!reqAllowHeaders.isNullOrBlank()) {
                reqAllowHeaders
            } else {
                "Range, Content-Type, Accept, Origin"
            }

            val corsHeaders = mutableMapOf(
                "Cache-Control" to "no-store",
                "Access-Control-Allow-Origin" to allowOrigin,
                "Access-Control-Allow-Methods" to "GET, HEAD, OPTIONS",
                "Access-Control-Allow-Headers" to allowHeaders,
                "Access-Control-Allow-Private-Network" to "true",
                "Access-Control-Expose-Headers" to "Content-Range, Accept-Ranges, Content-Length",
                "Vary" to "Origin, Access-Control-Request-Headers, Access-Control-Request-Private-Network"
            )

            if (method == "OPTIONS") {
                corsHeaders["Content-Length"] = "0"
                corsHeaders["Access-Control-Max-Age"] = "600"
                writeHttpStatus(out, "204 No Content", corsHeaders)
                return
            }
            if (method != "GET" && method != "HEAD") {
                writeHttpStatus(out, "405 Method Not Allowed", corsHeaders)
                return
            }

            val parsedReq = Uri.parse("http://127.0.0.1$target")
            if (parsedReq.path != "/media") {
                writeHttpStatus(out, "404 Not Found", corsHeaders)
                return
            }
            val token = parsedReq.getQueryParameter("token") ?: ""
            val expectedBytes = localMediaServerToken.toByteArray(Charsets.UTF_8)
            val actualBytes = token.toByteArray(Charsets.UTF_8)
            if (!MessageDigest.isEqual(expectedBytes, actualBytes)) {
                writeHttpStatus(out, "403 Forbidden", corsHeaders)
                return
            }

            val uriParam = parsedReq.getQueryParameter("uri") ?: run {
                writeHttpStatus(out, "400 Bad Request", corsHeaders)
                return
            }
            val nameHint = parsedReq.getQueryParameter("name") ?: ""
            val sizeHint = parsedReq.getQueryParameter("size")?.toLongOrNull() ?: -1L

            val media = openResolvedLocalMedia(uriParam, nameHint, sizeHint) ?: run {
                writeHttpStatus(out, "404 Not Found", corsHeaders)
                return
            }

            val isHead = method == "HEAD"
            corsHeaders["Content-Type"] = media.mimeType
            corsHeaders["Accept-Ranges"] = "bytes"

            val totalSize = media.totalSize
            if (rangeHeader != null && rangeHeader.startsWith("bytes=", ignoreCase = true) && totalSize > 0L) {
                val rangeSpec = rangeHeader.substring(6).trim().substringBefore(',')
                val rParts = rangeSpec.split('-', limit = 2)
                var start = rParts.getOrNull(0)?.trim()?.toLongOrNull() ?: 0L
                var end = rParts.getOrNull(1)?.trim()?.toLongOrNull() ?: (totalSize - 1L)
                if (rParts.getOrNull(0).isNullOrBlank() && rParts.getOrNull(1)?.isNotBlank() == true) {
                    val suffix = rParts[1].trim().toLongOrNull() ?: totalSize
                    start = (totalSize - suffix).coerceAtLeast(0L)
                    end = totalSize - 1L
                }
                if (start < 0L) start = 0L
                if (end >= totalSize) end = totalSize - 1L
                if (start > end || start >= totalSize) {
                    corsHeaders["Content-Range"] = "bytes */$totalSize"
                    writeHttpStatus(out, "416 Range Not Satisfiable", corsHeaders)
                    return
                }
                val length = end - start + 1L
                corsHeaders["Content-Range"] = "bytes $start-$end/$totalSize"
                corsHeaders["Content-Length"] = length.toString()
                writeHttpStatus(out, "206 Partial Content", corsHeaders)
                if (!isHead) {
                    media.openSeekable(start).use { stream ->
                        val buf = ByteArray(64 * 1024)
                        var remaining = length
                        while (remaining > 0L) {
                            val toRead = remaining.coerceAtMost(buf.size.toLong()).toInt()
                            val n = stream.read(buf, 0, toRead)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            remaining -= n.toLong()
                        }
                        out.flush()
                    }
                }
                return
            }

            if (totalSize > 0L) {
                corsHeaders["Content-Length"] = totalSize.toString()
            }
            writeHttpStatus(out, "200 OK", corsHeaders)
            if (!isHead) {
                media.openSeekable(0L).use { stream ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = stream.read(buf)
                        if (n <= 0) break
                        out.write(buf, 0, n)
                    }
                    out.flush()
                }
            }
        } catch (_: Exception) {
            // Client seek cancellation / closed socket is normal in Chromium media playback
        } finally {
            try { socket.close() } catch (_: Exception) {}
        }
    }

    private fun findMediaStoreFallbackUri(originalUri: Uri, hintName: String, hintSize: Long): Uri? {
        val collections = ArrayList<Uri>(2)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_MEDIA_VIDEO) ==
                PackageManager.PERMISSION_GRANTED
            ) {
                collections.add(MediaStore.Video.Media.EXTERNAL_CONTENT_URI)
            }
            if (ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_MEDIA_AUDIO) ==
                PackageManager.PERMISSION_GRANTED
            ) {
                collections.add(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI)
            }
        } else if (ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_EXTERNAL_STORAGE) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            collections.add(MediaStore.Video.Media.EXTERNAL_CONTENT_URI)
            collections.add(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI)
        }
        if (collections.isEmpty()) return null
        val targetName = hintName.trim()
        // 1) Exact display name (+ optional size verification)
        if (targetName.isNotEmpty()) {
            for (collection in collections) {
                try {
                    val projection = arrayOf(
                        MediaStore.MediaColumns._ID,
                        MediaStore.MediaColumns.DISPLAY_NAME,
                        MediaStore.MediaColumns.SIZE
                    )
                    val selection = "${MediaStore.MediaColumns.DISPLAY_NAME} = ?"
                    contentResolver.query(collection, projection, selection, arrayOf(targetName), null)?.use { c ->
                        while (c.moveToNext()) {
                            val id = c.getLong(0)
                            val sz = if (!c.isNull(2)) c.getLong(2) else -1L
                            if (hintSize <= 0L || sz <= 0L || sz == hintSize) {
                                val candidate = Uri.withAppendedPath(collection, id.toString())
                                if (candidate != originalUri) return candidate
                            }
                        }
                    }
                } catch (_: Exception) {
                }
            }
        }
        // 2) Unique size match (> 100 KB) if link title differs from original file name
        if (hintSize > 100_000L) {
            for (collection in collections) {
                try {
                    val projection = arrayOf(MediaStore.MediaColumns._ID)
                    val selection = "${MediaStore.MediaColumns.SIZE} = ?"
                    contentResolver.query(collection, projection, selection, arrayOf(hintSize.toString()), null)?.use { c ->
                        if (c.count == 1 && c.moveToFirst()) {
                            val candidate = Uri.withAppendedPath(collection, c.getLong(0).toString())
                            if (candidate != originalUri) return candidate
                        }
                    }
                } catch (_: Exception) {
                }
            }
        }
        return null
    }

    private fun serveLocalMediaRequest(request: WebResourceRequest): WebResourceResponse {
        val reqHeaders = request.requestHeaders
        val reqOrigin = reqHeaders?.entries
            ?.firstOrNull { it.key.equals("Origin", ignoreCase = true) }
            ?.value
        val reqAllowHeaders = reqHeaders?.entries
            ?.firstOrNull { it.key.equals("Access-Control-Request-Headers", ignoreCase = true) }
            ?.value
        val allowOrigin = if (!reqOrigin.isNullOrBlank() && reqOrigin != "null") reqOrigin else "*"
        val allowHeaders = if (!reqAllowHeaders.isNullOrBlank()) {
            reqAllowHeaders
        } else {
            "Range, Content-Type, Accept, Origin"
        }
        val baseHeaders = mapOf(
            "Cache-Control" to "no-store",
            "Access-Control-Allow-Origin" to allowOrigin,
            "Access-Control-Allow-Methods" to "GET, HEAD, OPTIONS",
            "Access-Control-Allow-Headers" to allowHeaders,
            "Access-Control-Allow-Private-Network" to "true",
            "Access-Control-Expose-Headers" to "Content-Range, Accept-Ranges, Content-Length",
            "Vary" to "Origin, Access-Control-Request-Headers, Access-Control-Request-Private-Network"
        )
        val notFound: () -> WebResourceResponse = {
            WebResourceResponse(
                "text/plain",
                "UTF-8",
                404,
                "Not Found",
                baseHeaders,
                ByteArrayInputStream(ByteArray(0))
            )
        }

        if (request.method.equals("OPTIONS", ignoreCase = true)) {
            return WebResourceResponse("text/plain", "UTF-8", 204, "No Content", baseHeaders + ("Content-Length" to "0"), ByteArrayInputStream(ByteArray(0)))
        }

        return try {
            val uriParam = request.url.getQueryParameter("uri") ?: return notFound()
            val nameHint = request.url.getQueryParameter("name") ?: ""
            val sizeHint = request.url.getQueryParameter("size")?.toLongOrNull() ?: -1L
            val rangeHeader = request.requestHeaders?.entries
                ?.firstOrNull { it.key.equals("Range", ignoreCase = true) }
                ?.value
            val isHead = request.method.equals("HEAD", ignoreCase = true)
            val media = openResolvedLocalMedia(uriParam, nameHint, sizeHint) ?: return notFound()
            buildStreamResponse(
                mimeType = media.mimeType,
                totalSize = media.totalSize,
                rangeHeader = rangeHeader,
                isHead = isHead,
                baseHeaders = baseHeaders,
                openSeekable = media.openSeekable
            )
        } catch (_: Exception) {
            notFound()
        }
    }

    private fun skipFully(stream: InputStream, bytesToSkip: Long) {
        var remaining = bytesToSkip
        val buf = ByteArray(16 * 1024)
        while (remaining > 0L) {
            val skipped = stream.skip(remaining)
            if (skipped > 0L) {
                remaining -= skipped
            } else {
                val read = stream.read(buf, 0, remaining.coerceAtMost(buf.size.toLong()).toInt())
                if (read < 0) break
                remaining -= read.toLong()
            }
        }
    }

    private fun buildStreamResponse(
        mimeType: String,
        totalSize: Long,
        rangeHeader: String?,
        isHead: Boolean,
        baseHeaders: Map<String, String>,
        openSeekable: (start: Long) -> InputStream
    ): WebResourceResponse {
        val headers = baseHeaders.toMutableMap()
        headers["Accept-Ranges"] = "bytes"

        if (rangeHeader != null && rangeHeader.startsWith("bytes=", ignoreCase = true) && totalSize > 0L) {
            val rangeSpec = rangeHeader.substring(6).trim().substringBefore(',')
            val parts = rangeSpec.split('-', limit = 2)
            var start = parts.getOrNull(0)?.trim()?.toLongOrNull() ?: 0L
            var end = parts.getOrNull(1)?.trim()?.toLongOrNull() ?: (totalSize - 1L)
            if (parts.getOrNull(0).isNullOrBlank() && parts.getOrNull(1)?.isNotBlank() == true) {
                val suffix = parts[1].trim().toLongOrNull() ?: totalSize
                start = (totalSize - suffix).coerceAtLeast(0L)
                end = totalSize - 1L
            }
            if (start < 0L) start = 0L
            if (end >= totalSize) end = totalSize - 1L
            if (start > end || start >= totalSize) {
                headers["Content-Range"] = "bytes */$totalSize"
                return WebResourceResponse("text/plain", "UTF-8", 416, "Range Not Satisfiable", headers, ByteArrayInputStream(ByteArray(0)))
            }

            val length = end - start + 1L
            headers["Content-Range"] = "bytes $start-$end/$totalSize"
            headers["Content-Length"] = length.toString()

            if (isHead) {
                return WebResourceResponse(mimeType, null, 206, "Partial Content", headers, ByteArrayInputStream(ByteArray(0)))
            }

            val rawStream = java.io.BufferedInputStream(openSeekable(start), 128 * 1024)
            val bounded = object : InputStream() {
                private var remaining = length
                override fun read(): Int {
                    if (remaining <= 0L) return -1
                    val b = rawStream.read()
                    if (b >= 0) remaining -= 1L
                    return b
                }
                override fun read(b: ByteArray, off: Int, len: Int): Int {
                    if (remaining <= 0L) return -1
                    val toRead = len.toLong().coerceAtMost(remaining).toInt()
                    val n = rawStream.read(b, off, toRead)
                    if (n > 0) remaining -= n.toLong()
                    return n
                }
                override fun close() {
                    rawStream.close()
                }
            }
            return WebResourceResponse(mimeType, null, 206, "Partial Content", headers, bounded)
        }

        if (totalSize > 0L) {
            headers["Content-Length"] = totalSize.toString()
        }
        val body = if (isHead) ByteArrayInputStream(ByteArray(0)) else java.io.BufferedInputStream(openSeekable(0L), 128 * 1024)
        return WebResourceResponse(mimeType, null, 200, "OK", headers, body)
    }

    private inner class NativePreviewBridge {
        @JavascriptInterface
        fun fetchPreview(rawUrl: String, callbackId: String) {
            Thread {
                var title = ""
                var thumbnailDataUrl = ""
                try {
                    val trimmed = rawUrl.trim()
                    val safeUrl = validateExternalUrl(trimmed)
                    if (safeUrl != null) {
                        val ytId = extractYouTubeVideoId(safeUrl)
                        val imageCandidates = mutableListOf<Pair<String, String>>()

                        if (ytId != null) {
                            try {
                                val encoded = URLEncoder.encode("https://www.youtube.com/watch?v=$ytId", "UTF-8")
                                val oembedUrl = URL("https://www.youtube.com/oembed?url=$encoded&format=json")
                                val res = safeFetchBytes(oembedUrl, "application/json", DEFAULT_PREVIEW_UA, MAX_HTML_BYTES)
                                if (res != null) {
                                    val obj = JSONObject(String(res.bytes, Charsets.UTF_8))
                                    title = obj.optString("title", "").trim()
                                    val thumb = obj.optString("thumbnail_url", "").trim()
                                    if (thumb.isNotEmpty()) {
                                        imageCandidates.add(Pair(thumb, DEFAULT_PREVIEW_UA))
                                    }
                                }
                            } catch (_: Exception) {
                                // Fallback to standard YouTube thumbnail URL
                            }
                            imageCandidates.add(Pair("https://i.ytimg.com/vi/$ytId/hqdefault.jpg", DEFAULT_PREVIEW_UA))
                        } else {
                            val isSocial = isMetaOrSocialDomain(safeUrl.host)
                            val userAgents = if (isSocial) META_CRAWLER_UAS else listOf(DEFAULT_PREVIEW_UA, META_CRAWLER_UAS[0])

                            for (ua in userAgents) {
                                try {
                                    val res = safeFetchBytes(
                                        safeUrl,
                                        "text/html,application/xhtml+xml,image/jpeg,image/png,image/webp,image/*;q=0.9,*/*;q=0.8",
                                        ua,
                                        MAX_IMAGE_BYTES
                                    )
                                    if (res != null && res.contentType.startsWith("image/")) {
                                        val dataUrl = compressBytesToDataUrl(res.bytes, res.contentType)
                                        if (dataUrl.isNotEmpty()) {
                                            thumbnailDataUrl = dataUrl
                                            if (title.isEmpty()) {
                                                val pathSeg = res.finalUrl.path.split('/').lastOrNull { it.isNotBlank() } ?: ""
                                                val cleanName = try {
                                                    java.net.URLDecoder.decode(pathSeg, "UTF-8")
                                                } catch (_: Exception) {
                                                    pathSeg
                                                }.replace(Regex("\\.(?:jpe?g|png|webp|gif|avif|bmp|svg)$", RegexOption.IGNORE_CASE), "")
                                                    .replace(Regex("[-_]+"), " ")
                                                    .trim()
                                                title = if (cleanName.length in 2..80) cleanName else res.finalUrl.host.removePrefix("www.")
                                            }
                                            resolvePreviewCallback(callbackId, title, thumbnailDataUrl)
                                            return@Thread
                                        }
                                    }
                                    if (res != null && isHtmlContentType(res.contentType)) {
                                        val html = String(res.bytes, Charsets.UTF_8)
                                        val extracted = extractPreviewFromHtml(html, res.finalUrl, isSocial)
                                        if (title.isEmpty() && extracted.first.isNotEmpty()) {
                                            title = extracted.first
                                        }
                                        val foundImg = extracted.second
                                        if (foundImg.isNotEmpty()) {
                                            val pair = Pair(foundImg, ua)
                                            if (!foundImg.contains("lookaside.fbsbx.com", ignoreCase = true)) {
                                                // Prefer direct fbcdn/scontent URLs ahead of lookaside endpoints
                                                imageCandidates.add(0, pair)
                                            } else {
                                                imageCandidates.add(pair)
                                            }
                                        }
                                    }
                                } catch (_: Exception) {
                                    // Try next User-Agent
                                }
                                val hasDirectImage = imageCandidates.any {
                                    !it.first.contains("lookaside.fbsbx.com", ignoreCase = true)
                                }
                                if (hasDirectImage && title.isNotEmpty()) break
                                if (hasDirectImage && !isSocial) break
                            }
                        }

                        val seen = HashSet<String>()
                        for ((imgUrl, ua) in imageCandidates) {
                            if (!seen.add(imgUrl)) continue
                            val imgUrlObj = validateExternalUrl(imgUrl) ?: continue
                            val imgRes = safeFetchBytes(
                                imgUrlObj,
                                "image/jpeg,image/png,image/webp,image/*;q=0.8",
                                ua,
                                MAX_IMAGE_BYTES
                            )
                            if (imgRes != null && imgRes.contentType.startsWith("image/")) {
                                val dataUrl = compressBytesToDataUrl(imgRes.bytes, imgRes.contentType)
                                if (dataUrl.isNotEmpty()) {
                                    thumbnailDataUrl = dataUrl
                                    break
                                }
                            }
                        }
                    }
                } catch (_: Exception) {
                    // Return whatever was extracted so far
                }
                resolvePreviewCallback(callbackId, title, thumbnailDataUrl)
            }.start()
        }

        @JavascriptInterface
        fun fetchYouTubePlaylist(rawUrl: String, callbackId: String) {
            Thread {
                val out = JSONObject()
                val items = org.json.JSONArray()
                try {
                    val uri = Uri.parse(rawUrl.trim())
                    val host = (uri.host ?: "").lowercase(Locale.US).removePrefix("www.").removePrefix("m.")
                    val isYt = host == "youtube.com" || host.endsWith(".youtube.com") || host == "youtu.be" || host == "youtube-nocookie.com"
                    val listId = (uri.getQueryParameter("list") ?: "").trim()
                    if (!isYt || !listId.matches(Regex("^[a-zA-Z0-9_-]{10,80}$")) || listId in setOf("WL", "LL", "HL", "LM")) {
                        out.put("playlistId", listId)
                        out.put("title", "")
                        out.put("items", items)
                        out.put("error", "invalid_url")
                        resolvePlaylistCallback(callbackId, out.toString())
                        return@Thread
                    }

                    val targetUrl = URL("https://www.youtube.com/playlist?list=${URLEncoder.encode(listId, "UTF-8")}&hl=ar")
                    val conn = targetUrl.openConnection() as HttpURLConnection
                    val html = try {
                        conn.connectTimeout = 14000
                        conn.readTimeout = 14000
                        conn.instanceFollowRedirects = true
                        conn.requestMethod = "GET"
                        conn.setRequestProperty(
                            "User-Agent",
                            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
                        )
                        conn.setRequestProperty("Accept-Language", "ar,en-US;q=0.9,en;q=0.8")
                        conn.setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
                        conn.setRequestProperty(
                            "Cookie",
                            "CONSENT=YES+cb.20210328-17-p0.en+FX+917; SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg;"
                        )
                        if (conn.responseCode !in 200..299) {
                            ""
                        } else {
                            val bytes = readBoundedStream(conn.inputStream, 16 * 1024 * 1024)
                            if (bytes != null) String(bytes, Charsets.UTF_8) else ""
                        }
                    } finally {
                        conn.disconnect()
                    }

                    val seenIds = HashSet<String>()
                    val titleHolder = arrayOf("")
                    var nextToken: String? = null
                    val seenTokens = HashSet<String>()

                    if (html.isNotEmpty()) {
                        val jsonText = extractBalancedJsonObject(html, "var ytInitialData = ")
                            ?: extractBalancedJsonObject(html, "var ytInitialData=")
                            ?: extractBalancedJsonObject(html, "window[\"ytInitialData\"] = ")
                            ?: extractBalancedJsonObject(html, "window['ytInitialData'] = ")

                        if (jsonText != null) {
                            try {
                                val data = JSONObject(jsonText)
                                val metaTitle = data.optJSONObject("metadata")
                                    ?.optJSONObject("playlistMetadataRenderer")
                                    ?.optString("title", "")
                                    ?.trim() ?: ""
                                if (metaTitle.isNotEmpty()) titleHolder[0] = toLatinDigits(metaTitle)
                                walkYouTubePlaylistNode(data, seenIds, items, titleHolder)
                                nextToken = extractYouTubeContinuationToken(data)
                            } catch (_: Exception) {
                                // Fall through to RSS / og:title fallback
                            }
                        }
                    }

                    // Follow continuation pages for large playlists (>100 videos)
                    val apiKey = Regex("\"INNERTUBE_API_KEY\"\\s*:\\s*\"([^\"]+)\"").find(html)?.groupValues?.getOrNull(1) ?: ""
                    val clientVersion = Regex("\"INNERTUBE_CLIENT_VERSION\"\\s*:\\s*\"([^\"]+)\"").find(html)?.groupValues?.getOrNull(1) ?: "2.20240501.00.00"
                    if (apiKey.isNotEmpty() && !nextToken.isNullOrEmpty()) {
                        var pagesFetched = 0
                        while (!nextToken.isNullOrEmpty() && pagesFetched < 100 && seenTokens.add(nextToken)) {
                            pagesFetched += 1
                            val pageConn = URL("https://www.youtube.com/youtubei/v1/browse?key=${URLEncoder.encode(apiKey, "UTF-8")}")
                                .openConnection() as HttpURLConnection
                            try {
                                pageConn.connectTimeout = 8000
                                pageConn.readTimeout = 8000
                                pageConn.requestMethod = "POST"
                                pageConn.doOutput = true
                                pageConn.setRequestProperty("Content-Type", "application/json")
                                pageConn.setRequestProperty(
                                    "User-Agent",
                                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
                                )
                                pageConn.setRequestProperty("Accept-Language", "ar,en-US;q=0.9,en;q=0.8")
                                pageConn.setRequestProperty("Origin", "https://www.youtube.com")
                                val reqBody = JSONObject().apply {
                                    put(
                                        "context",
                                        JSONObject().apply {
                                            put(
                                                "client",
                                                JSONObject().apply {
                                                    put("clientName", "WEB")
                                                    put("clientVersion", clientVersion)
                                                    put("hl", "ar")
                                                }
                                            )
                                        }
                                    )
                                    put("continuation", nextToken)
                                }.toString()
                                pageConn.outputStream.use { os ->
                                    os.write(reqBody.toByteArray(Charsets.UTF_8))
                                }
                                if (pageConn.responseCode !in 200..299) break
                                val pageBytes = readBoundedStream(pageConn.inputStream, 6 * 1024 * 1024) ?: break
                                val pageJson = JSONObject(String(pageBytes, Charsets.UTF_8))
                                val beforeCount = items.length()
                                walkYouTubePlaylistNode(pageJson, seenIds, items, titleHolder)
                                if (items.length() == beforeCount) break
                                nextToken = extractYouTubeContinuationToken(pageJson)
                            } catch (_: Exception) {
                                break
                            } finally {
                                pageConn.disconnect()
                            }
                        }
                    }

                    if (titleHolder[0].isEmpty() && html.isNotEmpty()) {
                        val og = extractMetaContent(html, setOf("og:title", "twitter:title"))
                        if (og.isNotEmpty()) {
                            titleHolder[0] = toLatinDigits(
                                og.replace(Regex("\\s*[-–|]\\s*YouTube\\s*$", RegexOption.IGNORE_CASE), "").trim()
                            )
                        }
                    }

                    // Fallback: public YouTube Atom/RSS feed (immune to consent walls & JS layout shifts)
                    if (items.length() == 0) {
                        val rssConn = URL("https://www.youtube.com/feeds/videos.xml?playlist_id=${URLEncoder.encode(listId, "UTF-8")}")
                            .openConnection() as HttpURLConnection
                        try {
                            rssConn.connectTimeout = 9000
                            rssConn.readTimeout = 9000
                            rssConn.requestMethod = "GET"
                            rssConn.setRequestProperty(
                                "User-Agent",
                                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
                            )
                            if (rssConn.responseCode in 200..299) {
                                val rssBytes = readBoundedStream(rssConn.inputStream, 2 * 1024 * 1024)
                                val xml = if (rssBytes != null) String(rssBytes, Charsets.UTF_8) else ""
                                if (titleHolder[0].isEmpty()) {
                                    val ft = Regex("<feed[\\s\\S]*?<title>([\\s\\S]*?)</title>", RegexOption.IGNORE_CASE)
                                        .find(xml)?.groupValues?.getOrNull(1)
                                    if (!ft.isNullOrBlank()) {
                                        titleHolder[0] = toLatinDigits(decodeHtmlEntities(ft).trim())
                                    }
                                }
                                val entryRe = Regex("<entry>([\\s\\S]*?)</entry>", RegexOption.IGNORE_CASE)
                                val vidRe = Regex("<yt:videoId>([^<]+)</yt:videoId>", RegexOption.IGNORE_CASE)
                                val titleRe = Regex("<title>([\\s\\S]*?)</title>", RegexOption.IGNORE_CASE)
                                for (em in entryRe.findAll(xml)) {
                                    val block = em.groupValues[1]
                                    val vid = vidRe.find(block)?.groupValues?.getOrNull(1)?.trim() ?: ""
                                    val vTitle = titleRe.find(block)?.groupValues?.getOrNull(1)?.trim() ?: ""
                                    if (vid.isNotEmpty() && vTitle.isNotEmpty()) {
                                        addPlaylistVideoItem(vid, vTitle, "", seenIds, items)
                                    }
                                }
                            }
                        } catch (_: Exception) {
                            // Ignore RSS fallback error
                        } finally {
                            rssConn.disconnect()
                        }
                    }

                    out.put("playlistId", listId)
                    out.put("title", titleHolder[0].ifEmpty { "YouTube Playlist" })
                    out.put("items", items)
                    if (items.length() == 0) {
                        out.put("error", if (html.isEmpty()) "fetch_failed" else "empty_or_private")
                    }
                } catch (_: Exception) {
                    out.put("playlistId", "")
                    out.put("title", "")
                    out.put("items", items)
                    out.put("error", "fetch_failed")
                }
                resolvePlaylistCallback(callbackId, out.toString())
            }.start()
        }

        @JavascriptInterface
        fun startBackgroundAudio(title: String, artist: String, isPlaying: Boolean) {
            webView.post {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    val granted = checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) ==
                        android.content.pm.PackageManager.PERMISSION_GRANTED
                    if (!granted) {
                        requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1004)
                    }
                }
                val svcIntent = Intent(this@MainActivity, MediaPlaybackService::class.java).apply {
                    action = MediaPlaybackService.ACTION_START
                    putExtra(MediaPlaybackService.EXTRA_TITLE, title)
                    putExtra(MediaPlaybackService.EXTRA_ARTIST, artist)
                    putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying)
                }
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(svcIntent)
                    } else {
                        startService(svcIntent)
                    }
                } catch (_: Exception) {
                    // Ignore foreground service restrictions if app is backgrounded
                }
            }
        }

        @JavascriptInterface
        fun updateBackgroundAudio(title: String, artist: String, isPlaying: Boolean) {
            webView.post {
                val svcIntent = Intent(this@MainActivity, MediaPlaybackService::class.java).apply {
                    action = MediaPlaybackService.ACTION_UPDATE
                    putExtra(MediaPlaybackService.EXTRA_TITLE, title)
                    putExtra(MediaPlaybackService.EXTRA_ARTIST, artist)
                    putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying)
                }
                try {
                    startService(svcIntent)
                } catch (_: Exception) {
                    // Ignore if service cannot be updated right now
                }
            }
        }

        @JavascriptInterface
        fun stopBackgroundAudio() {
            webView.post {
                try {
                    stopService(Intent(this@MainActivity, MediaPlaybackService::class.java))
                } catch (_: Exception) {
                    // Ignore if not running
                }
            }
        }

        @JavascriptInterface
        fun getInstalledVideoPlayers(): String {
            val result = org.json.JSONArray()
            try {
                val pm = packageManager
                val seenPackages = HashSet<String>()
                val queries = listOf(
                    Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(Uri.parse("https://example.com/video.mp4"), "video/*")
                    },
                    Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(Uri.parse("http://example.com/video.mp4"), "video/mp4")
                    },
                    Intent(Intent.ACTION_VIEW).apply {
                        type = "video/*"
                    }
                )

                val players = mutableListOf<Triple<String, String, String>>()
                for (q in queries) {
                    val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        pm.queryIntentActivities(
                            q,
                            android.content.pm.PackageManager.ResolveInfoFlags.of(0)
                        )
                    } else {
                        @Suppress("DEPRECATION")
                        pm.queryIntentActivities(q, 0)
                    }
                    for (ri in resolved) {
                        val ai = ri.activityInfo ?: continue
                        val pkg = ai.packageName ?: continue
                        if (pkg == packageName || !seenPackages.add(pkg)) continue
                        val act = ai.name ?: ""
                        val label = try {
                            ri.loadLabel(pm).toString().trim().ifEmpty { pkg }
                        } catch (_: Exception) {
                            pkg
                        }
                        players.add(Triple(label, pkg, act))
                    }
                }

                players.sortBy { it.first.lowercase(Locale.getDefault()) }
                for ((label, pkg, act) in players) {
                    result.put(
                        JSONObject().apply {
                            put("label", label)
                            put("packageName", pkg)
                            put("activityName", act)
                        }
                    )
                }
            } catch (_: Exception) {
                // Return empty list if package query fails
            }
            return result.toString()
        }

        @JavascriptInterface
        fun pickLocalMedia(kind: String, callbackId: String) {
            webView.post {
                val safeKind = if (kind.equals("audio", ignoreCase = true)) "audio" else "video"
                pendingLocalMediaCallbackId = callbackId
                pendingLocalMediaKind = safeKind
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(
                        Intent.EXTRA_MIME_TYPES,
                        if (safeKind == "audio") {
                            arrayOf("audio/*", "application/ogg")
                        } else {
                            arrayOf("video/*", "application/octet-stream")
                        }
                    )
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                }
                try {
                    localMediaPickerLauncher.launch(intent)
                } catch (_: Exception) {
                    pendingLocalMediaCallbackId = null
                    resolveLocalMediaCallback(
                        callbackId,
                        JSONObject().apply { put("cancelled", true) }.toString()
                    )
                }
            }
        }

        @JavascriptInterface
        fun pickLocalMediaMultiple(kind: String, callbackId: String) {
            webView.post {
                val safeKind = if (kind.equals("audio", ignoreCase = true)) "audio" else "video"
                pendingLocalMediaMultiCallbackId = callbackId
                pendingLocalMediaMultiKind = safeKind
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    type = "*/*"
                    putExtra(
                        Intent.EXTRA_MIME_TYPES,
                        if (safeKind == "audio") {
                            arrayOf("audio/*", "application/ogg")
                        } else {
                            arrayOf("video/*", "application/octet-stream")
                        }
                    )
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                }
                try {
                    localMediaMultiPickerLauncher.launch(intent)
                } catch (_: Exception) {
                    pendingLocalMediaMultiCallbackId = null
                    resolveLocalMediaMultiCallback(
                        callbackId,
                        JSONObject().apply { put("cancelled", true) }.toString()
                    )
                }
            }
        }

        @JavascriptInterface
        fun canUseDeviceAuth(): Boolean {
            return try {
                val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager ?: return false
                km.isKeyguardSecure
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun authenticateDevice(title: String, subtitle: String, callbackId: String) {
            webView.post {
                try {
                    val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
                    @Suppress("DEPRECATION")
                    val intent = km?.createConfirmDeviceCredentialIntent(title, subtitle)
                    if (intent == null) {
                        resolveDeviceAuthCallback(callbackId, false)
                        return@post
                    }
                    pendingDeviceAuthCallbackId = callbackId
                    deviceAuthLauncher.launch(intent)
                } catch (_: Exception) {
                    pendingDeviceAuthCallbackId = null
                    resolveDeviceAuthCallback(callbackId, false)
                }
            }
        }

        @JavascriptInterface
        fun canUseNativePip(): Boolean {
            return isNativePipSupported()
        }

        @JavascriptInterface
        fun setPipVideoActive(active: Boolean) {
            isVideoPipEligible = active
        }

        @JavascriptInterface
        fun enterPipMode(): Boolean {
            if (!isNativePipSupported()) return false
            webView.post {
                triggerEnterPip()
            }
            return true
        }

        @JavascriptInterface
        fun setVideoRotationMode(enabled: Boolean) {
            isVideoRotationActive = enabled
            webView.post {
                if (enabled) {
                    requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR
                    val isLandscape = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
                    applyImmersiveSystemBars(isLandscape)
                } else {
                    requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                    applyImmersiveSystemBars(false)
                }
            }
        }

        @JavascriptInterface
        fun setLandscapeFullscreen(landscape: Boolean) {
            webView.post {
                if (landscape) {
                    isVideoRotationActive = true
                    requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    applyImmersiveSystemBars(true)
                } else {
                    requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                    applyImmersiveSystemBars(false)
                    webView.postDelayed({
                        if (isVideoRotationActive) {
                            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR
                        } else {
                            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                        }
                    }, 900L)
                }
            }
        }

        @JavascriptInterface
        fun requestMediaPermissions() {
            webView.post {
                if (hasMediaReadPermissions()) return@post
                val perms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    arrayOf(
                        android.Manifest.permission.READ_MEDIA_VIDEO,
                        android.Manifest.permission.READ_MEDIA_AUDIO
                    )
                } else {
                    arrayOf(android.Manifest.permission.READ_EXTERNAL_STORAGE)
                }
                ActivityCompat.requestPermissions(this@MainActivity, perms, 4091)
            }
        }

        @JavascriptInterface
        fun getScreenBrightness(): Float {
            return try {
                val lp = window.attributes
                if (lp.screenBrightness >= 0f) {
                    lp.screenBrightness.coerceIn(0.02f, 1f)
                } else {
                    val sys = Settings.System.getInt(
                        contentResolver,
                        Settings.System.SCREEN_BRIGHTNESS,
                        128
                    )
                    (sys / 255f).coerceIn(0.05f, 1f)
                }
            } catch (_: Exception) {
                0.7f
            }
        }

        @JavascriptInterface
        fun setScreenBrightness(level: Float) {
            val clamped = level.coerceIn(0.02f, 1f)
            webView.post {
                try {
                    val lp = window.attributes
                    lp.screenBrightness = clamped
                    window.attributes = lp
                } catch (_: Exception) {
                    // Ignore window attribute error
                }
            }
        }

        @JavascriptInterface
        fun resetScreenBrightness() {
            webView.post {
                try {
                    val lp = window.attributes
                    lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                    window.attributes = lp
                } catch (_: Exception) {
                    // Ignore window attribute error
                }
            }
        }

        @JavascriptInterface
        fun getDeviceVolume(): Float {
            return try {
                val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return 1f
                val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                if (max <= 0) return 1f
                val cur = am.getStreamVolume(AudioManager.STREAM_MUSIC)
                (cur.toFloat() / max.toFloat()).coerceIn(0f, 1f)
            } catch (_: Exception) {
                1f
            }
        }

        @JavascriptInterface
        fun setDeviceVolume(level: Float) {
            val clamped = level.coerceIn(0f, 1f)
            try {
                val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
                val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                if (max <= 0) return
                val target = kotlin.math.round(clamped * max).toInt().coerceIn(0, max)
                am.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
            } catch (_: Exception) {
                // Ignore audio permission error
            }
        }

        @JavascriptInterface
        fun getBackupDirInfo(): String {
            return try {
                val prefs = getSharedPreferences("sharelink_backup_prefs", Context.MODE_PRIVATE)
                val uriStr = prefs.getString("backup_tree_uri", null) ?: return ""
                val treeUri = Uri.parse(uriStr)
                if (!hasPersistedWritePermission(treeUri)) {
                    return ""
                }
                val label = prefs.getString("backup_tree_label", null)
                    ?.takeIf { it.isNotBlank() } ?: formatTreeUriLabel(treeUri)
                JSONObject().apply {
                    put("uri", uriStr)
                    put("name", label)
                }.toString()
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun pickBackupDir(callbackId: String) {
            pendingBackupDirCallbackId = callbackId
            webView.post {
                try {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                        addFlags(
                            Intent.FLAG_GRANT_READ_URI_PERMISSION or
                                Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
                                Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
                        )
                        val savedStr = getSharedPreferences("sharelink_backup_prefs", Context.MODE_PRIVATE)
                            .getString("backup_tree_uri", null)
                        if (!savedStr.isNullOrBlank() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            try {
                                putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(savedStr))
                            } catch (_: Exception) {
                            }
                        }
                    }
                    backupDirPickerLauncher.launch(intent)
                } catch (_: Exception) {
                    pendingBackupDirCallbackId = null
                    resolveBackupCallback(
                        callbackId,
                        JSONObject().apply { put("cancelled", true) }.toString()
                    )
                }
            }
        }

        @JavascriptInterface
        fun clearBackupDir(): Boolean {
            return try {
                getSharedPreferences("sharelink_backup_prefs", Context.MODE_PRIVATE)
                    .edit()
                    .remove("backup_tree_uri")
                    .remove("backup_tree_label")
                    .apply()
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun saveBackupJson(
            fileName: String,
            jsonContent: String,
            forceSaveAs: Boolean,
            callbackId: String
        ) {
            val safeName = fileName.trim().ifBlank { "sharelink-backup.json" }
                .let { if (it.endsWith(".json", ignoreCase = true)) it else "$it.json" }

            if (!forceSaveAs) {
                val prefs = getSharedPreferences("sharelink_backup_prefs", Context.MODE_PRIVATE)
                val savedStr = prefs.getString("backup_tree_uri", null)
                val savedLabel = prefs.getString("backup_tree_label", null)
                if (!savedStr.isNullOrBlank()) {
                    val treeUri = try { Uri.parse(savedStr) } catch (_: Exception) { null }
                    if (treeUri != null && hasPersistedWritePermission(treeUri)) {
                        Thread {
                            try {
                                val docId = DocumentsContract.getTreeDocumentId(treeUri)
                                val parentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId)
                                val createdUri = DocumentsContract.createDocument(
                                    contentResolver,
                                    parentUri,
                                    "application/json",
                                    safeName
                                ) ?: DocumentsContract.createDocument(
                                    contentResolver,
                                    parentUri,
                                    "*/*",
                                    safeName
                                )
                                if (createdUri != null) {
                                    contentResolver.openOutputStream(createdUri, "wt")?.use { out ->
                                        out.write(jsonContent.toByteArray(Charsets.UTF_8))
                                        out.flush()
                                    } ?: throw IllegalStateException("output_stream_null")
                                    deleteOldBackupFilesAfterSave(createdUri, treeUri)
                                    val actualName = queryDisplayName(createdUri).ifBlank { safeName }
                                    val folderLabel = savedLabel?.takeIf { it.isNotBlank() }
                                        ?: formatTreeUriLabel(treeUri)
                                    resolveBackupCallback(
                                        callbackId,
                                        JSONObject().apply {
                                            put("ok", true)
                                            put("cancelled", false)
                                            put("fileName", actualName)
                                            put("location", "$folderLabel/$actualName")
                                        }.toString()
                                    )
                                    return@Thread
                                }
                            } catch (_: Exception) {
                                // Fall through to ACTION_CREATE_DOCUMENT if folder became unavailable
                            }
                            launchCreateBackupDocument(safeName, jsonContent, callbackId)
                        }.start()
                        return
                    }
                }
            }

            launchCreateBackupDocument(safeName, jsonContent, callbackId)
        }

        @JavascriptInterface
        fun getLocalMediaPlayUrl(rawUri: String): String {
            return getLocalMediaPlayUrlWithMeta(rawUri, "", 0L)
        }

        @JavascriptInterface
        fun getLocalMediaPlayUrlWithMeta(rawUri: String, fileName: String, sizeBytes: Long): String {
            return try {
                val port = localMediaServerPort
                val sb = if (port > 0) {
                    StringBuilder("http://127.0.0.1:")
                        .append(port)
                        .append("/media?token=")
                        .append(URLEncoder.encode(localMediaServerToken, "UTF-8"))
                        .append("&uri=")
                } else {
                    StringBuilder("https://appassets.androidplatform.net")
                        .append(LOCAL_MEDIA_PATH)
                        .append("?uri=")
                }
                sb.append(URLEncoder.encode(rawUri.trim(), "UTF-8"))
                if (fileName.isNotBlank()) {
                    sb.append("&name=").append(URLEncoder.encode(fileName.trim(), "UTF-8"))
                }
                if (sizeBytes > 0L) {
                    sb.append("&size=").append(sizeBytes)
                }
                sb.toString()
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun checkLinkStatus(callbackId: String, rawUrl: String) {
            Thread {
                val trimmed = rawUrl.trim()
                val result = JSONObject().apply {
                    put("url", trimmed)
                }

                fun performCheck(startUrl: String, method: String): Pair<Int?, String?> {
                    var current = startUrl
                    repeat(5) {
                        val safe = validateExternalUrl(current) ?: return Pair(null, "invalid")
                        var conn: HttpURLConnection? = null
                        try {
                            conn = (safe.openConnection() as HttpURLConnection).apply {
                                requestMethod = method
                                instanceFollowRedirects = false
                                connectTimeout = 7000
                                readTimeout = 7000
                                setRequestProperty("User-Agent", DEFAULT_PREVIEW_UA)
                                setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
                            }
                            val code = conn.responseCode
                            if (code in 300..399) {
                                val loc = conn.getHeaderField("Location") ?: return Pair(code, null)
                                current = try {
                                    URL(safe, loc).toString()
                                } catch (_: Exception) {
                                    return Pair(code, "invalid")
                                }
                            } else {
                                return Pair(code, null)
                            }
                        } catch (_: java.net.SocketTimeoutException) {
                            return Pair(null, "timeout")
                        } catch (_: Exception) {
                            return Pair(null, "unreachable")
                        } finally {
                            try {
                                conn?.disconnect()
                            } catch (_: Exception) {
                            }
                        }
                    }
                    return Pair(null, "too_many_redirects")
                }

                try {
                    val parsed = validateExternalUrl(trimmed)
                    if (parsed == null) {
                        result.put("status", "skipped")
                        result.put("reason", "invalid")
                    } else {
                        var (code, errReason) = performCheck(trimmed, "HEAD")
                        if (code == null && errReason == "unreachable") {
                            val retry = performCheck(trimmed, "GET")
                            code = retry.first
                            errReason = retry.second
                        } else if (code == 400 || code == 403 || code == 404 || code == 405 || code == 501) {
                            val retry = performCheck(trimmed, "GET")
                            code = retry.first
                            errReason = retry.second
                        }

                        if (code != null) {
                            result.put("code", code)
                            when {
                                code in 200..399 -> result.put("status", "ok")
                                code == 404 || code == 410 || code >= 500 -> result.put("status", "broken")
                                code == 401 || code == 403 || code == 405 || code == 408 || code == 429 -> {
                                    result.put("status", "blocked")
                                    result.put("reason", "blocked")
                                }
                                else -> result.put("status", "broken")
                            }
                        } else {
                            when (errReason) {
                                "timeout" -> {
                                    result.put("status", "blocked")
                                    result.put("reason", "timeout")
                                }
                                "too_many_redirects" -> {
                                    result.put("status", "blocked")
                                    result.put("reason", "too_many_redirects")
                                }
                                "invalid" -> {
                                    result.put("status", "skipped")
                                    result.put("reason", "invalid")
                                }
                                else -> {
                                    result.put("status", "broken")
                                    result.put("reason", "unreachable")
                                }
                            }
                        }
                    }
                } catch (_: Exception) {
                    result.put("status", "broken")
                    result.put("reason", "unreachable")
                }

                resolveLinkCheckCallback(callbackId, result.toString())
            }.start()
        }

        @JavascriptInterface
        fun openLocalImage(rawUri: String): Boolean {
            return try {
                val trimmed = rawUri.trim()
                if (trimmed.isBlank()) return false
                val uri = Uri.parse(trimmed)
                val scheme = uri.scheme?.lowercase(Locale.US) ?: ""
                if (scheme != "content" && scheme != "file") return false
                val mime = try {
                    contentResolver.getType(uri)?.takeIf { it.startsWith("image/") } ?: "image/*"
                } catch (_: Exception) {
                    "image/*"
                }
                val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, mime)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                startActivity(viewIntent)
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun shareOut(rawUrl: String, title: String, mimeHint: String, imageDataUrl: String): Boolean {
            return try {
                val trimmed = rawUrl.trim()
                val lower = trimmed.lowercase(Locale.US)
                val authority = "${packageName}.fileprovider"

                if (lower.startsWith("android-local://")) {
                    val fileName = trimmed.substringAfter("android-local://").substringBefore('?')
                    val baseDir = localMediaDir().canonicalFile
                    val target = File(baseDir, fileName).canonicalFile
                    if (!target.exists() || !target.path.startsWith(baseDir.path + File.separator)) return false
                    val shareUri = FileProvider.getUriForFile(this@MainActivity, authority, target)
                    val resolvedMime = mimeHint.ifBlank { inferMediaMimeType(trimmed, target.name, null, "application/octet-stream") }
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = resolvedMime
                        putExtra(Intent.EXTRA_STREAM, shareUri)
                        if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    val chooser = Intent.createChooser(sendIntent, title.ifBlank { "Share" }).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(chooser)
                    return true
                }

                if (lower.startsWith("content://")) {
                    val uri = Uri.parse(trimmed)
                    val resolvedMime = mimeHint.ifBlank {
                        try { contentResolver.getType(uri) } catch (_: Exception) { null } ?: "*/*"
                    }
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = resolvedMime
                        putExtra(Intent.EXTRA_STREAM, uri)
                        if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    val chooser = Intent.createChooser(sendIntent, title.ifBlank { "Share" }).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(chooser)
                    return true
                }

                if (lower.startsWith("local-image://") && imageDataUrl.contains("base64,")) {
                    val base64Part = imageDataUrl.substringAfter("base64,")
                    val bytes = Base64.decode(base64Part, Base64.DEFAULT)
                    val cacheDirShare = File(cacheDir, "share_cache")
                    if (!cacheDirShare.exists()) cacheDirShare.mkdirs()
                    val tempFile = File(cacheDirShare, "shared_${System.currentTimeMillis()}.jpg")
                    FileOutputStream(tempFile).use { it.write(bytes) }
                    val shareUri = FileProvider.getUriForFile(this@MainActivity, authority, tempFile)
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "image/jpeg"
                        putExtra(Intent.EXTRA_STREAM, shareUri)
                        if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    val chooser = Intent.createChooser(sendIntent, title.ifBlank { "Share" }).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(chooser)
                    return true
                }

                if (lower.startsWith("http://") || lower.startsWith("https://")) {
                    val sendText = if (title.isNotBlank()) "$title\n$trimmed" else trimmed
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, sendText)
                        if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title)
                    }
                    val chooser = Intent.createChooser(sendIntent, title.ifBlank { "Share" }).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(chooser)
                    return true
                }
                false
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun getInternalStorageInfo(): String {
            return try {
                val baseDir = localMediaDir()
                val files = baseDir.listFiles()?.filter { it.isFile } ?: emptyList()
                var totalBytes = 0L
                val arr = org.json.JSONArray()
                for (f in files.sortedByDescending { it.length() }) {
                    val sz = f.length()
                    totalBytes += sz
                    arr.put(JSONObject().apply {
                        put("name", f.name)
                        put("sizeBytes", sz)
                    })
                }
                JSONObject().apply {
                    put("totalBytes", totalBytes)
                    put("fileCount", files.size)
                    put("files", arr)
                }.toString()
            } catch (_: Exception) {
                JSONObject().apply {
                    put("totalBytes", 0L)
                    put("fileCount", 0)
                    put("files", org.json.JSONArray())
                }.toString()
            }
        }

        @JavascriptInterface
        fun deleteInternalMediaFile(fileName: String): Boolean {
            return try {
                val cleanName = fileName.trim()
                if (cleanName.isEmpty() || cleanName.contains('/') || cleanName.contains('\\')) return false
                val baseDir = localMediaDir().canonicalFile
                val target = File(baseDir, cleanName).canonicalFile
                if (!target.exists() || !target.path.startsWith(baseDir.path + File.separator)) return false
                target.delete()
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun cleanOrphanMediaFiles(referencedNamesJson: String): String {
            return try {
                val keep = HashSet<String>()
                val arr = org.json.JSONArray(referencedNamesJson)
                for (i in 0 until arr.length()) {
                    val n = arr.optString(i, "").trim()
                    if (n.isNotEmpty()) keep.add(n)
                }
                val baseDir = localMediaDir().canonicalFile
                val files = baseDir.listFiles()?.filter { it.isFile } ?: emptyList()
                var deletedCount = 0
                var freedBytes = 0L
                for (f in files) {
                    if (!keep.contains(f.name)) {
                        val sz = f.length()
                        if (f.delete()) {
                            deletedCount++
                            freedBytes += sz
                        }
                    }
                }
                JSONObject().apply {
                    put("deletedCount", deletedCount)
                    put("freedBytes", freedBytes)
                }.toString()
            } catch (_: Exception) {
                JSONObject().apply {
                    put("deletedCount", 0)
                    put("freedBytes", 0L)
                }.toString()
            }
        }

        @JavascriptInterface
        fun openInExternalPlayer(rawUrl: String, targetPackage: String, targetActivity: String): Boolean {
            return try {
                val trimmed = rawUrl.trim()
                val lowerTrimmed = trimmed.lowercase(Locale.US)
                var isLocalResolved = false
                var localMime = ""
                var uri: Uri

                if (lowerTrimmed.startsWith("android-local://")) {
                    val fileName = trimmed.substringAfter("android-local://").substringBefore('?')
                    val baseDir = localMediaDir().canonicalFile
                    val target = File(baseDir, fileName).canonicalFile
                    if (!target.exists() || !target.path.startsWith(baseDir.path + File.separator)) return false
                    val authority = "${packageName}.fileprovider"
                    uri = FileProvider.getUriForFile(this@MainActivity, authority, target)
                    localMime = inferMediaMimeType(trimmed, target.name, null, "audio/*")
                    isLocalResolved = true
                } else {
                    uri = Uri.parse(trimmed)
                }

                val scheme = uri.scheme?.lowercase(Locale.US) ?: ""
                if (scheme != "http" && scheme != "https" && scheme != "content") return false
                val isContentUri = isLocalResolved || scheme == "content"
                val contentMime = if (isLocalResolved) {
                    localMime
                } else if (isContentUri) {
                    try {
                        contentResolver.getType(uri)?.takeIf { it.isNotBlank() && it != "application/octet-stream" }
                    } catch (_: Exception) {
                        null
                    } ?: inferMediaMimeType(trimmed, uri.lastPathSegment ?: "", null, "video/*")
                } else {
                    ""
                }
                val lowerPath = (uri.path ?: "").lowercase(Locale.US)
                val looksLikeAudio = Regex("\\.(mp3|m4a|aac|wav|flac|opus|ogg|oga|amr|wma|weba)$")
                    .containsMatchIn(lowerPath)
                val isDirectMedia = isContentUri ||
                    looksLikeAudio ||
                    Regex("\\.(mp4|m4v|webm|mov|mkv|avi|flv|wmv|3gp|3g2|ogv|ts|m3u8|mpd)$")
                        .containsMatchIn(lowerPath)
                val mimeToUse = when {
                    isContentUri -> contentMime
                    looksLikeAudio -> "audio/*"
                    else -> "video/*"
                }

                val tryLaunch: (Intent) -> Boolean = { intent ->
                    try {
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        if (isContentUri) {
                            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(intent)
                        true
                    } catch (_: Exception) {
                        false
                    }
                }

                // 1) Explicit activity with media MIME when direct video/audio or content URI
                if (targetPackage.isNotBlank() && targetActivity.isNotBlank()) {
                    val explicit = Intent(Intent.ACTION_VIEW).apply {
                        if (isDirectMedia) setDataAndType(uri, mimeToUse) else data = uri
                        setClassName(targetPackage, targetActivity)
                    }
                    if (tryLaunch(explicit)) return true
                }

                // 2) Target package
                if (targetPackage.isNotBlank()) {
                    if (isContentUri) {
                        val byPkgMedia = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, mimeToUse)
                            setPackage(targetPackage)
                        }
                        if (tryLaunch(byPkgMedia)) return true
                    } else {
                        val byPkg = Intent(Intent.ACTION_VIEW).apply {
                            data = uri
                            setPackage(targetPackage)
                        }
                        if (tryLaunch(byPkg)) return true

                        val byPkgMedia = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, mimeToUse)
                            setPackage(targetPackage)
                        }
                        if (tryLaunch(byPkgMedia)) return true
                    }
                }

                // 3) Fallback to system chooser / default handler
                val baseView = Intent(Intent.ACTION_VIEW).apply {
                    if (isContentUri) setDataAndType(uri, mimeToUse) else data = uri
                    if (isContentUri) addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                val chooser = Intent.createChooser(baseView, null).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    if (isContentUri) addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                if (tryLaunch(chooser)) return true
                if (tryLaunch(baseView)) return true

                // Final generic fallback for audio/video if specific MIME had no registered app
                if (isContentUri && (mimeToUse.startsWith("audio/") || mimeToUse.startsWith("video/"))) {
                    val wildcardMime = if (mimeToUse.startsWith("audio/")) "audio/*" else "video/*"
                    val wildcardView = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(uri, wildcardMime)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    val wildcardChooser = Intent.createChooser(wildcardView, null).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    return tryLaunch(wildcardChooser) || tryLaunch(wildcardView)
                }
                false
            } catch (_: Exception) {
                false
            }
        }

        private fun getOriginalAppPackages(host: String): List<String> {
            val h = host.lowercase(Locale.US).removePrefix("www.").removePrefix("m.")
            return when {
                h == "facebook.com" || h.endsWith(".facebook.com") ||
                    h == "fb.watch" || h == "fb.gg" || h == "fb.com" ->
                    listOf("com.facebook.katana", "com.facebook.lite")
                h == "youtube.com" || h.endsWith(".youtube.com") ||
                    h == "youtu.be" || h == "youtube-nocookie.com" ->
                    listOf("com.google.android.youtube")
                h == "instagram.com" || h.endsWith(".instagram.com") ->
                    listOf("com.instagram.android")
                h == "tiktok.com" || h.endsWith(".tiktok.com") ->
                    listOf("com.zhiliaoapp.musically", "com.ss.android.ugc.trill")
                h == "twitch.tv" || h.endsWith(".twitch.tv") ->
                    listOf("tv.twitch.android.app")
                h == "vimeo.com" || h.endsWith(".vimeo.com") ->
                    listOf("com.vimeo.android.videoapp")
                h == "dailymotion.com" || h.endsWith(".dailymotion.com") || h == "dai.ly" ->
                    listOf("com.dailymotion.dailymotion")
                else -> emptyList()
            }
        }

        @JavascriptInterface
        fun openInOriginalApp(rawUrl: String): Boolean {
            return try {
                val trimmed = rawUrl.trim()
                val uri = Uri.parse(trimmed)
                val scheme = uri.scheme?.lowercase(Locale.US) ?: ""
                if (scheme != "http" && scheme != "https") return false

                val tryLaunch: (Intent) -> Boolean = { intent ->
                    try {
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        startActivity(intent)
                        true
                    } catch (_: Exception) {
                        false
                    }
                }

                // 1) Try matching official app package directly (avoids video-player hijack or browser prompt on HyperOS)
                val host = uri.host ?: ""
                for (pkg in getOriginalAppPackages(host)) {
                    val byOfficialApp = Intent(Intent.ACTION_VIEW, uri).apply {
                        addCategory(Intent.CATEGORY_BROWSABLE)
                        setPackage(pkg)
                    }
                    if (tryLaunch(byOfficialApp)) return true
                }

                // 2) Fallback to system default handler / browser
                val fallback = Intent(Intent.ACTION_VIEW, uri).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                }
                tryLaunch(fallback)
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun getDownloadDirInfo(): String {
            return try {
                val prefs = getSharedPreferences("sharelink_download_prefs", Context.MODE_PRIVATE)
                val uriStr = prefs.getString("download_tree_uri", null) ?: return ""
                val treeUri = Uri.parse(uriStr)
                if (!hasPersistedWritePermission(treeUri)) return ""
                val label = prefs.getString("download_tree_label", null)
                    ?.takeIf { it.isNotBlank() }
                    ?: formatTreeUriLabel(treeUri)
                JSONObject().apply {
                    put("uri", uriStr)
                    put("name", label)
                }.toString()
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun pickDownloadDir(callbackId: String) {
            pendingDownloadDirCallbackId = callbackId
            webView.post {
                try {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                        addFlags(
                            Intent.FLAG_GRANT_READ_URI_PERMISSION or
                                Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
                                Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
                        )
                        val savedStr = getSharedPreferences("sharelink_download_prefs", Context.MODE_PRIVATE)
                            .getString("download_tree_uri", null)
                        if (!savedStr.isNullOrBlank() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            try {
                                putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(savedStr))
                            } catch (_: Exception) {
                            }
                        }
                    }
                    downloadDirPickerLauncher.launch(intent)
                } catch (_: Exception) {
                    pendingDownloadDirCallbackId = null
                    resolveDownloadCallback(
                        callbackId,
                        JSONObject().apply { put("cancelled", true) }.toString()
                    )
                }
            }
        }

        @JavascriptInterface
        fun clearDownloadDir(): Boolean {
            return try {
                getSharedPreferences("sharelink_download_prefs", Context.MODE_PRIVATE)
                    .edit()
                    .remove("download_tree_uri")
                    .remove("download_tree_label")
                    .apply()
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun getInstalledLinkApps(): String {
            val result = org.json.JSONArray()
            try {
                val pm = packageManager
                val seenPackages = HashSet<String>()
                val queries = listOf(
                    Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, "https://www.youtube.com/watch?v=dQw4w9WgXcQ")
                    },
                    Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).apply {
                        addCategory(Intent.CATEGORY_BROWSABLE)
                    }
                )
                val apps = mutableListOf<Triple<String, String, String>>()
                for (q in queries) {
                    val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        pm.queryIntentActivities(
                            q,
                            android.content.pm.PackageManager.ResolveInfoFlags.of(0)
                        )
                    } else {
                        @Suppress("DEPRECATION")
                        pm.queryIntentActivities(q, 0)
                    }
                    for (ri in resolved) {
                        val ai = ri.activityInfo ?: continue
                        val pkg = ai.packageName ?: continue
                        if (pkg == packageName || !seenPackages.add(pkg)) continue
                        val act = ai.name ?: ""
                        val label = try {
                            ri.loadLabel(pm).toString().trim().ifEmpty { pkg }
                        } catch (_: Exception) {
                            pkg
                        }
                        apps.add(Triple(label, pkg, act))
                    }
                }
                apps.sortBy { it.first.lowercase(Locale.getDefault()) }
                for ((label, pkg, act) in apps) {
                    result.put(
                        JSONObject().apply {
                            put("label", label)
                            put("packageName", pkg)
                            put("activityName", act)
                        }
                    )
                }
            } catch (_: Exception) {
                // Return empty list if package query fails
            }
            return result.toString()
        }

        @JavascriptInterface
        fun sendUrlToApp(
            rawUrl: String,
            title: String,
            targetPackage: String,
            targetActivity: String
        ): Boolean {
            return try {
                val trimmed = rawUrl.trim()
                val uri = Uri.parse(trimmed)
                val scheme = uri.scheme?.lowercase(Locale.US) ?: ""
                if (scheme != "http" && scheme != "https") return false

                val tryLaunch: (Intent) -> Boolean = { intent ->
                    try {
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        startActivity(intent)
                        true
                    } catch (_: Exception) {
                        false
                    }
                }

                if (targetPackage.isNotBlank()) {
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, trimmed)
                        if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title.trim())
                        setPackage(targetPackage)
                        if (targetActivity.isNotBlank()) {
                            setClassName(targetPackage, targetActivity)
                        }
                    }
                    if (tryLaunch(sendIntent)) return true

                    val sendPkgOnly = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, trimmed)
                        if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title.trim())
                        setPackage(targetPackage)
                    }
                    if (tryLaunch(sendPkgOnly)) return true

                    val viewIntent = Intent(Intent.ACTION_VIEW, uri).apply {
                        addCategory(Intent.CATEGORY_BROWSABLE)
                        setPackage(targetPackage)
                    }
                    if (tryLaunch(viewIntent)) return true
                }

                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, trimmed)
                    if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title.trim())
                }
                val chooser = Intent.createChooser(shareIntent, title.ifBlank { trimmed })
                tryLaunch(chooser)
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun downloadDirectMedia(
            rawUrl: String,
            suggestedName: String,
            mimeHint: String,
            callbackId: String
        ) {
            Thread {
                var conn: HttpURLConnection? = null
                var createdSafUri: Uri? = null
                var mediaStoreUri: Uri? = null
                try {
                    val startUrl = rawUrl.trim()
                    val parsedStart = Uri.parse(startUrl)
                    val startScheme = parsedStart.scheme?.lowercase(Locale.US) ?: ""
                    if (startScheme != "http" && startScheme != "https") {
                        throw IllegalArgumentException("unsupported_scheme")
                    }

                    var currentUrl = startUrl
                    var redirects = 0
                    while (true) {
                        val u = URL(currentUrl)
                        val c = (u.openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = false
                            connectTimeout = 15000
                            readTimeout = 60000
                            requestMethod = "GET"
                            setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) shareLink/1.0")
                        }
                        val code = c.responseCode
                        if (code in 300..399 && redirects < MAX_REDIRECTS) {
                            val loc = c.getHeaderField("Location")
                            c.disconnect()
                            if (loc.isNullOrBlank()) throw IllegalStateException("bad_redirect")
                            currentUrl = URL(u, loc).toString()
                            val nextScheme = Uri.parse(currentUrl).scheme?.lowercase(Locale.US) ?: ""
                            if (nextScheme != "http" && nextScheme != "https") {
                                throw IllegalArgumentException("unsupported_scheme")
                            }
                            redirects++
                            continue
                        }
                        if (code !in 200..299) {
                            c.disconnect()
                            throw IllegalStateException("http_$code")
                        }
                        conn = c
                        break
                    }

                    val activeConn = conn ?: throw IllegalStateException("no_connection")
                    val contentType = activeConn.contentType?.substringBefore(';')?.trim().orEmpty()
                    val totalBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                        activeConn.contentLengthLong
                    } else {
                        activeConn.contentLength.toLong()
                    }
                    val rawPathName = Uri.parse(currentUrl).lastPathSegment?.substringBefore('?').orEmpty()
                    val mime = inferMediaMimeType(
                        currentUrl,
                        suggestedName.ifBlank { rawPathName },
                        contentType.ifBlank { mimeHint.ifBlank { null } },
                        "application/octet-stream"
                    )
                    val defaultExt = when {
                        mime.startsWith("audio/mpeg") -> ".mp3"
                        mime.startsWith("audio/mp4") || mime.startsWith("audio/m4a") -> ".m4a"
                        mime.startsWith("audio/ogg") -> ".ogg"
                        mime.startsWith("audio/wav") -> ".wav"
                        mime.startsWith("audio/flac") -> ".flac"
                        mime.startsWith("audio/aac") -> ".aac"
                        mime.startsWith("audio/webm") -> ".weba"
                        mime.startsWith("video/webm") -> ".webm"
                        mime.startsWith("video/x-matroska") -> ".mkv"
                        mime.startsWith("video/") -> ".mp4"
                        else -> ""
                    }
                    val cleanedBase = suggestedName
                        .ifBlank { rawPathName }
                        .ifBlank { "media-${System.currentTimeMillis()}" }
                        .replace(Regex("[\\\\/:*?\"<>|\\r\\n]+"), "_")
                        .trim()
                        .trim('.')
                        .take(90)
                        .ifBlank { "media-${System.currentTimeMillis()}" }
                    val hasExt = Regex("\\.[a-zA-Z0-9]{2,5}$").containsMatchIn(cleanedBase)
                    val finalFileName = if (hasExt || defaultExt.isEmpty()) cleanedBase else "$cleanedBase$defaultExt"

                    val outStream: java.io.OutputStream
                    val targetUri: Uri
                    val locationLabel: String
                    var finalizeMediaStore = false

                    val prefs = getSharedPreferences("sharelink_download_prefs", Context.MODE_PRIVATE)
                    val savedTreeStr = prefs.getString("download_tree_uri", null)
                    val savedTreeLabel = prefs.getString("download_tree_label", null)
                    val treeUri = savedTreeStr?.let { try { Uri.parse(it) } catch (_: Exception) { null } }

                    if (treeUri != null && hasPersistedWritePermission(treeUri)) {
                        val docId = DocumentsContract.getTreeDocumentId(treeUri)
                        val parentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId)
                        val created = DocumentsContract.createDocument(
                            contentResolver,
                            parentUri,
                            mime,
                            finalFileName
                        ) ?: DocumentsContract.createDocument(
                            contentResolver,
                            parentUri,
                            "*/*",
                            finalFileName
                        ) ?: throw IllegalStateException("create_doc_failed")
                        createdSafUri = created
                        targetUri = created
                        outStream = contentResolver.openOutputStream(created, "w")
                            ?: throw IllegalStateException("output_stream_null")
                        val folderName = savedTreeLabel?.takeIf { it.isNotBlank() }
                            ?: formatTreeUriLabel(treeUri)
                        val actualName = queryDisplayName(created).ifBlank { finalFileName }
                        locationLabel = "$folderName/$actualName"
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        val values = android.content.ContentValues().apply {
                            put(android.provider.MediaStore.Downloads.DISPLAY_NAME, finalFileName)
                            put(android.provider.MediaStore.Downloads.MIME_TYPE, mime)
                            put(
                                android.provider.MediaStore.Downloads.RELATIVE_PATH,
                                "${android.os.Environment.DIRECTORY_DOWNLOADS}/shareLink"
                            )
                            put(android.provider.MediaStore.Downloads.IS_PENDING, 1)
                        }
                        val inserted = contentResolver.insert(
                            android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                            values
                        ) ?: throw IllegalStateException("mediastore_insert_failed")
                        mediaStoreUri = inserted
                        targetUri = inserted
                        finalizeMediaStore = true
                        outStream = contentResolver.openOutputStream(inserted, "w")
                            ?: throw IllegalStateException("output_stream_null")
                        locationLabel = "Downloads/shareLink/$finalFileName"
                    } else {
                        val dir = File(
                            getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS)
                                ?: filesDir,
                            "shareLink"
                        )
                        if (!dir.exists()) dir.mkdirs()
                        val targetFile = File(dir, finalFileName)
                        targetUri = Uri.fromFile(targetFile)
                        outStream = java.io.FileOutputStream(targetFile)
                        locationLabel = "Downloads/shareLink/$finalFileName"
                    }

                    var downloaded = 0L
                    var lastEmit = 0L
                    val buf = ByteArray(64 * 1024)
                    activeConn.inputStream.use { input ->
                        outStream.use { output ->
                            while (true) {
                                val read = input.read(buf)
                                if (read < 0) break
                                output.write(buf, 0, read)
                                downloaded += read
                                val now = System.currentTimeMillis()
                                if (now - lastEmit >= 200) {
                                    lastEmit = now
                                    val pct = if (totalBytes > 0) {
                                        ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 99)
                                    } else {
                                        -1
                                    }
                                    emitDownloadProgress(callbackId, pct, downloaded, totalBytes)
                                }
                            }
                            output.flush()
                        }
                    }

                    if (finalizeMediaStore && mediaStoreUri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        val doneValues = android.content.ContentValues().apply {
                            put(android.provider.MediaStore.Downloads.IS_PENDING, 0)
                        }
                        contentResolver.update(mediaStoreUri!!, doneValues, null, null)
                    }

                    emitDownloadProgress(callbackId, 100, downloaded, downloaded)
                    resolveDownloadCallback(
                        callbackId,
                        JSONObject().apply {
                            put("ok", true)
                            put("fileName", finalFileName)
                            put("location", locationLabel)
                            put("uri", targetUri.toString())
                            put("mime", mime)
                            put("sizeBytes", downloaded)
                        }.toString()
                    )
                } catch (e: Exception) {
                    createdSafUri?.let {
                        try {
                            DocumentsContract.deleteDocument(contentResolver, it)
                        } catch (_: Exception) {
                        }
                    }
                    mediaStoreUri?.let {
                        try {
                            contentResolver.delete(it, null, null)
                        } catch (_: Exception) {
                        }
                    }
                    resolveDownloadCallback(
                        callbackId,
                        JSONObject().apply {
                            put("ok", false)
                            put("error", e.message ?: "download_failed")
                        }.toString()
                    )
                } finally {
                    try {
                        conn?.disconnect()
                    } catch (_: Exception) {
                    }
                }
            }.start()
        }
    }

    private data class FetchResult(
        val bytes: ByteArray,
        val contentType: String,
        val finalUrl: URL
    )

    private fun isBlockedAddress(addr: InetAddress): Boolean {
        if (addr.isAnyLocalAddress || addr.isLoopbackAddress || addr.isLinkLocalAddress ||
            addr.isSiteLocalAddress || addr.isMulticastAddress
        ) {
            return true
        }
        val raw = addr.address
        if (addr is Inet4Address && raw.size == 4) {
            val a = raw[0].toInt() and 0xFF
            val b = raw[1].toInt() and 0xFF
            if (a == 0 || a == 10 || a == 127) return true
            if (a == 169 && b == 254) return true
            if (a == 172 && b in 16..31) return true
            if (a == 192 && b == 168) return true
            if (a == 100 && b in 64..127) return true
            if (a >= 224) return true
        } else if (addr is Inet6Address && raw.size == 16) {
            val first = raw[0].toInt() and 0xFF
            // Unique local fc00::/7
            if ((first and 0xFE) == 0xFC) return true
            // IPv4-mapped ::ffff:a.b.c.d
            val isV4Mapped = (0 until 10).all { raw[it].toInt() == 0 } &&
                (raw[10].toInt() and 0xFF) == 0xFF &&
                (raw[11].toInt() and 0xFF) == 0xFF
            if (isV4Mapped) {
                val a = raw[12].toInt() and 0xFF
                val b = raw[13].toInt() and 0xFF
                if (a == 0 || a == 10 || a == 127) return true
                if (a == 169 && b == 254) return true
                if (a == 172 && b in 16..31) return true
                if (a == 192 && b == 168) return true
                if (a == 100 && b in 64..127) return true
                if (a >= 224) return true
            }
        }
        return false
    }

    private fun validateExternalUrl(rawUrl: String): URL? {
        if (rawUrl.isEmpty() || rawUrl.length > 2048) return null
        val parsed = try {
            URL(rawUrl)
        } catch (_: Exception) {
            return null
        }
        val scheme = parsed.protocol.lowercase(Locale.US)
        if (scheme != "http" && scheme != "https") return null
        if (!parsed.userInfo.isNullOrEmpty()) return null
        val host = parsed.host.lowercase(Locale.US)
        if (host.isEmpty() || host == "localhost" ||
            host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")
        ) {
            return null
        }
        return try {
            val addrs = InetAddress.getAllByName(host)
            if (addrs.isEmpty() || addrs.any { isBlockedAddress(it) }) null else parsed
        } catch (_: Exception) {
            null
        }
    }

    private fun safeFetchBytes(
        initialUrl: URL,
        acceptHeader: String,
        userAgent: String,
        maxBytes: Int
    ): FetchResult? {
        var currentUrl = initialUrl
        for (hop in 0..MAX_REDIRECTS) {
            val safeUrl = validateExternalUrl(currentUrl.toString()) ?: return null
            val conn = (safeUrl.openConnection() as? HttpURLConnection) ?: return null
            try {
                conn.instanceFollowRedirects = false
                conn.connectTimeout = FETCH_TIMEOUT_MS
                conn.readTimeout = FETCH_TIMEOUT_MS
                conn.requestMethod = "GET"
                conn.setRequestProperty("User-Agent", userAgent)
                conn.setRequestProperty("Accept", acceptHeader)
                conn.setRequestProperty("Accept-Language", "ar,en-US;q=0.9,en;q=0.8")

                val status = conn.responseCode
                if (status in 300..399) {
                    val location = conn.getHeaderField("Location") ?: return null
                    currentUrl = URL(safeUrl, location)
                    continue
                }
                if (status !in 200..299) return null

                val contentType = (conn.contentType ?: "")
                    .substringBefore(';')
                    .trim()
                    .lowercase(Locale.US)
                val bytes = readBoundedStream(conn.inputStream, maxBytes) ?: return null
                return FetchResult(bytes, contentType, safeUrl)
            } finally {
                conn.disconnect()
            }
        }
        return null
    }

    private fun readBoundedStream(input: InputStream, maxBytes: Int): ByteArray? {
        return input.use { stream ->
            val out = ByteArrayOutputStream()
            val buf = ByteArray(8192)
            var total = 0
            while (true) {
                val read = stream.read(buf)
                if (read == -1) break
                total += read
                if (total > maxBytes) return null
                out.write(buf, 0, read)
            }
            out.toByteArray()
        }
    }

    private fun compressBytesToDataUrl(rawBytes: ByteArray, contentType: String): String {
        if (rawBytes.isEmpty()) return ""
        return try {
            val decoded = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size)
            if (decoded != null) {
                val maxSide = 480
                val longest = max(decoded.width, decoded.height)
                val scaled = if (longest > maxSide) {
                    val ratio = maxSide.toFloat() / longest.toFloat()
                    Bitmap.createScaledBitmap(
                        decoded,
                        (decoded.width * ratio).toInt().coerceAtLeast(1),
                        (decoded.height * ratio).toInt().coerceAtLeast(1),
                        true
                    )
                } else {
                    decoded
                }
                val out = ByteArrayOutputStream()
                scaled.compress(Bitmap.CompressFormat.JPEG, 72, out)
                if (scaled !== decoded) scaled.recycle()
                decoded.recycle()
                "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            } else if (rawBytes.size <= 350 * 1024 && contentType.startsWith("image/")) {
                "data:$contentType;base64," + Base64.encodeToString(rawBytes, Base64.NO_WRAP)
            } else {
                ""
            }
        } catch (_: Exception) {
            ""
        }
    }

    private fun isHtmlContentType(contentType: String): Boolean {
        return contentType.contains("text/html") || contentType.contains("application/xhtml")
    }

    private fun isHostMatch(hostname: String, domain: String): Boolean {
        val h = hostname.lowercase(Locale.US)
        return h == domain || h.endsWith(".$domain")
    }

    private fun isMetaOrSocialDomain(hostname: String): Boolean {
        val domains = listOf(
            "facebook.com",
            "fb.watch",
            "fb.me",
            "fb.com",
            "instagram.com",
            "threads.net",
            "tiktok.com"
        )
        return domains.any { isHostMatch(hostname, it) }
    }

    private fun isGenericSocialTitle(title: String): Boolean {
        val normalized = title.trim().lowercase(Locale.US)
        if (normalized.isEmpty()) return true
        val exactBlocked = setOf(
            "facebook",
            "video",
            "reels",
            "فيسبوك",
            "instagram",
            "login • instagram",
            "error"
        )
        if (normalized in exactBlocked) return true
        val partialBlocked = listOf(
            "log in to facebook",
            "log into facebook",
            "log in or sign up to view",
            "discover popular videos",
            "please visit facebook to explore",
            "watch reels on facebook",
            "see posts, photos and more",
            "explore the things you love",
            "تسجيل الدخول إلى فيسبوك",
            "يرجى زيارة فيسبوك لاستكشاف",
            "استكشاف مقاطع ريلز",
            "سجّل الدخول أو اشترك للعرض"
        )
        return partialBlocked.any { normalized.contains(it) }
    }

    private fun isTrustedMetaImageUrl(urlStr: String): Boolean {
        return try {
            val u = URL(urlStr)
            val scheme = u.protocol.lowercase(Locale.US)
            if (scheme != "http" && scheme != "https") return false
            val h = u.host.lowercase(Locale.US)
            isHostMatch(h, "fbcdn.net") ||
                isHostMatch(h, "fbsbx.com") ||
                isHostMatch(h, "cdninstagram.com")
        } catch (_: Exception) {
            false
        }
    }

    private fun unescapeJsonUrl(raw: String): String {
        return raw
            .replace("\\/", "/")
            .replace("\\u0026", "&", ignoreCase = true)
            .replace("\\u0025", "%", ignoreCase = true)
            .replace("\\u003d", "=", ignoreCase = true)
            .replace("\\u003f", "?", ignoreCase = true)
            .replace("&amp;", "&", ignoreCase = true)
    }

    private fun extractEmbeddedMetaThumbnail(html: String): String {
        val m = FB_JSON_THUMB_PATTERN.matcher(html)
        while (m.find()) {
            val raw = m.group(1) ?: continue
            val candidate = unescapeJsonUrl(raw)
            if (isTrustedMetaImageUrl(candidate)) {
                return candidate
            }
        }
        return ""
    }

    private fun extractYouTubeVideoId(url: URL): String? {
        val host = url.host.lowercase(Locale.US).removePrefix("www.").removePrefix("m.")
        val idPattern = Pattern.compile("^[a-zA-Z0-9_-]{6,20}$")
        if (host == "youtu.be") {
            val id = url.path.split("/").firstOrNull { it.isNotEmpty() } ?: return null
            return if (idPattern.matcher(id).matches()) id else null
        }
        if (host == "youtube.com" || host == "youtube-nocookie.com") {
            val query = url.query
            if (!query.isNullOrEmpty()) {
                for (pair in query.split("&")) {
                    val idx = pair.indexOf('=')
                    if (idx > 0 && pair.substring(0, idx) == "v") {
                        val v = pair.substring(idx + 1)
                        if (idPattern.matcher(v).matches()) return v
                    }
                }
            }
            val segments = url.path.split("/").filter { it.isNotEmpty() }
            if (segments.size >= 2 && segments[0] in setOf("shorts", "embed", "live", "v")) {
                if (idPattern.matcher(segments[1]).matches()) return segments[1]
            }
        }
        return null
    }

    private fun extractPreviewFromHtml(
        html: String,
        finalUrl: URL,
        isSocial: Boolean
    ): Pair<String, String> {
        var title = extractMetaContent(html, setOf("og:title", "twitter:title"))
        if (title.isEmpty()) {
            val tm = TITLE_PATTERN.matcher(html)
            if (tm.find()) {
                title = decodeHtmlEntities(tm.group(1)?.replace(Regex("\\s+"), " ")?.trim() ?: "")
            }
        }
        if (isSocial && isGenericSocialTitle(title)) {
            val desc = extractMetaContent(html, setOf("og:description", "twitter:description", "description"))
            title = if (desc.isNotEmpty() && !isGenericSocialTitle(desc)) {
                if (desc.length > 120) desc.substring(0, 117).trim() + "..." else desc
            } else {
                ""
            }
        }

        var rawImg = extractMetaContent(
            html,
            setOf("og:image:secure_url", "og:image:url", "og:image", "twitter:image:src", "twitter:image")
        )
        if (rawImg.isEmpty()) {
            rawImg = extractImageSrcLink(html)
        }
        if (rawImg.isEmpty() && isSocial) {
            rawImg = extractEmbeddedMetaThumbnail(html)
        }
        var imageUrl = ""
        if (rawImg.isNotEmpty()) {
            try {
                val resolved = URL(finalUrl, rawImg)
                val scheme = resolved.protocol.lowercase(Locale.US)
                if (scheme == "http" || scheme == "https") {
                    imageUrl = resolved.toString()
                }
            } catch (_: Exception) {
                imageUrl = ""
            }
        }
        return Pair(title, imageUrl)
    }

    private fun extractAttr(tag: String, attrName: String): String {
        val pattern = Pattern.compile(
            "\\b${Pattern.quote(attrName)}\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))",
            Pattern.CASE_INSENSITIVE
        )
        val m = pattern.matcher(tag)
        if (!m.find()) return ""
        return m.group(1) ?: m.group(2) ?: m.group(3) ?: ""
    }

    private fun extractMetaContent(html: String, keys: Set<String>): String {
        val matcher = META_TAG_PATTERN.matcher(html)
        while (matcher.find()) {
            val tag = matcher.group() ?: continue
            val key = (extractAttr(tag, "property").ifEmpty { extractAttr(tag, "name") })
                .lowercase(Locale.US)
                .trim()
            if (key in keys) {
                val content = extractAttr(tag, "content").trim()
                if (content.isNotEmpty()) return decodeHtmlEntities(content)
            }
        }
        return ""
    }

    private fun extractImageSrcLink(html: String): String {
        val matcher = LINK_TAG_PATTERN.matcher(html)
        while (matcher.find()) {
            val tag = matcher.group() ?: continue
            val rel = extractAttr(tag, "rel").lowercase(Locale.US)
            if (rel.split(Regex("\\s+")).contains("image_src")) {
                val href = extractAttr(tag, "href").trim()
                if (href.isNotEmpty()) return decodeHtmlEntities(href)
            }
        }
        return ""
    }

    private fun decodeHtmlEntities(input: String): String {
        var out = input
            .replace("&amp;", "&", ignoreCase = true)
            .replace("&lt;", "<", ignoreCase = true)
            .replace("&gt;", ">", ignoreCase = true)
            .replace("&quot;", "\"", ignoreCase = true)
            .replace("&#39;", "'", ignoreCase = true)
            .replace("&apos;", "'", ignoreCase = true)

        out = HEX_ENTITY_PATTERN.toRegex().replace(out) { m ->
            val code = m.groupValues[1].toIntOrNull(16)
            if (code != null && code in 0..0x10FFFF) {
                String(Character.toChars(code))
            } else {
                m.value
            }
        }
        out = DEC_ENTITY_PATTERN.toRegex().replace(out) { m ->
            val code = m.groupValues[1].toIntOrNull(10)
            if (code != null && code in 0..0x10FFFF) {
                String(Character.toChars(code))
            } else {
                m.value
            }
        }
        return out
    }

    companion object {
        private const val LOCAL_MEDIA_PATH = "/__local_media__"
        private const val MAX_HTML_BYTES = 1024 * 1024
        private const val MAX_IMAGE_BYTES = 2560 * 1024
        private const val FETCH_TIMEOUT_MS = 8000
        private const val MAX_REDIRECTS = 5
        private const val DEFAULT_PREVIEW_UA =
            "Mozilla/5.0 (compatible; LinkPreviewBot/1.0; +https://example.com)"
        // WhatsApp UA returns direct scontent-*.fbcdn.net images instead of lookaside.fbsbx.com
        private val META_CRAWLER_UAS = listOf(
            "WhatsApp/2.23.20.0 A",
            "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
            "Twitterbot/1.0"
        )
        private val META_TAG_PATTERN = Pattern.compile("<meta\\b[^>]*>", Pattern.CASE_INSENSITIVE)
        private val LINK_TAG_PATTERN = Pattern.compile("<link\\b[^>]*>", Pattern.CASE_INSENSITIVE)
        private val TITLE_PATTERN = Pattern.compile("<title[^>]*>([\\s\\S]*?)</title>", Pattern.CASE_INSENSITIVE)
        private val FB_JSON_THUMB_PATTERN = Pattern.compile(
            "\"(?:preferred_thumbnail|thumbnailImage)\"\\s*:\\s*\\{[^\\}]{0,120}\"uri\"\\s*:\\s*\"(https:[^\"\\\\]*(?:\\\\.[^\"\\\\]*)*)\"",
            Pattern.CASE_INSENSITIVE
        )
        private const val HEX_ENTITY_PATTERN = "&#[xX]([0-9a-fA-F]+);"
        private const val DEC_ENTITY_PATTERN = "&#(\\d+);"
    }
}
