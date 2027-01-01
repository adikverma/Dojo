import { isAllowListed } from './allowList';
import {
  cooldownPrompt,
  EMERGENCY_UNLOCK_MAX_PER_DAY,
  expiredPrompt,
  formatDurationMs,
  SHIFU_COMMITMENT_SENTENCE,
  warningPrompt,
} from './personaCopy';
import {
  Persona,
  SessionEffect,
  SessionEvent,
  SessionSnapshot,
  SessionState,
  TransitionResult,
} from './types';

export const GRACE_PERIOD_MS = 30_000;
export const WARNING_LEAD_MS = 60_000;
export const MAX_EXTENSION_MINUTES = 5;
export const SHIFU_COOLDOWN_MS = 15 * 60_000;
export const MIN_DURATION_MINUTES = 1;
export const MAX_CUSTOM_DURATION_MINUTES = 180;

export function createIdleSession(nowMs = 0): SessionSnapshot {
  return {
    state: SessionState.IDLE,
    packageName: null,
    appLabel: null,
    persona: null,
    purpose: null,
    startedAtMs: null,
    allocatedMinutes: null,
    warningAtMs: null,
    expiresAtMs: null,
    cooldownUntilMs: null,
    leftForegroundAtMs: null,
    extensionUsed: false,
    extensionReason: null,
    extensionMinutes: 0,
    lastUpdatedAtMs: nowMs,
  };
}

function buildRecordUsageEffect(snapshot: SessionSnapshot, endAtMs: number): SessionEffect | null {
  if (!snapshot.packageName || snapshot.startedAtMs === null || endAtMs <= snapshot.startedAtMs) {
    return null;
  }
  const durationMs = endAtMs - snapshot.startedAtMs;
  const allocated = snapshot.allocatedMinutes ?? 0;
  const plannedBase = Math.max(1, allocated - snapshot.extensionMinutes);
  const actualMinutes = Math.max(1, Math.round(durationMs / 60_000));
  const outcome: 'KEPT' | 'OVERRUN' =
    snapshot.state === SessionState.EXPIRED ||
    snapshot.state === SessionState.COOLDOWN ||
    snapshot.extensionUsed ||
    actualMinutes > plannedBase
      ? 'OVERRUN'
      : 'KEPT';

  return {
    type: 'RECORD_USAGE',
    packageName: snapshot.packageName,
    appLabel: snapshot.appLabel ?? snapshot.packageName,
    persona: snapshot.persona ?? Persona.SENSEI,
    durationMs,
    plannedMinutes: plannedBase,
    extensionMinutes: snapshot.extensionMinutes,
    extensionReason: snapshot.extensionReason,
    outcome,
    startedAtMs: snapshot.startedAtMs,
    endedAtMs: endAtMs,
    purpose: snapshot.purpose,
  };
}

function computeNextWake(snapshot: SessionSnapshot, nowMs: number): number | null {
  if (snapshot.state === SessionState.ACTIVE && snapshot.warningAtMs !== null) {
    return Math.max(0, snapshot.warningAtMs - nowMs);
  }
  if (
    (snapshot.state === SessionState.ACTIVE || snapshot.state === SessionState.WARNING) &&
    snapshot.expiresAtMs !== null
  ) {
    return Math.max(0, snapshot.expiresAtMs - nowMs);
  }
  if (snapshot.state === SessionState.COOLDOWN && snapshot.cooldownUntilMs !== null) {
    return Math.max(0, snapshot.cooldownUntilMs - nowMs);
  }
  return null;
}

function finishResult(
  snapshot: SessionSnapshot,
  effects: SessionEffect[],
  nowMs: number,
): TransitionResult {
  return {
    snapshot: { ...snapshot, lastUpdatedAtMs: nowMs },
    effects,
    nextWakeDelayMs: computeNextWake(snapshot, nowMs),
  };
}

function buildActiveOrWarning(
  base: SessionSnapshot,
  expiresAtMs: number,
  nowMs: number,
): { snapshot: SessionSnapshot; effects: SessionEffect[] } {
  const remainingMs = expiresAtMs - nowMs;
  const persona = base.persona ?? Persona.SENSEI;
  const appLabel = base.appLabel ?? base.packageName ?? 'app';

  if (remainingMs <= 0) {
    if (persona === Persona.SHIFU) {
      const cooldownUntilMs = nowMs + SHIFU_COOLDOWN_MS;
      const recorded = buildRecordUsageEffect(
        { ...base, state: SessionState.COOLDOWN },
        nowMs,
      );
      return {
        snapshot: {
          ...base,
          state: SessionState.COOLDOWN,
          expiresAtMs,
          cooldownUntilMs,
          warningAtMs: null,
        },
        effects: [
          ...(recorded ? [recorded] : []),
          {
            type: 'SHOW_COOLDOWN_OVERLAY',
            message: expiredPrompt(persona, appLabel, base.allocatedMinutes ?? 0),
            remainingMs: SHIFU_COOLDOWN_MS,
          },
          { type: 'GO_HOME' },
          { type: 'SCHEDULE_TIMER', delayMs: SHIFU_COOLDOWN_MS, reason: 'COOLDOWN_END' },
        ],
      };
    }
    const expiredMessage = expiredPrompt(persona, appLabel, base.allocatedMinutes ?? 0);
    return {
      snapshot: {
        ...base,
        state: SessionState.EXPIRED,
        expiresAtMs,
        warningAtMs: null,
      },
      effects:
        persona === Persona.SENPAI
          ? [
              { type: 'SHOW_GENTLE_EXPIRY', message: expiredMessage },
              { type: 'POST_NOTIFICATION', title: `${appLabel} — time's up`, body: expiredMessage },
              { type: 'CANCEL_TIMER' },
            ]
          : [
              {
                type: 'SHOW_FIRM_EXPIRY_OVERLAY',
                message: expiredMessage,
                canExtend: !base.extensionUsed,
              },
              { type: 'GO_HOME' },
              { type: 'CANCEL_TIMER' },
            ],
    };
  }

  if (remainingMs <= WARNING_LEAD_MS) {
    const msg = warningPrompt(persona);
    return {
      snapshot: {
        ...base,
        state: SessionState.WARNING,
        warningAtMs: null,
        expiresAtMs,
      },
      effects: [
        { type: 'HIDE_OVERLAY' },
        { type: 'SHOW_WARNING_BANNER', message: msg, persona },
        { type: 'POST_NOTIFICATION', title: `${appLabel} — 1 min left`, body: msg },
        { type: 'SCHEDULE_TIMER', delayMs: remainingMs, reason: 'EXPIRE' },
      ],
    };
  }

  const warningAtMs = expiresAtMs - WARNING_LEAD_MS;
  return {
    snapshot: {
      ...base,
      state: SessionState.ACTIVE,
      warningAtMs,
      expiresAtMs,
    },
    effects: [
      { type: 'HIDE_OVERLAY' },
      { type: 'SCHEDULE_TIMER', delayMs: warningAtMs - nowMs, reason: 'WARNING' },
    ],
  };
}

/**
 * Pure state machine with zero Android / DOM / Date.now dependencies.
 * Matches app/src/main/java/dev/dojo/app/domain/session/SessionStateMachine.kt.
 */
export function reduceSession(current: SessionSnapshot, event: SessionEvent): TransitionResult {
  switch (event.type) {
    case 'STOP_MONITORING': {
      const effects: SessionEffect[] = [{ type: 'HIDE_OVERLAY' }, { type: 'CANCEL_TIMER' }];
      const recorded = buildRecordUsageEffect(current, event.nowMs);
      if (recorded) effects.push(recorded);
      return finishResult(createIdleSession(event.nowMs), effects, event.nowMs);
    }

    case 'SCREEN_OFF': {
      if (current.state === SessionState.IDLE) {
        return finishResult(current, [{ type: 'CANCEL_TIMER' }], event.nowMs);
      }
      return finishResult(
        {
          ...current,
          leftForegroundAtMs: current.leftForegroundAtMs ?? event.nowMs,
        },
        [{ type: 'HIDE_OVERLAY' }, { type: 'CANCEL_TIMER' }],
        event.nowMs,
      );
    }

    case 'APP_BACKGROUNDED': {
      if (current.state === SessionState.IDLE || current.packageName !== event.packageName) {
        return finishResult(current, [{ type: 'NONE' }], event.nowMs);
      }
      return finishResult(
        {
          ...current,
          leftForegroundAtMs: event.nowMs,
        },
        [{ type: 'HIDE_OVERLAY' }],
        event.nowMs,
      );
    }

    case 'APP_FOREGROUNDED': {
      if (!event.monitoringEnabled) {
        return finishResult(
          current,
          [{ type: 'HIDE_OVERLAY' }, { type: 'CANCEL_TIMER' }],
          event.nowMs,
        );
      }

      if (!event.packageName || event.packageName.trim().length === 0) {
        return finishResult(
          current,
          [{ type: 'HIDE_OVERLAY' }, { type: 'FAIL_OPEN', reason: 'Unknown foreground package.' }],
          event.nowMs,
        );
      }

      if (isAllowListed(event.packageName)) {
        const effects: SessionEffect[] = [{ type: 'HIDE_OVERLAY' }];
        if (current.packageName && current.state !== SessionState.COOLDOWN) {
          return finishResult(
            { ...current, leftForegroundAtMs: current.leftForegroundAtMs ?? event.nowMs },
            effects,
            event.nowMs,
          );
        }
        return finishResult(current, effects, event.nowMs);
      }

      // Active cooldown for Shifu
      if (
        current.state === SessionState.COOLDOWN &&
        current.packageName === event.packageName &&
        current.cooldownUntilMs !== null
      ) {
        if (event.nowMs < current.cooldownUntilMs) {
          const remainingMs = current.cooldownUntilMs - event.nowMs;
          return finishResult(
            { ...current, leftForegroundAtMs: null },
            [
              {
                type: 'SHOW_COOLDOWN_OVERLAY',
                message: cooldownPrompt(formatDurationMs(remainingMs)),
                remainingMs,
              },
              { type: 'GO_HOME' },
              { type: 'SCHEDULE_TIMER', delayMs: remainingMs, reason: 'COOLDOWN_END' },
            ],
            event.nowMs,
          );
        }
      }

      const isControlled = event.appConfig !== null && event.appConfig.enabled;
      if (!isControlled) {
        if (current.packageName && current.state !== SessionState.IDLE) {
          return finishResult(
            { ...current, leftForegroundAtMs: current.leftForegroundAtMs ?? event.nowMs },
            [{ type: 'HIDE_OVERLAY' }],
            event.nowMs,
          );
        }
        return finishResult(current, [{ type: 'HIDE_OVERLAY' }], event.nowMs);
      }

      const config = event.appConfig!;

      // Daily budget check for Phase 2
      const budgetExceeded =
        event.dailyBudgetExceeded === true ||
        (config.dailyBudgetMinutes !== null &&
          config.dailyBudgetMinutes > 0 &&
          config.usedTodayMinutes >= config.dailyBudgetMinutes);

      // Same controlled app returned: check <30s grace period rule
      if (current.packageName === config.packageName && current.state !== SessionState.IDLE) {
        const awayMs =
          current.leftForegroundAtMs !== null
            ? Math.max(0, event.nowMs - current.leftForegroundAtMs)
            : 0;

        if (current.state === SessionState.ASKING) {
          return finishResult(
            { ...current, leftForegroundAtMs: null },
            [
              {
                type: 'SHOW_CHECK_IN',
                packageName: config.packageName,
                appLabel: config.label,
                persona: current.persona ?? config.persona,
              },
            ],
            event.nowMs,
          );
        }

        if (awayMs < GRACE_PERIOD_MS) {
          if (current.state === SessionState.ACTIVE || current.state === SessionState.WARNING) {
            const resumed = buildActiveOrWarning(
              { ...current, leftForegroundAtMs: null },
              current.expiresAtMs ?? event.nowMs,
              event.nowMs,
            );
            return finishResult(resumed.snapshot, resumed.effects, event.nowMs);
          }

          if (current.state === SessionState.EXPIRED) {
            const persona = current.persona ?? config.persona;
            const expiredMsg = expiredPrompt(persona, config.label, current.allocatedMinutes ?? 0);
            return finishResult(
              { ...current, leftForegroundAtMs: null },
              persona === Persona.SENPAI
                ? [{ type: 'SHOW_GENTLE_EXPIRY', message: expiredMsg }]
                : [
                    {
                      type: 'SHOW_FIRM_EXPIRY_OVERLAY',
                      message: expiredMsg,
                      canExtend: !current.extensionUsed,
                    },
                  ],
              event.nowMs,
            );
          }
        }
      }

      // Daily budget exceeded on fresh open
      if (budgetExceeded && config.persona === Persona.SHIFU) {
        const cooldownUntilMs = event.nowMs + SHIFU_COOLDOWN_MS;
        return finishResult(
          {
            ...createIdleSession(event.nowMs),
            state: SessionState.COOLDOWN,
            packageName: config.packageName,
            appLabel: config.label,
            persona: Persona.SHIFU,
            cooldownUntilMs,
          },
          [
            {
              type: 'SHOW_COOLDOWN_OVERLAY',
              message: `Daily budget reached (${config.dailyBudgetMinutes}m). ${config.label} is resting for 15 minutes.`,
              remainingMs: SHIFU_COOLDOWN_MS,
            },
            { type: 'GO_HOME' },
            { type: 'SCHEDULE_TIMER', delayMs: SHIFU_COOLDOWN_MS, reason: 'COOLDOWN_END' },
          ],
          event.nowMs,
        );
      }

      const effects: SessionEffect[] = [];
      if (
        current.state === SessionState.ACTIVE ||
        current.state === SessionState.WARNING ||
        current.state === SessionState.EXPIRED
      ) {
        const endAt = current.leftForegroundAtMs ?? event.nowMs;
        const recorded = buildRecordUsageEffect(current, endAt);
        if (recorded) effects.push(recorded);
      }

      const asking: SessionSnapshot = {
        ...createIdleSession(event.nowMs),
        state: SessionState.ASKING,
        packageName: config.packageName,
        appLabel: config.label,
        persona: config.persona,
      };
      effects.push({ type: 'CANCEL_TIMER' });
      effects.push({
        type: 'SHOW_CHECK_IN',
        packageName: config.packageName,
        appLabel: config.label,
        persona: config.persona,
      });
      if (budgetExceeded) {
        effects.push({
          type: 'SHOW_WARNING_BANNER',
          message: `Daily budget reached (${config.usedTodayMinutes}m / ${config.dailyBudgetMinutes}m). Keep this visit brief.`,
          persona: config.persona,
        });
      }
      return finishResult(asking, effects, event.nowMs);
    }

    case 'SUBMIT_CHECK_IN': {
      if (current.state !== SessionState.ASKING || !current.packageName) {
        return finishResult(current, [{ type: 'NONE' }], event.nowMs);
      }

      const trimmedPurpose = event.purpose.trim();
      if (trimmedPurpose.length === 0) {
        return finishResult(
          current,
          [{ type: 'VALIDATION_ERROR', message: 'Choose or type a purpose before starting.' }],
          event.nowMs,
        );
      }

      if (
        !Number.isFinite(event.durationMinutes) ||
        event.durationMinutes < MIN_DURATION_MINUTES ||
        event.durationMinutes > MAX_CUSTOM_DURATION_MINUTES
      ) {
        return finishResult(
          current,
          [
            {
              type: 'VALIDATION_ERROR',
              message: `Enter a duration between ${MIN_DURATION_MINUTES} and ${MAX_CUSTOM_DURATION_MINUTES} minutes.`,
            },
          ],
          event.nowMs,
        );
      }

      const minutes = Math.round(event.durationMinutes);
      const expiresAtMs = event.nowMs + minutes * 60_000;
      const base: SessionSnapshot = {
        ...current,
        purpose: trimmedPurpose,
        startedAtMs: event.nowMs,
        allocatedMinutes: minutes,
        leftForegroundAtMs: null,
        extensionUsed: false,
        extensionReason: null,
        extensionMinutes: 0,
      };
      const next = buildActiveOrWarning(base, expiresAtMs, event.nowMs);
      return finishResult(next.snapshot, next.effects, event.nowMs);
    }

    case 'NEVER_MIND': {
      return finishResult(
        createIdleSession(event.nowMs),
        [{ type: 'HIDE_OVERLAY' }, { type: 'CANCEL_TIMER' }, { type: 'GO_HOME' }],
        event.nowMs,
      );
    }

    case 'TIMER_FIRED': {
      if (current.state === SessionState.COOLDOWN) {
        if (current.cooldownUntilMs !== null && event.nowMs >= current.cooldownUntilMs) {
          return finishResult(
            createIdleSession(event.nowMs),
            [{ type: 'HIDE_OVERLAY' }, { type: 'CANCEL_TIMER' }],
            event.nowMs,
          );
        }
        return finishResult(current, [{ type: 'NONE' }], event.nowMs);
      }

      if (
        (current.state === SessionState.ACTIVE || current.state === SessionState.WARNING) &&
        current.expiresAtMs !== null
      ) {
        const next = buildActiveOrWarning(current, current.expiresAtMs, event.nowMs);
        return finishResult(next.snapshot, next.effects, event.nowMs);
      }

      return finishResult(current, [{ type: 'NONE' }], event.nowMs);
    }

    case 'REQUEST_EXTENSION': {
      if (current.state !== SessionState.EXPIRED || current.persona !== Persona.SENSEI) {
        return finishResult(
          current,
          [{ type: 'VALIDATION_ERROR', message: 'Extensions are only available on Sensei time-up.' }],
          event.nowMs,
        );
      }
      if (current.extensionUsed) {
        return finishResult(
          current,
          [{ type: 'VALIDATION_ERROR', message: 'Only one extension is allowed per session.' }],
          event.nowMs,
        );
      }
      const trimmedReason = event.reason.trim();
      if (trimmedReason.length < 3) {
        return finishResult(
          current,
          [{ type: 'VALIDATION_ERROR', message: 'Write a short reason (at least 3 characters) to extend.' }],
          event.nowMs,
        );
      }
      if (
        !Number.isFinite(event.additionalMinutes) ||
        event.additionalMinutes < 1 ||
        event.additionalMinutes > MAX_EXTENSION_MINUTES
      ) {
        return finishResult(
          current,
          [
            {
              type: 'VALIDATION_ERROR',
              message: `Extension must be between 1 and ${MAX_EXTENSION_MINUTES} minutes.`,
            },
          ],
          event.nowMs,
        );
      }

      const minutes = Math.round(event.additionalMinutes);
      const newExpiresAtMs = event.nowMs + minutes * 60_000;
      const base: SessionSnapshot = {
        ...current,
        allocatedMinutes: (current.allocatedMinutes ?? 0) + minutes,
        extensionUsed: true,
        extensionReason: trimmedReason,
        extensionMinutes: minutes,
        leftForegroundAtMs: null,
      };
      const next = buildActiveOrWarning(base, newExpiresAtMs, event.nowMs);
      return finishResult(next.snapshot, next.effects, event.nowMs);
    }

    case 'EMERGENCY_UNLOCK': {
      if (current.state !== SessionState.COOLDOWN || !current.packageName) {
        return finishResult(
          current,
          [{ type: 'VALIDATION_ERROR', message: 'Emergency unlock is only used during Shifu cooldown.' }],
          event.nowMs,
        );
      }
      if (event.unlocksToday >= EMERGENCY_UNLOCK_MAX_PER_DAY) {
        return finishResult(
          current,
          [
            {
              type: 'VALIDATION_ERROR',
              message: `Emergency unlock limit reached (${EMERGENCY_UNLOCK_MAX_PER_DAY} of ${EMERGENCY_UNLOCK_MAX_PER_DAY} used today).`,
            },
          ],
          event.nowMs,
        );
      }
      const trimmed = event.sentence.trim();
      if (trimmed.toLowerCase() !== SHIFU_COMMITMENT_SENTENCE.toLowerCase()) {
        return finishResult(
          current,
          [
            {
              type: 'VALIDATION_ERROR',
              message: 'Type the exact commitment sentence to unlock.',
            },
          ],
          event.nowMs,
        );
      }
      if (!event.countdownCompleted) {
        return finishResult(
          current,
          [
            {
              type: 'VALIDATION_ERROR',
              message: 'Wait for the full 30-second countdown before unlocking.',
            },
          ],
          event.nowMs,
        );
      }

      return finishResult(
        createIdleSession(event.nowMs),
        [
          {
            type: 'RECORD_EMERGENCY_UNLOCK',
            packageName: current.packageName,
            appLabel: current.appLabel ?? current.packageName,
            sentence: trimmed,
            atMs: event.nowMs,
          },
          { type: 'HIDE_OVERLAY' },
          { type: 'CANCEL_TIMER' },
        ],
        event.nowMs,
      );
    }

    case 'RETURN_HOME_CONFIRMED': {
      if (current.state === SessionState.COOLDOWN) {
        return finishResult(
          { ...current, leftForegroundAtMs: event.nowMs },
          [{ type: 'HIDE_OVERLAY' }, { type: 'GO_HOME' }],
          event.nowMs,
        );
      }
      const effects: SessionEffect[] = [
        { type: 'HIDE_OVERLAY' },
        { type: 'CANCEL_TIMER' },
        { type: 'GO_HOME' },
      ];
      const recorded = buildRecordUsageEffect(current, event.nowMs);
      if (recorded) effects.push(recorded);
      return finishResult(createIdleSession(event.nowMs), effects, event.nowMs);
    }

    case 'RESUME_AFTER_RESTART': {
      if (current.state === SessionState.IDLE) {
        return finishResult(current, [{ type: 'NONE' }], event.nowMs);
      }
      if (current.state === SessionState.COOLDOWN && current.cooldownUntilMs !== null) {
        if (event.nowMs >= current.cooldownUntilMs) {
          return finishResult(
            createIdleSession(event.nowMs),
            [{ type: 'HIDE_OVERLAY' }],
            event.nowMs,
          );
        }
        const remainingMs = current.cooldownUntilMs - event.nowMs;
        const showOverlay = event.foregroundPackage === current.packageName;
        return finishResult(
          current,
          [
            ...(showOverlay
              ? [
                  {
                    type: 'SHOW_COOLDOWN_OVERLAY' as const,
                    message: cooldownPrompt(formatDurationMs(remainingMs)),
                    remainingMs,
                  },
                  { type: 'GO_HOME' as const },
                ]
              : []),
            { type: 'SCHEDULE_TIMER', delayMs: remainingMs, reason: 'COOLDOWN_END' },
          ],
          event.nowMs,
        );
      }
      if (
        (current.state === SessionState.ACTIVE || current.state === SessionState.WARNING) &&
        current.expiresAtMs !== null
      ) {
        const next = buildActiveOrWarning(current, current.expiresAtMs, event.nowMs);
        return finishResult(next.snapshot, next.effects, event.nowMs);
      }
      return finishResult(current, [{ type: 'NONE' }], event.nowMs);
    }
  }
}

export function serializeSession(snapshot: SessionSnapshot): string {
  return JSON.stringify(snapshot);
}

export function deserializeSession(raw: string | null): SessionSnapshot {
  if (!raw) return createIdleSession(0);
  try {
    const parsed = JSON.parse(raw) as Partial<SessionSnapshot>;
    if (!parsed || !Object.values(SessionState).includes(parsed.state as SessionState)) {
      return createIdleSession(0);
    }
    return {
      ...createIdleSession(0),
      ...parsed,
    };
  } catch {
    return createIdleSession(0);
  }
}
