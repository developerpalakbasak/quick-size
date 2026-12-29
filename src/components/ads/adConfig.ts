import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Controlled by `EXPO_PUBLIC_IS_SHOW_ADS` in `.env` (`true` to enable, `false` to disable).
 * Even when true, Expo Go and Web are automatically guarded so the app never crashes.
 */
export const ADS_ENABLED =
  process.env.EXPO_PUBLIC_IS_SHOW_ADS?.trim().toLowerCase() === 'true';

export const ANDROID_TEST_AD_UNITS = {
  ADAPTIVE_BANNER: 'ca-app-pub-3940256099942544/9214589741',
  INTERSTITIAL: 'ca-app-pub-3940256099942544/1033173712',
  REWARDED: 'ca-app-pub-3940256099942544/5224354917',
} as const;

export type MobileAdsModule = typeof import('react-native-google-mobile-ads');

let cachedModule: MobileAdsModule | null | undefined;

export function isExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

export function getMobileAdsModule(): MobileAdsModule | null {
  if (!ADS_ENABLED) return null;
  if (Platform.OS === 'web') return null;
  if (isExpoGo()) return null;

  if (cachedModule !== undefined) {
    return cachedModule;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-google-mobile-ads') as MobileAdsModule;
    cachedModule = mod;
    return mod;
  } catch {
    cachedModule = null;
    return null;
  }
}
