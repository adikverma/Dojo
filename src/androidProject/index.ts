import JSZip from 'jszip';

export interface AndroidProjectFile {
  path: string;
  group: 'Build & Manifest' | 'Domain & Tests' | 'Data & Workers' | 'Monitoring Service' | 'Compose UI';
  purpose: string;
  language: 'kotlin' | 'xml' | 'toml' | 'gradle' | 'proguard' | 'markdown';
  content: string;
}

export const FILE_GROUPS: Array<AndroidProjectFile['group']> = [
  'Build & Manifest',
  'Domain & Tests',
  'Data & Workers',
  'Monitoring Service',
  'Compose UI',
];

const RAW_ANDROID_FILES = import.meta.glob<string>(
  [
    '/README.md',
    '/settings.gradle.kts',
    '/build.gradle.kts',
    '/gradle.properties',
    '/gradle/libs.versions.toml',
    '/app/build.gradle.kts',
    '/app/proguard-rules.pro',
    '/app/src/**/*.kt',
    '/app/src/**/*.xml',
  ],
  { query: '?raw', import: 'default', eager: true },
);

const PURPOSE_BY_PATH: Record<string, string> = {
  'README.md': 'How to open in Android Studio, run unit tests, verify merged manifest, measure battery, and test on Pixel.',
  'settings.gradle.kts': 'Root Gradle settings for single-module Dojo project.',
  'build.gradle.kts': 'Top-level Gradle build file declaring plugins.',
  'gradle.properties': 'Standard AndroidX and Kotlin Gradle flags.',
  'gradle/libs.versions.toml': 'Version catalog pinning mainstream stable Jetpack and Kotlin libraries.',
  'app/build.gradle.kts': 'Single-module app build config: minSdk 34, targetSdk 35, Compose, Room, DataStore, WorkManager.',
  'app/proguard-rules.pro': 'ProGuard keep rules for Room entities and DAOs.',
  'app/src/main/AndroidManifest.xml': 'Offline-enforced manifest stripping INTERNET, declaring specialUse FGS subtype, launcher queries, and backup exclusions.',
  'app/src/main/res/xml/backup_rules.xml': 'Excludes all app-private data from Auto Backup.',
  'app/src/main/res/xml/data_extraction_rules.xml': 'Excludes all Dojo data from cloud backup and device transfer.',
  'app/src/main/res/values/strings.xml': 'App name and notification channel labels.',
  'app/src/main/res/values/themes.xml': 'Base Material light edge-to-edge host theme.',
  'app/src/main/res/drawable/ic_dojo_launcher.xml': 'Minimalist geometric Dojo vector launcher icon.',
  'app/src/main/java/dev/dojo/app/DojoApplication.kt': 'Initializes Room, DataStore, notification channels, and daily 90-day retention worker.',
  'app/src/main/java/dev/dojo/app/MainActivity.kt': 'Single-activity Compose host with onboarding, runtime permission launchers, SAF backup/restore, and all Phase 1–3 screens.',
};

function classifyGroup(path: string): AndroidProjectFile['group'] {
  if (path.includes('/domain/') || path.includes('/src/test/')) return 'Domain & Tests';
  if (path.includes('/data/') || path.includes('/worker/') || path.endsWith('DojoApplication.kt')) {
    return 'Data & Workers';
  }
  if (path.includes('/service/')) return 'Monitoring Service';
  if (path.includes('/ui/') || path.endsWith('MainActivity.kt')) return 'Compose UI';
  return 'Build & Manifest';
}

function classifyLanguage(path: string): AndroidProjectFile['language'] {
  if (path.endsWith('.kt')) return 'kotlin';
  if (path.endsWith('.xml')) return 'xml';
  if (path.endsWith('.toml')) return 'toml';
  if (path.endsWith('.kts') || path.endsWith('.properties')) return 'gradle';
  if (path.endsWith('.pro')) return 'proguard';
  return 'markdown';
}

function inferPurpose(path: string): string {
  if (PURPOSE_BY_PATH[path]) return PURPOSE_BY_PATH[path];
  const fileName = path.split('/').pop() ?? path;
  if (path.includes('/src/test/')) return `JUnit 4 unit tests (${fileName}).`;
  if (path.includes('/ui/overlay/')) return `WindowManager Compose overlay (${fileName}).`;
  if (path.includes('/ui/onboarding/')) return 'Step-by-step permission onboarding asking one permission at a time.';
  if (path.includes('/ui/screens/')) return `Material 3 Compose screen (${fileName}).`;
  if (path.includes('/service/')) return `Background service/scheduler component (${fileName}).`;
  if (path.includes('/domain/')) return `Pure Kotlin domain logic with zero Android dependencies (${fileName}).`;
  return `Native Android project file (${fileName}).`;
}

export const ALL_ANDROID_FILES: AndroidProjectFile[] = Object.entries(RAW_ANDROID_FILES)
  .map(([rawPath, content]) => {
    const path = rawPath.replace(/^\//, '');
    return {
      path,
      group: classifyGroup(path),
      purpose: inferPurpose(path),
      language: classifyLanguage(path),
      content,
    };
  })
  .sort((a, b) => a.path.localeCompare(b.path));

export async function downloadAndroidProjectZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('dojo-android');
  if (!root) return;

  for (const file of ALL_ANDROID_FILES) {
    root.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'dojo-android.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
