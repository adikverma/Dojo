import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createIdleSession,
  deserializeSession,
  GRACE_PERIOD_MS,
  reduceSession,
  serializeSession,
  SHIFU_COOLDOWN_MS,
  WARNING_LEAD_MS,
} from './sessionStateMachine';
import { isAllowListed } from './allowList';
import { ManagedAppConfig, Persona, SessionState } from './types';

const instagramSensei: ManagedAppConfig = {
  packageName: 'com.instagram.android',
  label: 'Instagram',
  enabled: true,
  persona: Persona.SENSEI,
  purposes: ['Reply to messages', 'Post', 'Check stories', 'Look something up', 'Just browsing'],
  usedTodayMinutes: 14,
  dailyBudgetMinutes: null,
  category: 'Social',
};

const youtubeSenpai: ManagedAppConfig = {
  packageName: 'com.google.android.youtube',
  label: 'YouTube',
  enabled: true,
  persona: Persona.SENPAI,
  purposes: ['Specific video', 'Learn', 'Music or podcast', 'Browsing'],
  usedTodayMinutes: 22,
  dailyBudgetMinutes: null,
  category: 'Video',
};

const stravaShifu: ManagedAppConfig = {
  packageName: 'com.strava',
  label: 'Strava',
  enabled: true,
  persona: Persona.SHIFU,
  purposes: ['My activity', 'Upload', 'Friends', 'Browsing'],
  usedTodayMinutes: 8,
  dailyBudgetMinutes: null,
  category: 'Fitness',
};

test('fixed allow list always permits core, emergency, SMS, settings, launcher, banking, and Dojo', () => {
  assert.equal(isAllowListed('dev.dojo.app'), true);
  assert.equal(isAllowListed('com.google.android.dialer'), true);
  assert.equal(isAllowListed('com.android.emergency'), true);
  assert.equal(isAllowListed('com.google.android.apps.messaging'), true);
  assert.equal(isAllowListed('com.android.settings'), true);
  assert.equal(isAllowListed('com.google.android.apps.nexuslauncher'), true);
  assert.equal(isAllowListed('com.android.systemui'), true);
  assert.equal(isAllowListed('com.google.android.apps.walletnfcrel'), true);
  assert.equal(isAllowListed('com.monzo.android'), true);
  assert.equal(isAllowListed(null), true);
  assert.equal(isAllowListed(''), true);
  assert.equal(isAllowListed('com.instagram.android'), false);
});

test('full Sensei flow: IDLE -> ASKING -> ACTIVE -> WARNING -> EXPIRED -> one extension -> ACTIVE', () => {
  const t0 = 1_000_000;
  let res = reduceSession(createIdleSession(t0), {
    type: 'APP_FOREGROUNDED',
    packageName: instagramSensei.packageName,
    appConfig: instagramSensei,
    nowMs: t0,
    monitoringEnabled: true,
  });
  assert.equal(res.snapshot.state, SessionState.ASKING);
  assert.equal(res.effects.some((e) => e.type === 'SHOW_CHECK_IN'), true);

  // Submit 5 minutes
  res = reduceSession(res.snapshot, {
    type: 'SUBMIT_CHECK_IN',
    purpose: 'Reply to messages',
    durationMinutes: 5,
    nowMs: t0 + 1_000,
  });
  assert.equal(res.snapshot.state, SessionState.ACTIVE);
  assert.equal(res.nextWakeDelayMs, 5 * 60_000 - WARNING_LEAD_MS);

  // Warning fires at 4:00 elapsed (1:00 left)
  const tWarn = t0 + 1_000 + 4 * 60_000;
  res = reduceSession(res.snapshot, { type: 'TIMER_FIRED', nowMs: tWarn });
  assert.equal(res.snapshot.state, SessionState.WARNING);
  assert.equal(res.effects.some((e) => e.type === 'SHOW_WARNING_BANNER'), true);
  assert.equal(res.nextWakeDelayMs, WARNING_LEAD_MS);

  // Expire fires at 5:00 elapsed
  const tExpire = t0 + 1_000 + 5 * 60_000;
  res = reduceSession(res.snapshot, { type: 'TIMER_FIRED', nowMs: tExpire });
  assert.equal(res.snapshot.state, SessionState.EXPIRED);
  assert.equal(res.effects.some((e) => e.type === 'GO_HOME'), true);
  assert.equal(res.effects.some((e) => e.type === 'SHOW_FIRM_EXPIRY_OVERLAY'), true);

  // Rejects extension with empty reason or > 5 minutes
  const badReason = reduceSession(res.snapshot, {
    type: 'REQUEST_EXTENSION',
    additionalMinutes: 3,
    reason: '  ',
    nowMs: tExpire + 500,
  });
  assert.equal(badReason.snapshot.state, SessionState.EXPIRED);
  assert.equal(badReason.effects.some((e) => e.type === 'VALIDATION_ERROR'), true);

  const tooLong = reduceSession(res.snapshot, {
    type: 'REQUEST_EXTENSION',
    additionalMinutes: 6,
    reason: 'Finishing message',
    nowMs: tExpire + 500,
  });
  assert.equal(tooLong.snapshot.state, SessionState.EXPIRED);
  assert.equal(tooLong.effects.some((e) => e.type === 'VALIDATION_ERROR'), true);

  // Accepts one valid extension (<= 5 min with reason)
  res = reduceSession(res.snapshot, {
    type: 'REQUEST_EXTENSION',
    additionalMinutes: 3,
    reason: 'Finishing reply to Alex',
    nowMs: tExpire + 500,
  });
  assert.equal(res.snapshot.state, SessionState.ACTIVE);
  assert.equal(res.snapshot.extensionUsed, true);

  // Second expiry forbids another extension
  const tExpire2 = tExpire + 500 + 3 * 60_000;
  res = reduceSession(res.snapshot, { type: 'TIMER_FIRED', nowMs: tExpire2 });
  assert.equal(res.snapshot.state, SessionState.EXPIRED);
  const secondExt = reduceSession(res.snapshot, {
    type: 'REQUEST_EXTENSION',
    additionalMinutes: 2,
    reason: 'Just one more',
    nowMs: tExpire2 + 100,
  });
  assert.equal(secondExt.snapshot.state, SessionState.EXPIRED);
  assert.equal(secondExt.effects.some((e) => e.type === 'VALIDATION_ERROR'), true);
});

test('leaving for under 30 seconds continues the same session without re-asking', () => {
  const t0 = 5_000_000;
  let res = reduceSession(createIdleSession(t0), {
    type: 'APP_FOREGROUNDED',
    packageName: youtubeSenpai.packageName,
    appConfig: youtubeSenpai,
    nowMs: t0,
    monitoringEnabled: true,
  });
  res = reduceSession(res.snapshot, {
    type: 'SUBMIT_CHECK_IN',
    purpose: 'Learn',
    durationMinutes: 10,
    nowMs: t0,
  });
  res = reduceSession(res.snapshot, {
    type: 'APP_BACKGROUNDED',
    packageName: youtubeSenpai.packageName,
    nowMs: t0 + 10_000,
  });
  // Return 15s later (<30s)
  res = reduceSession(res.snapshot, {
    type: 'APP_FOREGROUNDED',
    packageName: youtubeSenpai.packageName,
    appConfig: youtubeSenpai,
    nowMs: t0 + 25_000,
    monitoringEnabled: true,
  });
  assert.equal(res.snapshot.state, SessionState.ACTIVE);
  assert.equal(res.snapshot.purpose, 'Learn');
  assert.equal(res.effects.some((e) => e.type === 'SHOW_CHECK_IN'), false);
});

test('leaving for 30 seconds or longer starts a fresh check-in', () => {
  const t0 = 5_000_000;
  let res = reduceSession(createIdleSession(t0), {
    type: 'APP_FOREGROUNDED',
    packageName: youtubeSenpai.packageName,
    appConfig: youtubeSenpai,
    nowMs: t0,
    monitoringEnabled: true,
  });
  res = reduceSession(res.snapshot, {
    type: 'SUBMIT_CHECK_IN',
    purpose: 'Learn',
    durationMinutes: 10,
    nowMs: t0,
  });
  res = reduceSession(res.snapshot, {
    type: 'APP_BACKGROUNDED',
    packageName: youtubeSenpai.packageName,
    nowMs: t0 + 10_000,
  });
  // Return 31s later (>=30s)
  res = reduceSession(res.snapshot, {
    type: 'APP_FOREGROUNDED',
    packageName: youtubeSenpai.packageName,
    appConfig: youtubeSenpai,
    nowMs: t0 + 10_000 + GRACE_PERIOD_MS,
    monitoringEnabled: true,
  });
  assert.equal(res.snapshot.state, SessionState.ASKING);
  assert.equal(res.effects.some((e) => e.type === 'SHOW_CHECK_IN'), true);
});

test('Senpai expiry shows gentle banner and notification without sending Home', () => {
  const t0 = 2_000_000;
  let res = reduceSession(createIdleSession(t0), {
    type: 'APP_FOREGROUNDED',
    packageName: youtubeSenpai.packageName,
    appConfig: youtubeSenpai,
    nowMs: t0,
    monitoringEnabled: true,
  });
  res = reduceSession(res.snapshot, {
    type: 'SUBMIT_CHECK_IN',
    purpose: 'Specific video',
    durationMinutes: 2,
    nowMs: t0,
  });
  res = reduceSession(res.snapshot, { type: 'TIMER_FIRED', nowMs: t0 + 2 * 60_000 });
  assert.equal(res.snapshot.state, SessionState.EXPIRED);
  assert.equal(res.effects.some((e) => e.type === 'SHOW_GENTLE_EXPIRY'), true);
  assert.equal(res.effects.some((e) => e.type === 'POST_NOTIFICATION'), true);
  assert.equal(res.effects.some((e) => e.type === 'GO_HOME'), false);
});

test('Shifu cooldown transition ready for Phase 2 and survives restart', () => {
  const t0 = 3_000_000;
  let res = reduceSession(createIdleSession(t0), {
    type: 'APP_FOREGROUNDED',
    packageName: stravaShifu.packageName,
    appConfig: stravaShifu,
    nowMs: t0,
    monitoringEnabled: true,
  });
  res = reduceSession(res.snapshot, {
    type: 'SUBMIT_CHECK_IN',
    purpose: 'Upload',
    durationMinutes: 1,
    nowMs: t0,
  });
  // Directly expiring skips to COOLDOWN for Shifu
  res = reduceSession(res.snapshot, { type: 'TIMER_FIRED', nowMs: t0 + 60_000 });
  assert.equal(res.snapshot.state, SessionState.COOLDOWN);
  assert.equal(res.effects.some((e) => e.type === 'GO_HOME'), true);

  const persisted = deserializeSession(serializeSession(res.snapshot));
  const resumed = reduceSession(persisted, {
    type: 'RESUME_AFTER_RESTART',
    foregroundPackage: stravaShifu.packageName,
    nowMs: t0 + 120_000,
  });
  assert.equal(resumed.snapshot.state, SessionState.COOLDOWN);
  assert.equal(resumed.nextWakeDelayMs, SHIFU_COOLDOWN_MS - 60_000);
});

test('Never mind takes user Home and resets to IDLE', () => {
  const t0 = 4_000_000;
  let res = reduceSession(createIdleSession(t0), {
    type: 'APP_FOREGROUNDED',
    packageName: instagramSensei.packageName,
    appConfig: instagramSensei,
    nowMs: t0,
    monitoringEnabled: true,
  });
  res = reduceSession(res.snapshot, { type: 'NEVER_MIND', nowMs: t0 + 500 });
  assert.equal(res.snapshot.state, SessionState.IDLE);
  assert.equal(res.effects.some((e) => e.type === 'GO_HOME'), true);
  assert.equal(res.effects.some((e) => e.type === 'HIDE_OVERLAY'), true);
});
