package com.mahboobai.assistant.calling

import android.telecom.Call
import android.telecom.InCallService

/**
 * InCallService shell invoked only if the user explicitly sets MAHBOOB AI
 * as their default Phone app. Note: Stock Android restricts injecting third-party
 * audio into GSM uplink; use conditional forwarding to a SIP telephony bridge
 * (Exotel/Twilio/Telnyx/LiveKit) for live two-way AI voice calls.
 */
class AiInCallService : InCallService() {

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        val number = call.details.handle?.schemeSpecificPart ?: "Unknown"
        CallConsentNotifier.showIncomingConsentPrompt(this, number)
    }

    override fun onCallRemoved(call: Call) {
        super.onCallRemoved(call)
    }
}
