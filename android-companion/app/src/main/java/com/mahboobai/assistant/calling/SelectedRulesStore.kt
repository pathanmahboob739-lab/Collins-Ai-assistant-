package com.mahboobai.assistant.calling

import android.content.Context

/**
 * Local SharedPreferences store holding user-approved phone numbers for AI screening.
 * Never uploads contacts or call logs externally.
 */
object SelectedRulesStore {
    private const val PREFS = "mahboob_ai_selected_rules"
    private const val KEY_NUMBERS = "numbers_csv"

    fun saveNumbers(context: Context, numbers: Set<String>) {
        val cleaned = numbers.map { normalize(it) }.filter { it.length >= 5 }.toSet()
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_NUMBERS, cleaned.joinToString(","))
            .apply()
    }

    fun matchesAssistantRule(context: Context, incomingNumber: String): Boolean {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY_NUMBERS, "")
            .orEmpty()
        if (raw.isBlank()) return false
        val target = normalize(incomingNumber)
        return raw.split(",").any { saved ->
            saved.isNotBlank() && (target.endsWith(saved) || saved.endsWith(target))
        }
    }

    private fun normalize(phone: String): String = phone.filter { it.isDigit() }
}
