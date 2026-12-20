import { requireOptionalNativeModule } from 'expo';

/**
 * Native modules that only exist in an up-to-date dev build. If JS from Metro is newer than the
 * installed APK, these are missing and importing the UI would crash with
 * "Cannot find native module …" / a Worklets version mismatch.
 */
const REQUIRED_NATIVE_MODULES = ['ExpoClipboard', 'OfflineNative'] as const;

export type BuildCheck = { ok: true } | { ok: false; missing: string[] };

export function checkNativeBuild(): BuildCheck {
  const missing = REQUIRED_NATIVE_MODULES.filter((name) => !requireOptionalNativeModule(name));
  return missing.length === 0 ? { ok: true } : { ok: false, missing };
}
