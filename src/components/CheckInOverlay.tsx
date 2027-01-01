import { useState } from 'react';
import { checkInPrompt, PERSONA_LABELS } from '../domain/personaCopy';
import { ManagedAppConfig, Persona } from '../domain/types';

interface CheckInOverlayProps {
  app: ManagedAppConfig;
  persona: Persona;
  nextDeadlineLabel: string;
  escalatedByFocusLabel?: string | null;
  onStart: (purpose: string, minutes: number) => void;
  onNeverMind: () => void;
}

const PRESET_MINUTES = [2, 5, 10, 15];

export function CheckInOverlay({
  app,
  persona,
  nextDeadlineLabel,
  escalatedByFocusLabel,
  onStart,
  onNeverMind,
}: CheckInOverlayProps) {
  const [selectedPurpose, setSelectedPurpose] = useState<string>(app.purposes[0] ?? 'Do one task');
  const [selectedPreset, setSelectedPreset] = useState<number | null>(5);
  const [customMinutes, setCustomMinutes] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const meta = PERSONA_LABELS[persona];

  const handleSubmit = () => {
    const mins = selectedPreset !== null ? selectedPreset : Number(customMinutes);
    if (!selectedPurpose.trim()) {
      setError('Choose a purpose before starting.');
      return;
    }
    if (!Number.isFinite(mins) || mins < 1 || mins > 180) {
      setError('Enter a duration between 1 and 180 minutes.');
      return;
    }
    setError(null);
    onStart(selectedPurpose, Math.round(mins));
  };

  return (
    <div
      className="flex h-full flex-col justify-between bg-[#F6F6F3] px-5 py-6 overflow-y-auto dojo-scroll"
      role="dialog"
      aria-label={`Check in for ${app.label}`}
    >
      <div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[#235347]">
          <span>{meta.name}</span>
          <span aria-hidden="true">·</span>
          <span>{meta.tierLabel}</span>
          {escalatedByFocusLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#7A4A04]">Focus: {escalatedByFocusLabel}</span>
            </>
          )}
        </div>

        <h3 className="mt-2 font-[var(--font-display)] text-[22px] font-semibold leading-snug tracking-tight text-[#171917]">
          {checkInPrompt(persona, app.label)}
        </h3>

        <div className="mt-2 space-y-0.5 text-xs text-[#585D59] tabular-nums">
          <div>
            {app.usedTodayMinutes}m{app.dailyBudgetMinutes ? ` / ${app.dailyBudgetMinutes}m` : ''} used today
          </div>
          <div className="truncate font-medium text-[#235347]">{nextDeadlineLabel}</div>
        </div>

        <div className="mt-6">
          <div className="text-xs font-medium text-[#171917]">Purpose</div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {app.purposes.map((purpose) => {
              const active = selectedPurpose === purpose;
              return (
                <button
                  key={purpose}
                  type="button"
                  onClick={() => {
                    setSelectedPurpose(purpose);
                    setError(null);
                  }}
                  className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#235347] bg-[#235347] text-white'
                      : 'border-[#E2E4DF] bg-white text-[#171917] hover:border-[#B8BEB7]'
                  }`}
                >
                  {purpose}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6">
          <div className="text-xs font-medium text-[#171917]">Time limit</div>
          <div className="mt-2.5 grid grid-cols-5 gap-1.5">
            {PRESET_MINUTES.map((mins) => {
              const active = selectedPreset === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setSelectedPreset(mins);
                    setCustomMinutes('');
                    setError(null);
                  }}
                  className={`min-h-[38px] rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                    active
                      ? 'border-[#235347] bg-[#235347] text-white'
                      : 'border-[#E2E4DF] bg-white text-[#171917] hover:border-[#B8BEB7]'
                  }`}
                >
                  {mins}m
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setSelectedPreset(null);
                setError(null);
              }}
              className={`min-h-[38px] rounded-lg border text-xs font-medium transition-colors ${
                selectedPreset === null
                  ? 'border-[#235347] bg-[#235347] text-white'
                  : 'border-[#E2E4DF] bg-white text-[#171917] hover:border-[#B8BEB7]'
              }`}
            >
              Custom
            </button>
          </div>

          {selectedPreset === null && (
            <div className="mt-3">
              <label htmlFor="custom-minutes-input" className="block text-[11px] text-[#585D59]">
                Custom duration in minutes (1–180)
              </label>
              <input
                id="custom-minutes-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={180}
                value={customMinutes}
                onChange={(e) => {
                  setCustomMinutes(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. 7"
                className="mt-1 w-full rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-sm text-[#171917] tabular-nums focus:border-[#235347] focus:outline-none"
              />
            </div>
          )}
        </div>

        {error && (
          <p className="mt-4 text-xs font-medium text-[#A62E2E]" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5 pt-2">
        <button
          type="button"
          onClick={onNeverMind}
          className="min-h-[44px] rounded-xl border border-[#D4D7D1] bg-white px-3 text-sm font-medium text-[#171917] transition-colors hover:bg-[#EEEEEA]"
        >
          Never mind
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          className="min-h-[44px] rounded-xl bg-[#235347] px-3 text-sm font-medium text-white transition-colors hover:bg-[#1B4238]"
        >
          Start timer
        </button>
      </div>
    </div>
  );
}
