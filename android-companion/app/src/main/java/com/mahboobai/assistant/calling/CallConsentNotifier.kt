package com.mahboobai.assistant.calling

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat

/**
 * Displays a transparent consent notification before any AI call action is taken.
 */
object CallConsentNotifier {
    private const val CHANNEL_ID = "mahboob_ai_call_consent"

    fun showIncomingConsentPrompt(context: Context, phoneNumber: String) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "MAHBOOB AI Call Consent",
                NotificationManager.IMPORTANCE_HIGH
            )
            manager.createNotificationChannel(channel)
        }

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle("MAHBOOB AI – Incoming Call")
            .setContentText("Matched rule for $phoneNumber. Tap to answer or review AI forwarding.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()

        manager.notify(phoneNumber.hashCode(), notification)
    }
}
