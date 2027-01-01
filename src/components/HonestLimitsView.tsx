export function HonestLimitsView() {
  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#171917] sm:text-3xl">
          Honest scope and verification status
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-[#585D59]">
          No fake claims, no simulated compiler output. Here is exactly what is built and verified here for Phases
          1–3, what could not be compiled in this browser container, and what remains for Phases 4–7.
        </p>
      </div>

      <section className="rounded-xl border border-[#E2E4DF] bg-white p-6">
        <h2 className="text-base font-semibold text-[#171917]">
          What I could not run or verify in this environment
        </h2>
        <div className="mt-4 divide-y divide-[#EEEEEA] text-sm">
          <div className="py-3.5 first:pt-0">
            <div className="font-medium text-[#171917]">No JDK, Gradle, Kotlin compiler, or Android SDK installed</div>
            <p className="mt-1 text-[#585D59] leading-relaxed">
              This container is a web runtime only. I could not run <code className="font-mono text-xs">./gradlew assembleDebug</code>,{' '}
              <code className="font-mono text-xs">./gradlew :app:testDebugUnitTest</code>, or inspect the merged manifest directly.
              Open the downloaded ZIP in Android Studio to compile, run the included JUnit tests, and verify the merged manifest has zero{' '}
              <code className="font-mono text-xs">INTERNET</code> and zero <code className="font-mono text-xs">WRITE_CALENDAR</code> permissions.
            </p>
          </div>
          <div className="py-3.5">
            <div className="font-medium text-[#171917]">No live Google Pixel or Android 14+ OS permissions</div>
            <p className="mt-1 text-[#585D59] leading-relaxed">
              Real <code className="font-mono text-xs">UsageStatsManager.queryEvents</code> resume/pause accuracy,{' '}
              <code className="font-mono text-xs">CalendarContract.Instances</code> offline reads,{' '}
              <code className="font-mono text-xs">AlarmManager.setExactAndAllowWhileIdle</code> survival across reboot,{' '}
              <code className="font-mono text-xs">TYPE_APPLICATION_OVERLAY</code> soft-keyboard input,{' '}
              <code className="font-mono text-xs">specialUse</code> foreground service survival, SAF round-trip, and battery draw under 2%/day must be tested on your real Pixel.
            </p>
          </div>
          <div className="py-3.5 last:pb-0">
            <div className="font-medium text-[#171917]">Wiring Phase 2 &amp; 3 Kotlin modules into MainActivity &amp; Room migration</div>
            <p className="mt-1 text-[#585D59] leading-relaxed">
              The exported Android ZIP includes the standalone Phase 2 &amp; 3 Kotlin files (<code className="font-mono text-xs">UsageEventsScreenTimeCalculator.kt</code>,{' '}
              <code className="font-mono text-xs">Phase2Entities.kt</code>, <code className="font-mono text-xs">Phase3Entities.kt</code>,{' '}
              <code className="font-mono text-xs">CalendarReader.kt</code>, <code className="font-mono text-xs">TodayPlanner.kt</code>,{' '}
              <code className="font-mono text-xs">TaskReminderScheduler.kt</code>, <code className="font-mono text-xs">DataExportManager.kt</code>,{' '}
              <code className="font-mono text-xs">ShifuCooldownOverlayContent.kt</code>, and <code className="font-mono text-xs">HistoryScreen.kt</code>) with JUnit 4 tests.
              Once your initial Pixel build compiles cleanly, register the new Room entities in <code className="font-mono text-xs">DojoDatabase</code> (bump schema version to 3),
              call <code className="font-mono text-xs">TodayPlanner.nextReminder(...)</code> inside <code className="font-mono text-xs">BootCompletedReceiver.kt</code>,
              and wire <code className="font-mono text-xs">HistoryScreen</code>, Tasks/Focus screens, and SAF launchers in <code className="font-mono text-xs">MainActivity.kt</code>.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-[#E2E4DF] bg-white p-6">
        <h2 className="text-base font-semibold text-[#171917]">
          What is built and tested right now (Phases 1–3)
        </h2>
        <ul className="mt-4 space-y-2.5 text-sm text-[#585D59] leading-relaxed">
          <li>Complete single-module Android project bundle (<code className="font-mono text-xs">minSdk 34</code>, <code className="font-mono text-xs">targetSdk 35</code>, Kotlin, Jetpack Compose, Material 3, Room, DataStore, WorkManager, AlarmManager) downloadable as a ZIP.</li>
          <li>Offline-enforced manifest stripping <code className="font-mono text-xs">INTERNET</code> (<code className="font-mono text-xs">tools:node="remove"</code>), zero <code className="font-mono text-xs">WRITE_CALENDAR</code>, zero <code className="font-mono text-xs">QUERY_ALL_PACKAGES</code>, <code className="font-mono text-xs">allowBackup="false"</code>, and <code className="font-mono text-xs">PROPERTY_SPECIAL_USE_FGS_SUBTYPE</code>.</li>
          <li>Pure state machine (<code className="font-mono text-xs">IDLE → ASKING → ACTIVE → WARNING → EXPIRED → COOLDOWN</code>), <code className="font-mono text-xs">ACTIVITY_RESUMED/PAUSED</code> screen-time calculator, and Phase 3 planner (midnight-wrapping focus windows, Shifu escalation, free gaps, next-task rules, single next reminder) in both Kotlin (JUnit 4) and TypeScript (<code className="font-mono text-xs">node:test</code>).</li>
          <li>Shifu (Strict) 15-minute cooldown with exact commitment sentence check, 30-second countdown, max 2 emergency unlocks per day, and full audit logging.</li>
          <li>Tasks with title, notes, deadline, priority, estimate, repeat, and reminder lead time; read-only Calendar timeline with free gaps; suggested next task; morning plan (&ldquo;Sensei&rsquo;s plan for today&rdquo;) and evening review notifications; v3 JSON export/import (backward-compatible with v2).</li>
        </ul>
      </section>

      <section className="rounded-xl border border-[#E2E4DF] bg-white p-6">
        <h2 className="text-base font-semibold text-[#171917]">Remaining roadmap (Phases 4–7)</h2>
        <div className="mt-4 divide-y divide-[#EEEEEA] text-sm">
          {[
            ['Phase 4', 'Optional Accessibility service for screen-level detection (Reels/Shorts/feeds). App continues to work fully without it.'],
            ['Phase 5', 'App-specific drift rules (e.g., opened Instagram to reply to messages, drifted into Reels).'],
            ['Phase 6', 'Personal goals and weekly coach reflections.'],
            ['Phase 7', 'Talk to Sensei local/private check-in journal.'],
          ].map(([phase, desc]) => (
            <div key={phase} className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[90px_minmax(0,1fr)] first:pt-0 last:pb-0">
              <span className="font-medium text-[#171917] tabular-nums">{phase}</span>
              <span className="text-[#585D59] leading-relaxed">{desc}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
