/**
 * Fixed allow list enforcing Hard Rule #5:
 * Never block phone dialer, incoming calls, emergency features, SMS, Settings,
 * launcher, system UI, payment/banking apps, or Dojo itself.
 */
export const FIXED_ALLOW_LIST_PACKAGES: ReadonlySet<string> = new Set([
  // Dojo itself
  'dev.dojo.app',

  // Android System UI & Core
  'android',
  'com.android.systemui',
  'com.android.settings',
  'com.google.android.settings.intelligence',
  'com.android.permissioncontroller',
  'com.google.android.permissioncontroller',

  // Phone, Dialer, In-Call & Emergency
  'com.android.dialer',
  'com.google.android.dialer',
  'com.android.incallui',
  'com.android.phone',
  'com.android.emergency',
  'com.google.android.apps.safetyhub',

  // SMS / Messages
  'com.google.android.apps.messaging',
  'com.android.mms',

  // Pixel Launcher & Common Launchers
  'com.google.android.apps.nexuslauncher',
  'com.android.launcher3',

  // Payments & Wallet
  'com.google.android.apps.walletnfcrel',
  'com.google.android.apps.nbu.paisa.user',

  // Common Banking App Prefixes/Packages (checked via pattern below too)
  'com.chase.sig.android',
  'com.infonow.bofa',
  'com.wf.wellsfargomobile',
  'com.monzo.android',
  'com.revolut.revolut',
  'com.starlingbank.android',
  'com.hdfcbank.payzapp',
  'com.csam.icici.bank.imobile',
]);

const PROTECTED_KEYWORDS = [
  '.dialer',
  '.incallui',
  '.emergency',
  '.safetyhub',
  '.launcher',
  '.systemui',
  '.bank',
  '.wallet',
  '.payments',
  '.pay',
];

export function isAllowListed(packageName: string | null | undefined): boolean {
  if (!packageName || packageName.trim().length === 0) {
    // Fail open for empty/unknown package names (Hard Rule #6).
    return true;
  }
  const normalized = packageName.trim().toLowerCase();
  if (FIXED_ALLOW_LIST_PACKAGES.has(normalized)) {
    return true;
  }
  return PROTECTED_KEYWORDS.some((kw) => normalized.includes(kw));
}

export function getAllowListReason(packageName: string): string {
  const normalized = packageName.toLowerCase();
  if (normalized === 'dev.dojo.app') return 'Dojo itself is always allowed.';
  if (normalized.includes('dialer') || normalized.includes('phone') || normalized.includes('incallui')) {
    return 'Phone and incoming calls are never blocked.';
  }
  if (normalized.includes('emergency') || normalized.includes('safetyhub')) {
    return 'Emergency services are never blocked.';
  }
  if (normalized.includes('messaging') || normalized.includes('mms')) {
    return 'SMS messages are never blocked.';
  }
  if (normalized.includes('settings') || normalized.includes('permissioncontroller')) {
    return 'System Settings are never blocked.';
  }
  if (normalized.includes('launcher') || normalized.includes('systemui')) {
    return 'Launcher and System UI are never blocked.';
  }
  if (
    normalized.includes('wallet') ||
    normalized.includes('bank') ||
    normalized.includes('paisa') ||
    normalized.includes('monzo') ||
    normalized.includes('revolut') ||
    normalized.includes('chase')
  ) {
    return 'Payment and banking apps are never blocked.';
  }
  return 'Protected by the fixed safety allow list.';
}
