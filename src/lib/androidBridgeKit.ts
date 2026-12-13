export interface AndroidBridgeFile {
  id: string;
  filename: string;
  language: "xml" | "kotlin" | "markdown";
  title: string;
  description: string;
  content: string;
}

export function getAndroidBridgeFiles(backendBaseUrl: string): AndroidBridgeFile[] {
  const safeBase = backendBaseUrl.replace(/\/+$/, "") || "https://your-mahboob-ai-server.run.app";

  return [
    {
      id: "manifest",
      filename: "AndroidManifest.xml",
      language: "xml",
      title: "AndroidManifest.xml",
      description: "All required runtime permissions, CallScreeningService, and InCallService declarations.",
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <!-- Network & audio -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

    <!-- Calling & contacts (requested only with user consent) -->
    <uses-permission android:name="android.permission.READ_PHONE_STATE" />
    <uses-permission android:name="android.permission.CALL_PHONE" />
    <uses-permission android:name="android.permission.ANSWER_PHONE_CALLS" />
    <uses-permission android:name="android.permission.READ_CONTACTS" />
    <uses-permission android:name="android.permission.READ_CALL_LOG" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <!-- Foreground voice assistant service (Android 14+) -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />

    <application
        android:allowBackup="false"
        android:label="MAHBOOB AI"
        android:usesCleartextTraffic="false">

        <!-- Required for Android 10+ incoming call screening -->
        <service
            android:name=".calling.AiCallScreeningService"
            android:permission="android.permission.BIND_SCREENING_SERVICE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.telecom.CallScreeningService" />
            </intent-filter>
        </service>

        <!-- Required only if user sets MAHBOOB AI as default Phone app -->
        <service
            android:name=".calling.AiInCallService"
            android:permission="android.permission.BIND_INCALL_SERVICE"
            android:exported="true">
            <meta-data
                android:name="android.telecom.IN_CALL_SERVICE_UI"
                android:value="true" />
            <intent-filter>
                <action android:name="android.telecom.InCallService" />
            </intent-filter>
        </service>

    </application>
</manifest>`,
    },
    {
      id: "screening",
      filename: "AiCallScreeningService.kt",
      language: "kotlin",
      title: "AiCallScreeningService.kt",
      description: "Screens incoming SIM calls on Android 10–15 and checks your selected rules before alerting.",
      content: `package com.mahboobai.assistant.calling

import android.os.Build
import android.telecom.Call
import android.telecom.CallScreeningService
import androidx.annotation.RequiresApi

/**
 * Screens incoming cellular calls WITHOUT secretly recording or answering.
 * Requires RoleManager.ROLE_CALL_SCREENING granted by the user.
 */
@RequiresApi(Build.VERSION_CODES.Q)
class AiCallScreeningService : CallScreeningService() {

    override fun onScreenCall(callDetails: Call.Details) {
        val handle = callDetails.handle
        val phoneNumber = handle?.schemeSpecificPart ?: "Unknown"
        val isIncoming = callDetails.callDirection == Call.Details.DIRECTION_INCOMING

        if (!isIncoming) {
            respondToCall(callDetails, allowResponse())
            return
        }

        // Check locally saved user rules (never auto-answer without consent)
        val shouldNotifyForAi = SelectedRulesStore.matchesAssistantRule(this, phoneNumber)

        if (shouldNotifyForAi) {
            // Show notification asking user: "Answer myself" OR "Forward to AI Bridge"
            CallConsentNotifier.showIncomingConsentPrompt(this, phoneNumber)
        }

        // Always allow call to ring cleanly unless user explicitly enabled silencing
        respondToCall(callDetails, allowResponse())
    }

    private fun allowResponse(): CallResponse =
        CallResponse.Builder()
            .setDisallowCall(false)
            .setRejectCall(false)
            .setSkipCallLog(false)
            .setSkipNotification(false)
            .build()
}`,
    },
    {
      id: "permissions",
      filename: "AiPermissionHelper.kt",
      language: "kotlin",
      title: "AiPermissionHelper.kt",
      description: "Safely requests runtime calling, mic, contacts, call-log, and Call Screening role permissions.",
      content: `package com.mahboobai.assistant.calling

import android.Manifest
import android.app.Activity
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

object AiPermissionHelper {

    const val REQ_RUNTIME_PERMISSIONS = 2001
    const val REQ_CALL_SCREENING_ROLE = 2002

    fun requiredPermissions(): Array<String> {
        val list = mutableListOf(
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.READ_PHONE_STATE,
            Manifest.permission.READ_CONTACTS,
            Manifest.permission.READ_CALL_LOG,
            Manifest.permission.CALL_PHONE,
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            list.add(Manifest.permission.ANSWER_PHONE_CALLS)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            list.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        return list.toTypedArray()
    }

    fun hasAllCorePermissions(context: Context): Boolean =
        requiredPermissions().all {
            ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
        }

    fun requestCorePermissions(activity: Activity) {
        val missing = requiredPermissions().filter {
            ContextCompat.checkSelfPermission(activity, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            ActivityCompat.requestPermissions(activity, missing.toTypedArray(), REQ_RUNTIME_PERMISSIONS)
        }
    }

    fun requestCallScreeningRole(activity: Activity): Intent? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        val roleManager = activity.getSystemService(RoleManager::class.java) ?: return null
        if (!roleManager.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) return null
        if (roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) return null
        return roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING)
    }
}`,
    },
    {
      id: "bridge",
      filename: "MahboobAiBridgeClient.kt",
      language: "kotlin",
      title: "MahboobAiBridgeClient.kt",
      description: "Kotlin HTTP bridge client connecting your Android app to MAHBOOB AI with 429 quota handling.",
      content: `package com.mahboobai.assistant.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class AiReplyResult(
    val reply: String,
    val detectedLanguage: String,
    val fallbackUsed: Boolean,
    val retryAfterSec: Int,
)

class MahboobAiBridgeClient(
    private val baseUrl: String = "${safeBase}"
) {
    suspend fun askCallAssistant(
        callerName: String,
        callerMessage: String,
        language: String,
        isGreeting: Boolean,
        ownerName: String,
        aiDisclosureEnabled: Boolean = true,
        history: List<Pair<String, String>> = emptyList(),
    ): AiReplyResult = withContext(Dispatchers.IO) {
        val endpoint = URL("\${baseUrl.trimEnd('/')}/api/call/respond")
        val conn = (endpoint.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10_000
            readTimeout = 20_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
        }

        val payload = JSONObject().apply {
            put("isGreeting", isGreeting)
            put("callerName", callerName)
            put("callerMessage", callerMessage)
            put("language", language)
            put("history", JSONArray().apply {
                history.forEach { (role, text) ->
                    put(JSONObject().put("role", role).put("text", text))
                }
            })
            put("config", JSONObject().apply {
                put("ownerName", ownerName)
                put("aiDisclosureEnabled", aiDisclosureEnabled)
            })
        }

        conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }

        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val text = stream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        val json = JSONObject(text)

        if (conn.responseCode == 429) {
            return@withContext AiReplyResult(
                reply = json.optString("error", "API quota limit reached. Please retry shortly."),
                detectedLanguage = language,
                fallbackUsed = true,
                retryAfterSec = json.optInt("retryAfterSec", 20),
            )
        }

        AiReplyResult(
            reply = json.optString("reply", "Namaste, I have noted your message."),
            detectedLanguage = json.optString("detectedLanguage", "hi"),
            fallbackUsed = json.optBoolean("fallbackUsed", false),
            retryAfterSec = json.optInt("retryAfterSec", 0),
        )
    }
}`,
    },
    {
      id: "readme",
      filename: "README_ANDROID_SETUP.md",
      language: "markdown",
      title: "README_ANDROID_SETUP.md",
      description: "Complete step-by-step Android Studio & Telephony Bridge setup guide (Hindi + English).",
      content: `# MAHBOOB AI – Native Android Calling Setup Guide

## Important Truth (PWA vs Native Android)
- **What works right now in the PWA/Web App**:
  - Hindi & English voice chat, voice commands, contact search, local call history, call simulator with mic permission, AI identity disclosure, .txt transcript download, real \`tel:\` Android dialer handoff (with user confirmation), and WhatsApp \`wa.me\` report drafts.
- **What REQUIRES a Native Android App (APK) + Telephony Bridge**:
  - Automatically answering incoming SIM/cellular calls.
  - Reading device SIM Contacts & Call Log directly via \`READ_CONTACTS\` / \`READ_CALL_LOG\`.
  - Injecting live AI voice audio into a real GSM/SIM call stream (stock Android blocks direct SIM uplink audio injection for security).
  - Background call screening while the screen is locked.
  - Silent background WhatsApp delivery (requires Meta WhatsApp Business Cloud API).

## Step-by-Step Setup in Android Studio
1. Install **Android Studio** (Hedgehog or newer) and create a Kotlin project (**Empty Activity**, minSdk 26 / Android 8.0, targetSdk 35 / Android 15).
2. Replace/merge \`AndroidManifest.xml\` with the generated file from this kit.
3. Add \`AiCallScreeningService.kt\`, \`AiPermissionHelper.kt\`, and \`MahboobAiBridgeClient.kt\` to your package.
4. On first launch, ask the user explicitly for runtime permissions using \`AiPermissionHelper.requestCorePermissions(this)\` and request the **Call Screening Role** using \`AiPermissionHelper.requestCallScreeningRole(this)\`.
5. Point \`MahboobAiBridgeClient\` to your deployed backend URL:
   \`${safeBase}\`
6. For **real two-way AI voice on incoming calls**, set up a supported telephony bridge (**Exotel**, **Twilio**, **Telnyx**, or **LiveKit SIP**) and configure carrier **Conditional Call Forwarding**:
   - No-Answer forwarding: \`*61*<BRIDGE_NUMBER>#\`
   - Busy forwarding: \`*67*<BRIDGE_NUMBER>#\`
   - Disable forwarding anytime: \`##002#\`
7. For **OEM Battery Optimization** (Samsung, Xiaomi/Redmi/Poco, OnePlus, Vivo): disable aggressive battery killing / enable Autostart so call screening keeps working in the background.
8. Connect the telephony webhook to **Meta WhatsApp Business Cloud API** if you want automatic post-call WhatsApp reports without tapping Send.
`,
    },
  ];
}
