import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDailyTotalsFromEvents,
  mergeDailyTotals,
  toDateKey,
} from './usageEventsCalculator';
import {
  buildExportBundle,
  parseAndValidateImportJson,
} from './dataExport';
import { createIdleSession, reduceSession, SHIFU_COOLDOWN_MS } from './sessionStateMachine';
import { EMERGENCY_UNLOCK_MAX_PER_DAY, SHIFU_COMMITMENT_SENTENCE } from './personaCopy';
import { ManagedAppConfig, Persona, SessionState } from './types';

test('usage events calculator pairs RESUMED/PAUSED and ignores unmatched pauses', () => {
  const base = new Date(2027, 0, 10, 10, 0, 0).getTime();
  const totals = computeDailyTotalsFromEvents(
    [
      { packageName: 'com.instagram.android', eventType: 'PAUSED', timestampMs: base }, // unmatched
      { packageName: 'com.instagram.android', eventType: 'RESUMED', timestampMs: base + 10_000 },
      { packageName: 'com.instagram.android', eventType: 'PAUSED', timestampMs: base + 130_000 }, // 2m
      { packageName: 'com.google.android.youtube', eventType: 'RESUMED', timestampMs: base + 200_000 },
      { packageName: 'com.google.android.youtube', eventType: 'SCREEN_OFF', timestampMs: base + 500_000 }, // 5m
    ],
    base + 600_000,
  );
  const ig = totals.find((t) => t.packageName === 'com.instagram.android');
  const yt = totals.find((t) => t.packageName === 'com.google.android.youtube');
  assert.equal(ig?.durationMs, 120_000);
  assert.equal(yt?.durationMs, 300_000);
  assert.equal(ig?.sessionsCount, 1);
  assert.equal(yt?.sessionsCount, 1);
});

test('usage events calculator splits sessions crossing local midnight', () => {
  const beforeMidnight = new Date(2027, 0, 10, 23, 55, 0).getTime();
  const afterMidnight = new Date(2027, 0, 11, 0, 10, 0).getTime();
  const totals = computeDailyTotalsFromEvents(
    [
      { packageName: 'com.strava', eventType: 'RESUMED', timestampMs: beforeMidnight },
      { packageName: 'com.strava', eventType: 'PAUSED', timestampMs: afterMidnight },
    ],
    afterMidnight + 1000,
  );
  const day1 = totals.find((t) => t.dateKey === toDateKey(beforeMidnight));
  const day2 = totals.find((t) => t.dateKey === toDateKey(afterMidnight));
  assert.equal(day1?.durationMs, 5 * 60_000);
  assert.equal(day2?.durationMs, 10 * 60_000);
});

test('mergeDailyTotals keeps higher computed total per day/app', () => {
  const merged = mergeDailyTotals(
    [{ dateKey: '2027-01-10', packageName: 'com.strava', durationMs: 60_000, sessionsCount: 1 }],
    [{ dateKey: '2027-01-10', packageName: 'com.strava', durationMs: 180_000, sessionsCount: 2 }],
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].durationMs, 180_000);
  assert.equal(merged[0].sessionsCount, 2);
});

test('Shifu emergency unlock requires exact sentence, 30s wait, and enforces max 2/day', () => {
  const t0 = 1_000_000;
  const igShifu: ManagedAppConfig = {
    packageName: 'com.instagram.android',
    label: 'Instagram',
    enabled: true,
    persona: Persona.SHIFU,
    purposes: ['Reply to messages'],
    usedTodayMinutes: 10,
    dailyBudgetMinutes: 30,
    category: 'Social',
  };

  let res = reduceSession(createIdleSession(t0), {
    type: 'APP_FOREGROUNDED',
    packageName: igShifu.packageName,
    appConfig: igShifu,
    nowMs: t0,
    monitoringEnabled: true,
  });
  res = reduceSession(res.snapshot, {
    type: 'SUBMIT_CHECK_IN',
    purpose: 'Reply to messages',
    durationMinutes: 1,
    nowMs: t0,
  });
  res = reduceSession(res.snapshot, { type: 'TIMER_FIRED', nowMs: t0 + 60_000 });
  assert.equal(res.snapshot.state, SessionState.COOLDOWN);
  assert.equal(res.snapshot.cooldownUntilMs, t0 + 60_000 + SHIFU_COOLDOWN_MS);

  // Reject wrong sentence
  const wrongSentence = reduceSession(res.snapshot, {
    type: 'EMERGENCY_UNLOCK',
    sentence: 'please let me in',
    countdownCompleted: true,
    unlocksToday: 0,
    nowMs: t0 + 70_000,
  });
  assert.equal(wrongSentence.snapshot.state, SessionState.COOLDOWN);
  assert.equal(wrongSentence.effects.some((e) => e.type === 'VALIDATION_ERROR'), true);

  // Reject before 30s wait finishes
  const noWait = reduceSession(res.snapshot, {
    type: 'EMERGENCY_UNLOCK',
    sentence: SHIFU_COMMITMENT_SENTENCE,
    countdownCompleted: false,
    unlocksToday: 0,
    nowMs: t0 + 70_000,
  });
  assert.equal(noWait.snapshot.state, SessionState.COOLDOWN);

  // Reject when 2/day already used
  const limitReached = reduceSession(res.snapshot, {
    type: 'EMERGENCY_UNLOCK',
    sentence: SHIFU_COMMITMENT_SENTENCE,
    countdownCompleted: true,
    unlocksToday: EMERGENCY_UNLOCK_MAX_PER_DAY,
    nowMs: t0 + 100_000,
  });
  assert.equal(limitReached.snapshot.state, SessionState.COOLDOWN);

  // Accept valid unlock
  const ok = reduceSession(res.snapshot, {
    type: 'EMERGENCY_UNLOCK',
    sentence: SHIFU_COMMITMENT_SENTENCE,
    countdownCompleted: true,
    unlocksToday: 1,
    nowMs: t0 + 100_000,
  });
  assert.equal(ok.snapshot.state, SessionState.IDLE);
  assert.equal(ok.effects.some((e) => e.type === 'RECORD_EMERGENCY_UNLOCK'), true);
});

test('Shifu blocks immediately into cooldown when daily budget is exceeded', () => {
  const t0 = 2_000_000;
  const overBudget: ManagedAppConfig = {
    packageName: 'com.instagram.android',
    label: 'Instagram',
    enabled: true,
    persona: Persona.SHIFU,
    purposes: ['Reply to messages'],
    usedTodayMinutes: 35,
    dailyBudgetMinutes: 30,
    category: 'Social',
  };
  const res = reduceSession(createIdleSession(t0), {
    type: 'APP_FOREGROUNDED',
    packageName: overBudget.packageName,
    appConfig: overBudget,
    nowMs: t0,
    monitoringEnabled: true,
  });
  assert.equal(res.snapshot.state, SessionState.COOLDOWN);
  assert.equal(res.effects.some((e) => e.type === 'GO_HOME'), true);
});

test('JSON export/import validates schema version and rejects corrupt files', () => {
  const bundle = buildExportBundle({
    nowMs: 123456,
    managedApps: [],
    dailyScreenTime: [],
    sessionHistory: [],
    emergencyUnlocks: [],
    monitoringEnabled: true,
    tasks: [],
    focusBlocks: [],
  });
  const ok = parseAndValidateImportJson(JSON.stringify(bundle));
  assert.equal(ok.ok, true);

  const badJson = parseAndValidateImportJson('{not json');
  assert.equal(badJson.ok, false);

  const badVersion = parseAndValidateImportJson(JSON.stringify({ schemaVersion: 99 }));
  assert.equal(badVersion.ok, false);
});
