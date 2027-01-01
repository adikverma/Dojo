export interface AndroidProjectFile {
  path: string;
  group: 'Build & Manifest' | 'Domain & Tests' | 'Data & Workers' | 'Monitoring Service' | 'Compose UI';
  purpose: string;
  language: 'kotlin' | 'xml' | 'toml' | 'gradle' | 'proguard' | 'markdown';
  content: string;
}

export const BUILD_AND_MANIFEST_FILES: AndroidProjectFile[] = [
  {
    path: 'README.md',
    group: 'Build & Manifest',
    purpose: 'How to open, run unit tests, inspect merged manifest, and sideload onto Pixel.',
    language: 'markdown',
    content: `# Dojo — Native Android (Phases 1–3)

Personal, offline-first discipline coach built with Kotlin, Jetpack Compose, Material 3, Room, DataStore, WorkManager, and AlarmManager.

## Requirements
- Android Studio (latest stable) with JDK 17
- Google Pixel running Android 14+ (\`minSdk = 34\`, \`targetSdk = 35\`)

## Quick Start
1. Open this folder in Android Studio.
2. Sync Gradle (offline-only app at runtime; Gradle downloads libraries only at build time).
3. Run unit tests:
   \`\`\`bash
   ./gradlew :app:testDebugUnitTest
   \`\`\`
4. Verify zero \`INTERNET\` and zero \`WRITE_CALENDAR\` permissions in the merged manifest:
   \`\`\`bash
   ./gradlew :app:processDebugManifest
   grep -iE "INTERNET|WRITE_CALENDAR" app/build/intermediates/merged_manifests/debug/processDebugManifest/AndroidManifest.xml || echo "OK: no INTERNET or WRITE_CALENDAR"
   \`\`\`
5. Install on your Pixel via USB debugging:
   \`\`\`bash
   ./gradlew :app:installDebug
   \`\`\`

## Measuring <2% Battery / Day
1. Reset batterystats once: \`adb shell dumpsys batterystats --reset\`
2. Use your Pixel normally for 24 hours with Dojo active.
3. Inspect: \`Settings -> Battery -> Battery usage -> Dojo\`
4. Inspect wake locks and alarms: \`adb shell dumpsys batterystats dev.dojo.app\`

## Hard Rules Honored (Phases 1–3)
- No \`INTERNET\` permission (\`tools:node="remove"\`).
- Read-only Google Calendar access via \`CalendarContract.Instances\` (zero \`WRITE_CALENDAR\`).
- Schedules only the single next upcoming exact-alarm task reminder.
- No \`QUERY_ALL_PACKAGES\` — uses launcher-intent \`<queries>\`.
- \`allowBackup="false"\` and device-transfer exclusions enabled.
- \`foregroundServiceType="specialUse"\` with required \`PROPERTY_SPECIAL_USE_FGS_SUBTYPE\`.
- Fixed allow list protects dialer, calls, emergency, SMS, Settings, launcher, System UI, payments/banking, and Dojo.
- Fails open on any unknown package or error.
`,
  },
  {
    path: 'settings.gradle.kts',
    group: 'Build & Manifest',
    purpose: 'Root Gradle settings for single-module Dojo project.',
    language: 'gradle',
    content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "Dojo"
include(":app")
`,
  },
  {
    path: 'gradle.properties',
    group: 'Build & Manifest',
    purpose: 'Standard AndroidX and Kotlin Gradle flags.',
    language: 'gradle',
    content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
  },
  {
    path: 'gradle/libs.versions.toml',
    group: 'Build & Manifest',
    purpose: 'Version catalog pinning mainstream stable Jetpack and Kotlin libraries.',
    language: 'toml',
    content: `[versions]
agp = "8.7.3"
kotlin = "2.0.21"
ksp = "2.0.21-1.0.28"
coreKtx = "1.15.0"
lifecycle = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.12.01"
room = "2.6.1"
datastore = "1.1.1"
work = "2.10.0"
coroutines = "1.9.0"
junit = "4.13.2"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-runtime-compose = { group = "androidx.lifecycle", name = "lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-lifecycle-service = { group = "androidx.lifecycle", name = "lifecycle-service", version.ref = "lifecycle" }
androidx-savedstate-ktx = { group = "androidx.savedstate", name = "savedstate-ktx", version = "1.2.1" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }

androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-compose-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-compose-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-compose-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-compose-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-compose-material-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended" }

androidx-room-runtime = { group = "androidx.room", name = "room-runtime", version.ref = "room" }
androidx-room-ktx = { group = "androidx.room", name = "room-ktx", version.ref = "room" }
androidx-room-compiler = { group = "androidx.room", name = "room-compiler", version.ref = "room" }

androidx-datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }
androidx-work-runtime-ktx = { group = "androidx.work", name = "work-runtime-ktx", version.ref = "work" }
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }
kotlinx-coroutines-test = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-test", version.ref = "coroutines" }
junit = { group = "junit", name = "junit", version.ref = "junit" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
ksp = { id = "com.google.devtools.ksp", version.ref = "ksp" }
`,
  },
  {
    path: 'build.gradle.kts',
    group: 'Build & Manifest',
    purpose: 'Top-level Gradle build file declaring plugins without applying them.',
    language: 'gradle',
    content: `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.ksp) apply false
}
`,
  },
  {
    path: 'app/build.gradle.kts',
    group: 'Build & Manifest',
    purpose: 'Single-module app build config: minSdk 34, targetSdk 35, Compose, Room, DataStore, WorkManager.',
    language: 'gradle',
    content: `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.ksp)
}

android {
    namespace = "dev.dojo.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "dev.dojo.app"
        minSdk = 34
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0-phase1"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.service)
    implementation(libs.androidx.savedstate.ktx)
    implementation(libs.androidx.activity.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)

    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    ksp(libs.androidx.room.compiler)

    implementation(libs.androidx.datastore.preferences)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.kotlinx.coroutines.android)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
`,
  },
  {
    path: 'app/proguard-rules.pro',
    group: 'Build & Manifest',
    purpose: 'Basic ProGuard keep rules for Room entities.',
    language: 'proguard',
    content: `# Keep Room schema entities and DAO implementations
-keep class dev.dojo.app.data.db.** { *; }
`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    group: 'Build & Manifest',
    purpose: 'Offline-enforced manifest removing INTERNET, declaring specialUse FGS subtype, launcher queries, and backup exclusions.',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Hard Rule #2: Fully offline. Explicitly strip INTERNET even if a library merges it. -->
    <uses-permission
        android:name="android.permission.INTERNET"
        tools:node="remove" />

    <!-- Phase 1 permissions -->
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />

    <!-- Phase 3 permissions (strictly read-only Calendar, exact alarm for next reminder) -->
    <uses-permission android:name="android.permission.READ_CALENDAR" />
    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />

    <!-- List launchable user apps without QUERY_ALL_PACKAGES -->
    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>

    <application
        android:name=".DojoApplication"
        android:allowBackup="false"
        android:dataExtractionRules="@xml/data_extraction_rules"
        android:fullBackupContent="@xml/backup_rules"
        android:icon="@android:drawable/ic_menu_compass"
        android:label="@string/app_name"
        android:roundIcon="@android:drawable/ic_menu_compass"
        android:supportsRtl="true"
        android:theme="@style/Theme.Dojo">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- Android 14+ specialUse foreground service with required subtype property -->
        <service
            android:name=".service.MonitoringService"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Local offline app-usage check-in monitor active only while screen is on and unlocked." />
        </service>

        <receiver
            android:name=".service.BootCompletedReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.LOCKED_BOOT_COMPLETED" />
            </intent-filter>
        </receiver>

        <!-- Phase 3 exact-alarm task reminder & daily plan receivers -->
        <receiver
            android:name=".service.ReminderReceiver"
            android:exported="false" />

        <receiver
            android:name=".service.DailyPlanReceiver"
            android:exported="false" />
    </application>
</manifest>
`,
  },
  {
    path: 'app/src/main/res/xml/backup_rules.xml',
    group: 'Build & Manifest',
    purpose: 'Excludes all app-private data from Auto Backup.',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
    <exclude domain="root" path="." />
    <exclude domain="file" path="." />
    <exclude domain="database" path="." />
    <exclude domain="sharedpref" path="." />
</full-backup-content>
`,
  },
  {
    path: 'app/src/main/res/xml/data_extraction_rules.xml',
    group: 'Build & Manifest',
    purpose: 'Excludes all Dojo data from cloud backup and device-to-device transfer.',
    language: 'xml',
    content: `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup disableIfNoEncryptionCapabilities="true">
        <exclude domain="root" path="." />
        <exclude domain="file" path="." />
        <exclude domain="database" path="." />
        <exclude domain="sharedpref" path="." />
    </cloud-backup>
    <device-transfer>
        <exclude domain="root" path="." />
        <exclude domain="file" path="." />
        <exclude domain="database" path="." />
        <exclude domain="sharedpref" path="." />
    </device-transfer>
</data-extraction-rules>
`,
  },
  {
    path: 'app/src/main/res/values/strings.xml',
    group: 'Build & Manifest',
    purpose: 'App name and notification channel labels.',
    language: 'xml',
    content: `<resources>
    <string name="app_name">Dojo</string>
    <string name="fgs_channel_name">Dojo monitoring</string>
    <string name="fgs_channel_desc">Shows while Dojo is checking foreground apps with the screen unlocked.</string>
    <string name="nudge_channel_name">Dojo session nudges</string>
    <string name="nudge_channel_desc">60-second warnings and Senpai gentle time-up reminders.</string>
</resources>
`,
  },
  {
    path: 'app/src/main/res/values/themes.xml',
    group: 'Build & Manifest',
    purpose: 'Base Material 3 edge-to-edge host theme.',
    language: 'xml',
    content: `<resources>
    <style name="Theme.Dojo" parent="android:Theme.Material.Light.NoActionBar">
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
        <item name="android:windowLightStatusBar">true</item>
    </style>
</resources>
`,
  },
];
