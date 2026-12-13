package com.runa.mobile.ui

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import com.runa.mobile.model.AppConfigStore
import com.runa.mobile.service.RunaVoipForegroundService
import org.json.JSONObject

class RunaJsBridge(
    private val context: Context,
    private val store: AppConfigStore,
    private val onDispatchEvent: (String, JSONObject?) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun postMessage(rawJson: String?) {
        if (rawJson.isNullOrEmpty()) return
        try {
            val root = JSONObject(rawJson)
            val action = root.optString("action", "")
            val payload = root.optJSONObject("payload") ?: JSONObject()

            mainHandler.post {
                when (action) {
                    "openQuickTray" -> {
                        onDispatchEvent("AIDA_IOS_OPEN_QUEUE_MODAL", null)
                    }
                    "syncThemeMode" -> {
                        store.setWebDarkMode(payload.optBoolean("dark", false))
                    }
                    "toggleSpeaker" -> {
                        val enabled = payload.optBoolean("enabled", false)
                        store.updateLiveState { it.copy(isSpeakerOn = enabled) }
                        try {
                            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
                            if (am != null) {
                                am.mode = AudioManager.MODE_IN_COMMUNICATION
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                    if (enabled) {
                                        val spk = am.availableCommunicationDevices.firstOrNull {
                                            it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                                        }
                                        if (spk != null) {
                                            am.setCommunicationDevice(spk)
                                        } else {
                                            @Suppress("DEPRECATION")
                                            am.isSpeakerphoneOn = true
                                        }
                                    } else {
                                        am.clearCommunicationDevice()
                                        @Suppress("DEPRECATION")
                                        am.isSpeakerphoneOn = false
                                    }
                                } else {
                                    @Suppress("DEPRECATION")
                                    am.isSpeakerphoneOn = enabled
                                }
                            }
                        } catch (_: Exception) {}
                    }
                    "sipInviteArrived" -> {
                        val caller = payload.optString("caller", "")
                        val callerName = payload.optString("callerName", "")
                        val callId = payload.optString("callId", "")
                        if (store.hasUserAnsweredCurrentCall || store.liveState.value.callStatus == "InCall") {
                            val ans = JSONObject().apply {
                                put("answer", true)
                                put("pickupExten", store.coldLaunchPickupExten)
                                put("callerNumber", caller.ifEmpty { store.liveState.value.incomingCallerNumber })
                                put("callerName", callerName.ifEmpty { store.liveState.value.incomingCallerName })
                            }
                            onDispatchEvent("AIDA_CALLKIT_ANSWER", ans)
                        } else {
                            RunaVoipForegroundService.instance?.triggerIncomingCallAlert(caller, callerName, callId)
                            onDispatchEvent("SWITCH_AGENT_PANEL_SUBTAB", JSONObject().apply { put("subTab", "webphone") })
                            onDispatchEvent("INCOMING_WEBPHONE_CALL", null)
                        }
                    }
                    "sipCancelOrByeArrived" -> {
                        RunaVoipForegroundService.instance?.stopIncomingRingtoneAndVibration()
                        store.updateLiveState {
                            it.copy(callStatus = "Idle", isCallKitUIPresented = false)
                        }
                    }
                    "disconnectServer" -> {
                        try {
                            RunaVoipForegroundService.instance?.stopIncomingRingtoneAndVibration()
                            val stopIntent = android.content.Intent(context, RunaVoipForegroundService::class.java).apply {
                                this.action = RunaVoipForegroundService.ACTION_STOP_SERVICE
                            }
                            context.startService(stopIntent)
                        } catch (_: Exception) {}
                        try {
                            CookieManager.getInstance().removeAllCookies(null)
                            CookieManager.getInstance().flush()
                        } catch (_: Exception) {}
                        store.disconnectAndLogout()
                    }
                    "updateTrayState" -> {
                        val rawStatus = payload.optString("callStatus", "")
                        if (rawStatus == "InCall") {
                            store.coldLaunchPickupExten = ""
                            store.updateLiveState { it.copy(callStatus = "InCall") }
                        } else if (rawStatus == "Idle" && !store.hasUserAnsweredCurrentCall) {
                            store.updateLiveState { it.copy(callStatus = "Idle", isCallKitUIPresented = false) }
                        }
                    }
                }
            }
        } catch (_: Exception) {}
    }
}

private fun buildBootstrapHtml(bootJson: String, targetUrl: String, isDark: Boolean): String {
    val bgHex = if (isDark) "#020617" else "#f8fafc"
    val escapedUrl = JSONObject.quote(targetUrl)
    return """
<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<style>html,body{margin:0;padding:0;width:100%;height:100%;background:$bgHex;}</style>
</head>
<body>
<script>
(function(){
  try {
    var bootState = $bootJson;
    if (bootState && bootState.session) {
      sessionStorage.setItem("aida_desktop_mode", "1");
      sessionStorage.setItem("aida_mobile_mode", "1");
      sessionStorage.setItem("is_logged_in", "true");
      sessionStorage.setItem("current_user_id", String(bootState.session.userId));
      if (bootState.justLoggedIn) {
        sessionStorage.setItem("aida_just_logged_in", "1");
      }
      localStorage.setItem("is_logged_in", "true");
      localStorage.setItem("current_user_id", String(bootState.session.userId));
      if (bootState.session.tenantId) {
        localStorage.setItem("active_tenant_id", String(bootState.session.tenantId));
      }
      if (bootState.session.accessToken) {
        sessionStorage.setItem("nornia_auth_token", String(bootState.session.accessToken));
        localStorage.setItem("nornia_auth_token", String(bootState.session.accessToken));
      }
      if (typeof bootState.session.isProviderRoot === "boolean") {
        sessionStorage.setItem("nornia_is_provider_root", bootState.session.isProviderRoot ? "true" : "false");
        localStorage.setItem("nornia_is_provider_root", bootState.session.isProviderRoot ? "true" : "false");
      }
      try {
        localStorage.setItem("aida_cached_user_profile", JSON.stringify({
          id: bootState.session.userId,
          username: bootState.session.username || "",
          full_name: bootState.session.fullName || bootState.session.username || "",
          email: bootState.session.email || "",
          extension: bootState.session.extension || "",
          role: bootState.session.role || "agent",
          tenant_id: bootState.session.tenantId || "tenant-default",
          is_provider_root: Boolean(bootState.session.isProviderRoot)
        }));
      } catch (e1) {}
      var forceLeft = function(k) {
        try {
          var raw = localStorage.getItem(k);
          var parsed = raw ? JSON.parse(raw) : {};
          if (parsed && typeof parsed === "object") {
            parsed.navPosition = "left";
            localStorage.setItem(k, JSON.stringify(parsed));
          }
        } catch (e2) {}
      };
      forceLeft("agent_call_panel_prefs");
      if (bootState.session.prefKeyUid) forceLeft(bootState.session.prefKeyUid);
      if (bootState.session.prefKeyExt) forceLeft(bootState.session.prefKeyExt);
      if (bootState.session.userId) forceLeft("agent_call_panel_prefs_" + String(bootState.session.userId));
      if (bootState.session.extension) forceLeft("agent_call_panel_prefs_" + String(bootState.session.extension));
    }
  } catch (e) {}
  window.location.replace($escapedUrl);
})();
</script>
</body>
</html>
    """.trimIndent()
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun PBXWebViewScreen(
    store: AppConfigStore
) {
    val context = LocalContext.current
    val uiOrigin by store.uiOrigin.collectAsState()
    val systemDark = isSystemInDarkTheme()
    val isDark = systemDark

    val preloadTemplate = remember {
        context.assets.open("runa_preload.js").bufferedReader().use { it.readText() }
    }
    val mobileUiOptimizerScript = remember {
        context.assets.open("runa_mobile_ui.js").bufferedReader().use { it.readText() }
    }

    var webViewRef: WebView? = remember { null }

    LaunchedEffect(systemDark) {
        store.setWebDarkMode(systemDark)
        val wv = webViewRef
        if (wv != null) {
            val js = "try { window.__aidaNativeOsDark = $systemDark; window.dispatchEvent(new CustomEvent('AIDA_MOBILE_OS_THEME', { detail: { dark: $systemDark } })); } catch(e) {}"
            wv.post { wv.evaluateJavascript(js, null) }
        }
    }

    DisposableEffect(store) {
        store.webEventDispatcher = { eventName, detailObj ->
            val wv = webViewRef
            if (wv != null) {
                val detailJs = detailObj?.toString() ?: "null"
                val js = "try { window.dispatchEvent(new CustomEvent('$eventName', { detail: $detailJs })); } catch(e) {}"
                wv.post { wv.evaluateJavascript(js, null) }
            }
        }
        onDispose {
            store.webEventDispatcher = null
        }
    }

    val containerBg = if (isDark) Color(0xFF020617) else Color(0xFFF8FAFC)

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(containerBg)
            .systemBarsPadding()
    ) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                WebView.setWebContentsDebuggingEnabled(true)
                WebView(ctx).apply {
                    webViewRef = this
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    setBackgroundColor(if (isDark) android.graphics.Color.parseColor("#020617") else android.graphics.Color.parseColor("#F8FAFC"))

                    settings.apply {
                        javaScriptEnabled = true
                        domStorageEnabled = true
                        databaseEnabled = true
                        mediaPlaybackRequiresUserGesture = false
                        allowFileAccess = true
                        allowContentAccess = true
                        mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                        userAgentString = "$userAgentString RunaMobileAndroid/2.9.4"
                    }

                    val cm = CookieManager.getInstance()
                    cm.setAcceptCookie(true)
                    cm.setAcceptThirdPartyCookies(this, true)

                    addJavascriptInterface(
                        RunaJsBridge(ctx, store) { evName, detail ->
                            val detailJs = detail?.toString() ?: "null"
                            val js = "try { window.dispatchEvent(new CustomEvent('$evName', { detail: $detailJs })); } catch(e) {}"
                            post { evaluateJavascript(js, null) }
                        },
                        "RunaAndroidBridge"
                    )

                    webChromeClient = object : WebChromeClient() {
                        override fun onPermissionRequest(request: PermissionRequest?) {
                            request?.grant(request.resources)
                        }
                    }

                    webViewClient = object : WebViewClient() {
                        private fun isBootstrapOrBlank(url: String?): Boolean {
                            if (url.isNullOrBlank()) return true
                            return url.startsWith("about:") || url.contains("/__runa_boot__")
                        }

                        override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                            super.onPageStarted(view, url, favicon)
                            if (isBootstrapOrBlank(url)) return
                            store.setOfflineError(false)
                            // Inject ONLY preload bridge (storage + fetch Bearer + window.aidaDesktop) on start.
                            // NEVER inject mobileUiOptimizerScript before DOM/React hydration completes (prevents React #418/#423).
                            val bootJson = store.buildBootStateJson(consumeJustLoggedIn = false)
                            val hydratedPreload = preloadTemplate.replace("__RUNA_BOOT_STATE_JSON__", bootJson)
                            view?.evaluateJavascript(hydratedPreload, null)
                        }

                        override fun onPageFinished(view: WebView?, url: String?) {
                            super.onPageFinished(view, url)
                            if (isBootstrapOrBlank(url)) return
                            val bootJson = store.consumeBootStateJson()
                            val hydratedPreload = preloadTemplate.replace("__RUNA_BOOT_STATE_JSON__", bootJson)
                            view?.evaluateJavascript(hydratedPreload, null)
                            view?.evaluateJavascript(mobileUiOptimizerScript, null)
                            val curDark = (ctx.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES
                            store.setWebDarkMode(curDark)
                            view?.evaluateJavascript("try { window.__aidaNativeOsDark = $curDark; window.dispatchEvent(new CustomEvent('AIDA_MOBILE_OS_THEME', { detail: { dark: $curDark } })); } catch(e) {}", null)
                        }

                        override fun onReceivedError(
                            view: WebView?,
                            request: WebResourceRequest?,
                            error: WebResourceError?
                        ) {
                            super.onReceivedError(view, request, error)
                            if (request?.isForMainFrame == true && !isBootstrapOrBlank(request.url?.toString())) {
                                store.setOfflineError(true)
                            }
                        }
                    }

                    val cleanOrigin = uiOrigin.trimEnd('/')
                    if (cleanOrigin.isNotEmpty()) {
                        val token = store.session.value?.accessToken.orEmpty()
                        if (token.isNotEmpty()) {
                            cm.setCookie(cleanOrigin, "nornia_auth_token=$token; Path=/; SameSite=Lax")
                            cm.flush()
                        }
                        val targetUrl = "$cleanOrigin/?desktop=1&mobile=1"
                        val initialBootJson = store.buildBootStateJson(consumeJustLoggedIn = false)
                        val bootHtml = buildBootstrapHtml(initialBootJson, targetUrl, isDark)
                        loadDataWithBaseURL("$cleanOrigin/__runa_boot__", bootHtml, "text/html", "UTF-8", null)
                    }
                }
            },
            update = { wv ->
                wv.setBackgroundColor(if (isDark) android.graphics.Color.parseColor("#020617") else android.graphics.Color.parseColor("#F8FAFC"))
            }
        )
    }
}
