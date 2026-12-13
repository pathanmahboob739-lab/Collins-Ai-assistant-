package com.mahboobai.assistant

import android.annotation.SuppressLint
import android.content.Intent
import android.os.Bundle
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.mahboobai.assistant.calling.AiPermissionHelper

/**
 * Native Android host activity combining MAHBOOB AI web UI with real runtime
 * call/mic/contacts permissions, CallScreeningService role setup, and native
 * dialer (tel:) + WhatsApp (wa.me) handoff.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView

    private val roleLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { _ ->
        // Call screening role result handled by Android RoleManager
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        AiPermissionHelper.requestCorePermissions(this)
        AiPermissionHelper.requestCallScreeningRole(this)?.let { intent ->
            roleLauncher.launch(intent)
        }

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    return when {
                        uri.scheme == "tel" -> {
                            runCatching {
                                startActivity(Intent(Intent.ACTION_DIAL, uri))
                            }
                            true
                        }
                        uri.scheme == "whatsapp" || uri.host?.contains("wa.me") == true -> {
                            runCatching {
                                startActivity(Intent(Intent.ACTION_VIEW, uri))
                            }
                            true
                        }
                        else -> false
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    val allowed = request.resources.filter {
                        it == PermissionRequest.RESOURCE_AUDIO_CAPTURE
                    }.toTypedArray()
                    if (allowed.isNotEmpty() && AiPermissionHelper.hasMicPermission(this@MainActivity)) {
                        request.grant(allowed)
                    } else {
                        request.deny()
                    }
                }
            }

            loadUrl(BuildConfig.MAHBOOB_API_BASE_URL)
        }

        setContentView(webView)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
