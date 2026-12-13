# MAHBOOB AI – Android Native Companion Project

Complete Android Studio & GitHub Actions project targeting Android 8.0–15 (`minSdk 26`, `targetSdk 35`).

## Option 1: Build APK Automatically With GitHub Actions (No Local PC Needed)
1. Export or push this repository to your GitHub account.
2. Open your repo on GitHub → **Actions** tab → **Build MAHBOOB AI Android APK**.
3. Click **Run workflow** (it also runs automatically on pushes touching `android-companion/`).
4. Download **`mahboob-ai-debug-apk`**, unzip it, and install `app-debug.apk` on your Android phone.

### Optional: Signed Release APK & Play Store `.aab`
Add these 4 GitHub Repository Secrets (Settings → Secrets and variables → Actions):
- `ANDROID_KEYSTORE_BASE64` (base64 output of your `.jks` keystore file)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

When all 4 secrets exist, the workflow automatically outputs **`mahboob-ai-release-apk-and-aab`** (`app-release.apk` + `app-release.aab`) and deletes the temporary keystore from the runner afterwards.

## Option 2: Build Locally in Android Studio
1. Open the `android-companion/` folder in **Android Studio** (JDK 17 + Android SDK 35).
2. Wait for Gradle Sync (Gradle `8.9`, AGP `8.7.2`, Kotlin `2.0.21`).
3. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)** (or **Generate Signed Bundle / APK**).

## Live Telephony Bridge Endpoints (Twilio / Exotel / WhatsApp Cloud API)
Your backend now includes real telephony webhook handlers:
- `GET /api/telephony/status` — Check live webhook URLs & WhatsApp Cloud configuration.
- `POST /api/telephony/twilio/incoming` — Returns valid TwiML greeting in Hindi/English with AI disclosure and **no silent recording**.
- `POST /api/telephony/twilio/turn` — Handles caller `SpeechResult` using Gemini + local quota fallback and returns TwiML reply / hangup.
- `GET /api/telephony/exotel/incoming` — Returns Exotel Passthru/Voicebot metadata.
- `POST /api/whatsapp/send-report` — Sends real WhatsApp report via Meta Cloud API when `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are set (returns honest HTTP `503` otherwise).

Optional server env vars (documented in `.env.example`):
- `DEFAULT_OWNER_NAME`
- `TELEPHONY_WEBHOOK_TOKEN` (protects `/api/telephony/*` via `?token=` or `X-Bridge-Token`)
- `WHATSAPP_ACCESS_TOKEN` & `WHATSAPP_PHONE_NUMBER_ID`

## Security & Privacy
- HTTPS-only traffic enforced via `res/xml/network_security_config.xml`.
- `allowBackup="false"` so local call rules are not backed up unencrypted.
- Callers are always told they are speaking with **MAHBOOB AI**; silent recording is disabled.
