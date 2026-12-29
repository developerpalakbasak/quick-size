import Constants, { ExecutionEnvironment } from 'expo-constants';

export const ADS_ENABLED = false;

export const ANDROID_TEST_AD_UNITS = {
  ADAPTIVE_BANNER: 'ca-app-pub-3940256099942544/9214589741',
  INTERSTITIAL: 'ca-app-pub-3940256099942544/1033173712',
  REWARDED: 'ca-app-pub-3940256099942544/5224354917',
} as const;

export type MobileAdsModule = typeof import('react-native-google-mobile-ads');

export function isExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

export function getMobileAdsModule(): MobileAdsModule | null {
  return null;
}
