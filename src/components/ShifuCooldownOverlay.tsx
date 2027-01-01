import { useEffect, useState } from 'react';
import {
  EMERGENCY_UNLOCK_MAX_PER_DAY,
  EMERGENCY_UNLOCK_WAIT_SECONDS,
  formatDurationMs,
  SHIFU_COMMITMENT_SENTENCE,
} from '../domain/personaCopy';

interface ShifuCooldownOverlayProps {
  appLabel: string;
  remainingMs: number;
  unlocksUsedToday: number;
  validationError: string | null;
  onGoHome: () => void;
  onEmergencyUnlock: (sentence: string, countdownCompleted: boolean) => void;
}

export function ShifuCooldownOverlay({
  appLabel,
  remainingMs,
  unlocksUsedToday,
  validationError,
  onGoHome,
  onEmergencyUnlock,
}: ShifuCooldownOverlayProps) {
  const [showUnlockFlow, setShowUnlockFlow] = useState(false);
  const [typed, setTyped] = useState('');
  const [waitLeft, setWaitLeft] = useState(EMERGENCY_UNLOCK_WAIT_SECONDS);

  const unlocksLeft = Math.max(0, EMERGENCY_UNLOCK_MAX_PER_DAY - unlocksUsedToday);
  const sentenceMatches =
    typed.trim().toLowerCase() === SHIFU_COMMITMENT_SENTENCE.toLowerCase();

  useEffect(() => {
    if (!showUnlockFlow || !sentenceMatches) {
      setWaitLeft(EMERGENCY_UNLOCK_WAIT_SECONDS);
      return;
    }
    if (waitLeft <= 0) return;
    const id = window.setInterval(() => {
      setWaitLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [showUnlockFlow, sentenceMatches, waitLeft]);

  return (
    <div
      className="flex h-full flex-col justify-between bg-[#F6F6F3] px-5 py-5 overflow-y-auto dojo-scroll"
      role="dialog"
      aria-label="Shifu cooldown"
    >
      <div className="my-auto">
        <div className="flex items-center gap-2 text-xs font-medium text-[#A62E2E]">
          <span>Shifu</span>
          <span aria-hidden="true">·</span>
          <span>Strict cooldown</span>
        </div>

        <h3 className="mt-2 font-[var(--font-display)] text-[21px] font-semibold leading-snug tracking-tight text-[#171917]">
          Still on cooldown ({formatDurationMs(remainingMs)} left). Your next task is waiting.
        </h3>

        <p className="mt-2 text-xs leading-relaxed text-[#585D59] tabular-nums">
          {appLabel} is locked for 15 minutes. Emergency unlocks remaining today:{' '}
          <strong className="font-semibold text-[#171917]">
            {unlocksLeft} of {EMERGENCY_UNLOCK_MAX_PER_DAY}
          </strong>
          .
        </p>

        {showUnlockFlow && unlocksLeft > 0 && (
          <div className="mt-5 space-y-2.5 border-t border-[#E2E4DF] pt-4">
            <div className="text-[11px] font-medium text-[#585D59]">
              Type this exact sentence to start the 30-second countdown:
            </div>
            <div className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs font-medium text-[#171917]">
              {SHIFU_COMMITMENT_SENTENCE}
            </div>
            <textarea
              rows={2}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              aria-label="Commitment sentence"
              placeholder="Type the sentence above..."
              className="w-full resize-none rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs text-[#171917] focus:border-[#235347] focus:outline-none"
            />
            {sentenceMatches ? (
              <div className="text-xs font-medium text-[#235347] tabular-nums">
                {waitLeft > 0
                  ? `Hold steady: ${waitLeft}s remaining before unlock.`
                  : 'Countdown complete. You may confirm emergency unlock.'}
              </div>
            ) : (
              typed.length > 0 && (
                <div className="text-[11px] text-[#A62E2E]">
                  Sentence does not match yet.
                </div>
              )
            )}
            {validationError && (
              <p className="text-xs font-medium text-[#A62E2E]" role="alert">
                {validationError}
              </p>
            )}
            <button
              type="button"
              disabled={!sentenceMatches || waitLeft > 0}
              onClick={() => onEmergencyUnlock(typed, waitLeft === 0)}
              className="min-h-[40px] w-full rounded-xl border border-[#A62E2E] bg-white px-3 text-xs font-semibold text-[#A62E2E] transition-colors hover:bg-[#F9EBEB] disabled:border-[#D4D7D1] disabled:text-[#8A8F89] disabled:hover:bg-white"
            >
              {sentenceMatches && waitLeft > 0
                ? `Unlock (${waitLeft}s)`
                : 'Confirm emergency unlock'}
            </button>
          </div>
        )}
      </div>

      <div className="mt-5 space-y-2">
        <button
          type="button"
          onClick={onGoHome}
          className="min-h-[42px] w-full rounded-xl bg-[#235347] px-3 text-sm font-medium text-white transition-colors hover:bg-[#1B4238]"
        >
          Go Home
        </button>
        {!showUnlockFlow && unlocksLeft > 0 && (
          <button
            type="button"
            onClick={() => setShowUnlockFlow(true)}
            className="min-h-[38px] w-full rounded-xl border border-[#D4D7D1] bg-white px-3 text-xs font-medium text-[#585D59] transition-colors hover:bg-[#EEEEEA] hover:text-[#171917]"
          >
            Emergency unlock ({unlocksLeft} left today)
          </button>
        )}
      </div>
    </div>
  );
}
