import { useEffect, useState } from 'react';
import { REAL_DEVICE_CHECKLIST } from '../domain/defaultData';

const STORAGE_KEY = 'dojo_phase1_test_checklist_v1';

export function TestPlanView() {
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checked));
    } catch {
      // Ignore storage quota errors
    }
  }, [checked]);

  const groups = Array.from(new Set(REAL_DEVICE_CHECKLIST.map((item) => item.group)));
  const doneCount = REAL_DEVICE_CHECKLIST.filter((item) => checked[item.id]).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-[#171917] sm:text-3xl">
            Real Pixel test plan
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[#585D59]">
            Because this workspace runs in a browser without an Android device or SDK, verify each item below directly
            on your Google Pixel after building the ZIP in Android Studio.
          </p>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <span className="text-sm font-medium text-[#171917] tabular-nums">
            {doneCount} of {REAL_DEVICE_CHECKLIST.length} checked
          </span>
          <button
            type="button"
            onClick={() => setChecked({})}
            className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-1.5 text-xs font-medium text-[#585D59] transition-colors hover:bg-[#EEEEEA] hover:text-[#171917] whitespace-nowrap"
          >
            Reset checks
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#E2E4DF] bg-white divide-y divide-[#E2E4DF]">
        {groups.map((group) => (
          <div key={group} className="p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-[#171917]">{group}</h2>
            <div className="mt-4 divide-y divide-[#EEEEEA]">
              {REAL_DEVICE_CHECKLIST.filter((i) => i.group === group).map((item) => {
                const isDone = Boolean(checked[item.id]);
                return (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-start gap-3.5 py-3.5 first:pt-0 last:pb-0"
                  >
                    <input
                      type="checkbox"
                      checked={isDone}
                      onChange={() =>
                        setChecked((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      className="mt-1 h-4 w-4 shrink-0 rounded border-[#C5C9C1] accent-[#235347]"
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium transition-colors ${
                          isDone ? 'text-[#585D59] line-through' : 'text-[#171917]'
                        }`}
                      >
                        {item.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#585D59]">{item.howToVerify}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-[#E2E4DF] bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[#171917]">
          How to measure the under-2% daily battery target
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#585D59]">
          Run these three steps once Dojo Phase 1 is installed on your Pixel:
        </p>
        <div className="mt-4 space-y-3 rounded-lg bg-[#FAFAF8] p-4 font-mono text-[12px] leading-relaxed text-[#171917] overflow-x-auto">
          <div>1. adb shell dumpsys batterystats --reset</div>
          <div>2. Use your Pixel normally for 24 hours (with overnight screen-off sleep).</div>
          <div>3. adb shell dumpsys batterystats dev.dojo.app</div>
          <div>4. Also check Settings → Battery → Battery usage → View by apps → Dojo.</div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#585D59]">
          Confirm zero wake locks, zero network bytes, and CPU activity dropping flat whenever the screen turns off.
        </p>
      </section>
    </div>
  );
}
