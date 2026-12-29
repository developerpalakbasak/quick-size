import Constants from 'expo-constants';

export const APP_INFO = {
  name: 'Quick Size',
  tagline: 'Photo Compressor to KB & Resizer',
  company: 'Thetasofts',
  website: 'https://www.thetasofts.com/',
  websiteLabel: 'www.thetasofts.com',
  version: Constants.expoConfig?.version ?? '1.0.0',
  copyrightYear: 2026,
} as const;
