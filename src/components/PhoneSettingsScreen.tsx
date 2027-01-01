import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { parseAndValidateImportJson } from '../domain/dataExport';
import { DojoExportBundle } from '../domain/types';

interface PhoneSettingsScreenProps {
  onExportJson: () => void;
  onImportBundle: (bundle: DojoExportBundle) => void;
  counts: {
    apps: number;
    dailyRows: number;
    sessions: number;
    unlocks: number;
    tasks: number;
    focusBlocks: number;
  };
}

export function PhoneSettingsScreen({
  onExportJson,
  onImportBundle,
  counts,
}: PhoneSettingsScreenProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseAndValidateImportJson(text);
      if (!result.ok) {
        setStatus({ tone: 'err', text: result.error });
        return;
      }
      onImportBundle(result.bundle);
      setStatus({
        tone: 'ok',
        text: `Imported ${result.bundle.managedApps.length} apps, ${result.bundle.sessionHistory.length} sessions, ${result.bundle.tasks?.length ?? 0} tasks, ${result.bundle.focusBlocks?.length ?? 0} focus blocks.`,
      });
    } catch {
      setStatus({ tone: 'err', text: 'Could not read that file.' });
    }
  };

  return (
    <div className="space-y-5 px-4 py-4">
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight text-[#171917]">Settings</h2>
        <p className="mt-0.5 text-xs text-[#585D59]">
          Local-only storage · 90-day session retention · No cloud backup
        </p>
      </div>

      <section className="rounded-xl border border-[#E2E4DF] bg-white p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[#171917]">Backup &amp; restore (JSON)</h3>
          <p className="mt-1 text-xs leading-relaxed text-[#585D59]">
            Export or import all Dojo rules, daily screen time, sessions, and emergency unlock logs through the
            system file picker. On Android this uses SAF with zero storage permissions.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-y border-[#EEEEEA] py-2.5 text-[11px] text-[#585D59] tabular-nums">
          <span>{counts.apps} apps saved</span>
          <span>{counts.dailyRows} daily totals</span>
          <span>{counts.sessions} sessions</span>
          <span>{counts.unlocks} unlocks logged</span>
          <span>{counts.tasks} tasks</span>
          <span>{counts.focusBlocks} focus blocks</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onExportJson();
              setStatus({ tone: 'ok', text: 'Exported dojo-backup JSON file.' });
            }}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#235347] px-3 text-xs font-medium text-white hover:bg-[#1B4238]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#D4D7D1] bg-white px-3 text-xs font-medium text-[#171917] hover:bg-[#F6F6F3]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {status && (
          <p
            role="status"
            className={`text-xs font-medium ${
              status.tone === 'ok' ? 'text-[#235347]' : 'text-[#A62E2E]'
            }`}
          >
            {status.text}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-[#E2E4DF] bg-white p-4">
        <h3 className="text-sm font-semibold text-[#171917]">Privacy guarantees</h3>
        <p className="mt-1 text-xs leading-relaxed text-[#585D59]">
          <code className="font-mono text-[11px]">allowBackup="false"</code> and device-transfer exclusions remain
          enabled. The only copy of your data that ever leaves your Pixel is a JSON file you export yourself.
        </p>
      </section>
    </div>
  );
}
