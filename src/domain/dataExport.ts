import { DojoExportBundle, FocusBlock, ManagedAppConfig, TaskItem } from './types';

export const EXPORT_SCHEMA_VERSION = 3;

export function buildExportBundle(params: {
  nowMs: number;
  managedApps: ManagedAppConfig[];
  dailyScreenTime: DojoExportBundle['dailyScreenTime'];
  sessionHistory: DojoExportBundle['sessionHistory'];
  emergencyUnlocks: DojoExportBundle['emergencyUnlocks'];
  monitoringEnabled: boolean;
  tasks: TaskItem[];
  focusBlocks: FocusBlock[];
}): DojoExportBundle {
  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAtMs: params.nowMs,
    managedApps: params.managedApps,
    dailyScreenTime: params.dailyScreenTime,
    sessionHistory: params.sessionHistory,
    emergencyUnlocks: params.emergencyUnlocks,
    monitoringEnabled: params.monitoringEnabled,
    tasks: params.tasks,
    focusBlocks: params.focusBlocks,
  };
}

export type ImportResult =
  | { ok: true; bundle: DojoExportBundle }
  | { ok: false; error: string };

export function parseAndValidateImportJson(raw: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid Dojo export format.' };
  }

  const candidate = parsed as Partial<DojoExportBundle>;
  if (candidate.schemaVersion !== 2 && candidate.schemaVersion !== 3) {
    return {
      ok: false,
      error: `Unsupported schema version (${String(candidate.schemaVersion)}). Expected 2 or 3.`,
    };
  }
  if (!Array.isArray(candidate.managedApps)) {
    return { ok: false, error: 'Missing managedApps list in export file.' };
  }
  if (!Array.isArray(candidate.dailyScreenTime)) {
    return { ok: false, error: 'Missing dailyScreenTime list in export file.' };
  }
  if (!Array.isArray(candidate.sessionHistory)) {
    return { ok: false, error: 'Missing sessionHistory list in export file.' };
  }
  if (!Array.isArray(candidate.emergencyUnlocks)) {
    return { ok: false, error: 'Missing emergencyUnlocks list in export file.' };
  }

  return {
    ok: true,
    bundle: {
      schemaVersion: candidate.schemaVersion,
      exportedAtMs:
        typeof candidate.exportedAtMs === 'number' ? candidate.exportedAtMs : Date.now(),
      managedApps: candidate.managedApps,
      dailyScreenTime: candidate.dailyScreenTime,
      sessionHistory: candidate.sessionHistory,
      emergencyUnlocks: candidate.emergencyUnlocks,
      monitoringEnabled:
        typeof candidate.monitoringEnabled === 'boolean' ? candidate.monitoringEnabled : true,
      tasks: Array.isArray(candidate.tasks) ? candidate.tasks : [],
      focusBlocks: Array.isArray(candidate.focusBlocks) ? candidate.focusBlocks : [],
    },
  };
}

export function triggerJsonFileDownload(bundle: DojoExportBundle): void {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date(bundle.exportedAtMs).toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dojo-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
