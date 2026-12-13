package com.mahboobai.assistant.network

import com.mahboobai.assistant.BuildConfig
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
    private val baseUrl: String = BuildConfig.MAHBOOB_API_BASE_URL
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
        val endpoint = URL("${baseUrl.trimEnd('/')}/api/call/respond")
        val conn = (endpoint.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10_000
            readTimeout = 20_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
        }

        try {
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

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val json = runCatching { JSONObject(text) }.getOrElse { JSONObject() }

            if (code == 429) {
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
        } finally {
            conn.disconnect()
        }
    }
}
