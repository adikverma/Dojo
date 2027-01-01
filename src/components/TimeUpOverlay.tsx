import { useState } from 'react';
import { Persona } from '../domain/types';

interface TimeUpOverlayProps {
  message: string;
  persona: Persona;
  canExtend: boolean;
  onExtend: (minutes: number, reason: string) => void;
  onGoHome: () => void;
  validationError: string | null;
}

export function TimeUpOverlay({
  message,
  persona,
  canExtend,
  onExtend,
  onGoHome,
  validationError,
}: TimeUpOverlayProps) {
  const [minutes, setMinutes] = useState<number>(3);
  const [reason, setReason] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = localError ?? validationError;

  const handleExtend = () => {
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setLocalError('Write a brief reason (at least 3 characters) before extending.');
      return;
    }
    if (minutes < 1 || minutes > 5) {
      setLocalError('Extensions are limited to 1–5 minutes.');
      return;
    }
    setLocalError(null);
    onExtend(minutes, trimmed);
  };

  return (
    <div
      className="flex h-full flex-col justify-between bg-[#F6F6F3] px-5 py-6 overflow-y-auto dojo-scroll"
      role="dialog"
      aria-label="Time is up"
    >
      <div className="my-auto">
        <div className="flex items-center gap-2 text-xs font-medium text-[#A62E2E]">
          <span>{persona === Persona.SENSEI ? 'Sensei' : 'Shifu'}</span>
          <span aria-hidden="true">·</span>
          <span>{persona === Persona.SENSEI ? 'Firm' : 'Strict cooldown'}</span>
        </div>

        <h3 className="mt-2 font-[var(--font-display)] text-[22px] font-semibold leading-snug tracking-tight text-[#171917]">
          {message}
        </h3>

        {canExtend ? (
          <div className="mt-6 border-t border-[#E2E4DF] pt-5">
            <div className="text-xs font-medium text-[#171917]">
              One extension allowed (up to 5 minutes)
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {[1, 2, 3, 5].map((m) => {
                const active = minutes === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMinutes(m);
                      setLocalError(null);
                    }}
                    className={`min-h-[38px] rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                      active
                        ? 'border-[#235347] bg-[#235347] text-white'
                        : 'border-[#E2E4DF] bg-white text-[#171917] hover:border-[#B8BEB7]'
                    }`}
                  >
                    +{m}m
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <label htmlFor="extension-reason-input" className="block text-[11px] text-[#585D59]">
                Reason (stored privately on device)
              </label>
              <textarea
                id="extension-reason-input"
                rows={2}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setLocalError(null);
                }}
                placeholder="e.g. Finishing reply to Alex"
                className="mt-1 w-full resize-none rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-sm text-[#171917] focus:border-[#235347] focus:outline-none"
              />
            </div>

            {activeError && (
              <p className="mt-2 text-xs font-medium text-[#A62E2E]" role="alert">
                {activeError}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-[#585D59]">
            {persona === Persona.SENSEI
              ? 'Your extension for this session has already been used. Head back to your day.'
              : 'This app is resting during cooldown.'}
          </p>
        )}
      </div>

      <div className={`mt-6 grid gap-2.5 ${canExtend ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button
          type="button"
          onClick={onGoHome}
          className="min-h-[44px] rounded-xl bg-[#235347] px-3 text-sm font-medium text-white transition-colors hover:bg-[#1B4238]"
        >
          Go Home
        </button>
        {canExtend && (
          <button
            type="button"
            onClick={handleExtend}
            className="min-h-[44px] rounded-xl border border-[#D4D7D1] bg-white px-3 text-sm font-medium text-[#171917] transition-colors hover:bg-[#EEEEEA]"
          >
            Extend {minutes}m
          </button>
        )}
      </div>
    </div>
  );
}
