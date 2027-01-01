import JSZip from 'jszip';
import { BUILD_AND_MANIFEST_FILES, type AndroidProjectFile } from './buildFiles';
import { DOMAIN_AND_TEST_FILES } from './domainFiles';
import { DATA_AND_SERVICE_FILES } from './dataAndServiceFiles';
import { COMPOSE_UI_FILES } from './uiFiles';
import { PHASE2_ANDROID_FILES } from './phase2Files';
import { PHASE3_ANDROID_FILES } from './phase3Files';

export type { AndroidProjectFile };

export const ALL_ANDROID_FILES: AndroidProjectFile[] = [
  ...BUILD_AND_MANIFEST_FILES,
  ...DOMAIN_AND_TEST_FILES,
  ...DATA_AND_SERVICE_FILES,
  ...COMPOSE_UI_FILES,
  ...PHASE2_ANDROID_FILES,
  ...PHASE3_ANDROID_FILES,
];

export const FILE_GROUPS: Array<AndroidProjectFile['group']> = [
  'Build & Manifest',
  'Domain & Tests',
  'Data & Workers',
  'Monitoring Service',
  'Compose UI',
];

export async function downloadAndroidProjectZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('dojo-phase1-android');
  if (!root) return;

  for (const file of ALL_ANDROID_FILES) {
    root.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'dojo-phase1-android.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
