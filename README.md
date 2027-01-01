# Dojo — Native Android (Phases 1–4)

Personal, offline-first discipline coach built with **Kotlin, Jetpack Compose, Material 3, Room, DataStore, WorkManager, and AlarmManager** for Google Pixel (`minSdk = 34`, `targetSdk = 35`).

> The repository root **is** the native Android Gradle project (`settings.gradle.kts`, `build.gradle.kts`, `gradle/libs.versions.toml`, `app/`). The lightweight `src/` web companion only provides an in-browser simulator and ZIP download mirroring the exact files in `app/`.

## Project Structure

- `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties`, `gradle/libs.versions.toml` — single-module Gradle build with mainstream stable Jetpack versions.
- `app/build.gradle.kts`, `app/proguard-rules.pro` — `minSdk 34`, `targetSdk 35`, JDK 17, Compose, Room (KSP), DataStore, WorkManager.
- `app/src/main/AndroidManifest.xml` — strips `INTERNET` via `tools:node="remove"`, uses launcher-intent `<queries>` instead of `QUERY_ALL_PACKAGES`, declares `foregroundServiceType="specialUse"` + `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`, sets `allowBackup="false"`, omits `WRITE_CALENDAR`, and registers optional `DojoAccessibilityService` (no `isAccessibilityTool`).
- `app/src/main/res/xml/accessibility_service_config.xml` — optional Phase 4 config (`flagReportViewIds|flagIncludeNotImportantViews`, `canRetrieveWindowContent="true"`, zero `isAccessibilityTool`, dynamic `packageNames` set at runtime).
- `app/src/main/java/dev/dojo/app/domain/` — pure Kotlin (zero Android deps):
  - `allowlist/AllowList.kt` — fixed safety allow list (dialer, calls, emergency, SMS, Settings, launcher, System UI, payments/banking, Dojo) that fails open.
  - `persona/PersonaCopy.kt` — Senpai (Gentle), Sensei (Firm), Shifu (Strict) copy and emergency unlock sentence.
  - `persona/DefaultPurposes.kt` — default editable purpose chips for Instagram, Snapchat, YouTube, Strava, and other apps.
  - `session/SessionStateMachine.kt` — `IDLE -> ASKING -> ACTIVE -> WARNING -> EXPIRED -> COOLDOWN`, <30s grace period, single Sensei extension (<=5m + reason), daily budget checks, Shifu cooldown & emergency unlock limit.
  - `screentime/UsageEventsScreenTimeCalculator.kt` — pairs `ACTIVITY_RESUMED`/`PAUSED`/`SCREEN_OFF` events and splits intervals across local midnight.
  - `planner/TodayPlanner.kt` — midnight-wrapping focus rules, Shifu escalation (schedule or calendar title match), free-gap calculator, gap-fitting next task suggestion, single next reminder selector.
  - `screen/ScreenClassifier.kt` — Phase 4 pure-Kotlin matcher classifying screens strictly from `viewIdResourceName` and `isSelected` flags against user-editable rules (never hard-coded).
- `app/src/main/java/dev/dojo/app/data/` — Room database (`DojoDatabase.kt` v2 with `MIGRATION_1_2` covering all 9 entities including `screen_rules` and `inspected_view_ids`), DataStore preferences, launcher-intent app repository, read-only `CalendarContract.Instances` reader, and SAF JSON export/import manager (schema v4).
- `app/src/main/java/dev/dojo/app/service/` — `MonitoringService` (`specialUse` FGS; stops idle polling when optional Accessibility is connected and reads usage events only during active sessions), `DojoAccessibilityService` (dynamic `packageNames` scoped only to controlled apps, reads only view resource IDs & selected tabs), `AccessibilityBridge`, `UsageEventsReader`, `OverlayLifecycleOwner`, `OverlayController`, `PermissionsChecker`, `TaskReminderScheduler`, and `BootCompletedReceiver`.
- `app/src/main/java/dev/dojo/app/worker/RetentionCleanupWorker.kt` — daily WorkManager job pruning history, screen time, unlock logs, and captured view IDs older than 90 days.
- `app/src/main/java/dev/dojo/app/ui/` — Material 3 Compose screens (`OnboardingScreen`, `TodayScreen`, `AppsScreen`, `TasksScreen`, `HistoryScreen`, `ScreenInspectorScreen`, `HealthCheckScreen`, `SettingsScreen`) and overlays (`CheckInOverlayContent`, `TimeUpOverlayContent`, `ShifuCooldownOverlayContent`).
- `app/src/test/java/dev/dojo/app/` — JUnit 4 unit tests for the state machine, screen time calculator, planner, and screen classifier.

## Opening & Running on Your Pixel

1. Open this folder in **Android Studio** (latest stable, JDK 17).
2. Let Android Studio sync Gradle (it will use its bundled Gradle or you can run `gradle wrapper` once to generate `gradlew`).
3. Run unit tests:
   ```bash
   ./gradlew :app:testDebugUnitTest
   ```
4. Verify zero `INTERNET`, `WRITE_CALENDAR`, `QUERY_ALL_PACKAGES`, and `isAccessibilityTool` in the merged manifest & config:
   ```bash
   ./gradlew :app:processDebugManifest
   grep -iE "INTERNET|WRITE_CALENDAR|QUERY_ALL_PACKAGES" app/build/intermediates/merged_manifests/debug/processDebugManifest/AndroidManifest.xml || echo "OK"
   grep -i "isAccessibilityTool" app/src/main/res/xml/accessibility_service_config.xml || echo "OK: no isAccessibilityTool"
   ```
5. Install on your Google Pixel via USB debugging:
   ```bash
   ./gradlew :app:installDebug
   ```

## Hard Rules Honored

- Free, zero servers, zero accounts, zero analytics, zero Firebase.
- Fully offline (`INTERNET` removed via `tools:node="remove"`).
- No root, no Device Admin/Owner, no system setting edits.
- Never reads message text, content descriptions, passwords, notifications, or screenshots.
- Fixed safety allow list cannot be edited or blocked; unknown packages fail open.
- Optional Accessibility service scopes `serviceInfo.packageNames` dynamically to ONLY enabled controlled apps (uses a nonexistent sentinel when empty so zero events arrive from other apps), omits `isAccessibilityTool`, and can be disabled anytime via **Pause for payments**.
- Without the Accessibility service enabled, all Phase 1–3 features keep working unchanged.
- `allowBackup="false"` with cloud-backup and device-transfer exclusions; data leaves the phone only via manual JSON export.

## Measuring <2% Battery / Day

1. Reset battery stats: `adb shell dumpsys batterystats --reset`
2. Use your Pixel normally for 24 hours with Dojo active (compare with and without optional Accessibility enabled).
3. Check `Settings -> Battery -> Battery usage -> Dojo`.
4. Inspect wake locks & alarms: `adb shell dumpsys batterystats dev.dojo.app`

## What You Must Test on a Real Pixel

- Permission onboarding flow step by step (Usage Access, Overlay, Notifications, Battery unrestricted, optional Calendar read & Exact alarms).
- Soft keyboard focus and `imePadding()` inside `TYPE_APPLICATION_OVERLAY` when entering a custom duration, Sensei extension reason, or Shifu commitment sentence.
- Returning to a controlled app within 30s (same session, no second check-in) vs after 30s (fresh check-in).
- Phase 4 Accessibility: enable `Dojo — Screen identifier`, confirm idle polling stops when in `IDLE`, confirm opening a controlled app wakes `MonitoringService`, and verify leaving returns to `IDLE` and stops polling again.
- Screen Inspector: toggle **Record view IDs** ON, open Chat / Reels / Stories / Feed / Shorts in a controlled app, label the captured view IDs in Room, and confirm `TodayScreen` shows the detected screen label.
- **Pause for payments**: confirm tapping it calls `disableSelf()`, stops Accessibility immediately, displays the 3-step re-enable guide, and falls back smoothly to Phase 1–3 polling.
- Swiping Dojo from recents and rebooting the Pixel (`BootCompletedReceiver` restarts monitoring and reschedules daily plan + single next task reminder).
- Protecting incoming calls, dialer, emergency screen, SMS, Settings, launcher, System UI, and banking/payment apps.
- Exact alarms firing when Doze mode is active (single next task reminder reschedules the following task).

## Honest Limits (What Cannot Be Verified Here / Not Yet Built)

- **Cannot run Gradle or JUnit inside this browser/Node.js workspace**: Android SDK, JDK, and Gradle are not installed in this container, so final Gradle sync, unit test execution, Room migration verification (`MIGRATION_1_2`), and Pixel APK install must be run in Android Studio.
- **No pre-generated `gradlew` binary JAR**: Android Studio handles Gradle sync directly, or run `gradle wrapper` locally once.
- **Real-app view IDs depend on your installed app versions**: no view IDs are hard-coded; use the Screen Inspector to capture and label IDs on your Pixel and update them anytime after app updates.
- **Phases 5–7 are not implemented yet**:
  - Phase 5: app-specific drift rules (e.g., automatically nudging/leaving Reels when declared purpose was "Reply to messages").
  - Phase 6: goals & long-term coach.
  - Phase 7: talk to Sensei.
