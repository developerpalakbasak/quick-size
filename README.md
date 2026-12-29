# Quick Size

**Quick Size** is a fast, 100% offline photo compressor and passport/signature resizer built by **[Thetasofts](https://www.thetasofts.com/)**.

All image processing happens locally on your device — no photos are ever uploaded to any server.

## Features

- **Compress to Exact KB (Batch Supported)**
  - Pick one or multiple images from your gallery.
  - Choose preset targets (`50 KB`, `100 KB`, `200 KB`, `500 KB`) or enter a custom KB limit.
  - Uses offline binary-search JPEG compression with automatic progressive scaling to hit the target size.
  - Live progress indicator for single and batch runs.
- **Photo & Signature Resizer with Crop & Zoom**
  - Built-in presets (`300×300 Photo`, `300×80 Signature`, `600×600 Square`) and independent `Custom px` dimensions.
  - Interactive crop rectangle that matches the selected resolution's exact aspect ratio.
  - Smooth drag-to-position, pinch-to-zoom, and `−` / `+` zoom controls (`1.0×`–`5.0×`) with Reset.
  - Option to toggle **Crop to Resolution** off to fit the full image proportionally.
  - Combined resize + target KB compression in one step.
- **Smart File Conflict Handling**
  - When a file with the same name already exists in the app outputs or `Pictures/Image Compressor`, choose to **Add Numbered**, **Save with Custom Name**, **Replace Existing File**, or **Cancel**.
  - Includes an **Apply to all** checkbox for multi-image batches.
- **Save, Share & Recent Files**
  - Save single or batch results directly to `Pictures/Image Compressor`.
  - Share individual images quickly via the system share sheet.
  - Keeps a local list of recently processed files on the home screen.
- **Light & Dark Theme**
  - Automatically adapts to the device appearance.
- **Optional Ads Toggle**
  - Controlled via `EXPO_PUBLIC_IS_SHOW_ADS` in `.env` (`true` / `false`).

## App Details

| Field | Value |
| --- | --- |
| App Name | Quick Size |
| Company | Thetasofts |
| Website | [https://www.thetasofts.com/](https://www.thetasofts.com/) |
| Version | 1.0.0 |
| Package / Bundle ID | `com.thetasofts.quicksize` |
| URL Scheme | `quicksize` |

## Tech Stack

- **Expo SDK 58** & **React Native 0.88**
- **Expo Router** (typed routes)
- **TypeScript 6** & **React 19** (React Compiler enabled)
- `expo-image`, `expo-image-picker`, `expo-image-manipulator`, `expo-file-system`, `expo-media-library`, `expo-sharing`
- `react-native-google-mobile-ads` (guarded for Expo Go, Web, and `.env` toggle)

## Development Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure `.env`:
   ```env
   EXPO_PUBLIC_IS_SHOW_ADS=false
   ```
   Set to `true` when testing or shipping with ads, then restart Metro (`npx expo start --clear`).

3. Run on Android:
   ```bash
   npm run android
   ```

4. Verify types and linting:
   ```bash
   npx tsc --noEmit
   npx expo lint
   ```

## Pre-Launch Checklist

- [ ] Replace the test AdMob `androidAppId` in `app.json` and test ad unit IDs in `src/components/ads/adConfig.ts` with production IDs (and add `iosAppId` before any iOS release).
- [ ] Configure a production Android release keystore in `android/app/build.gradle` (or build with EAS Build).
- [ ] Replace template icon/splash images in `assets/images/` with final **Quick Size** branding assets if not yet updated.
- [ ] Optionally remove unused dependencies left over from the split PDF tools (`pdf-lib`, `expo-document-picker`) and unused `src/components/ads/useRewardedAd.ts`.
- [ ] Review Android permissions in `android/app/src/main/AndroidManifest.xml` (e.g. `RECORD_AUDIO`, `READ_MEDIA_AUDIO`, `READ_MEDIA_VIDEO`, `SYSTEM_ALERT_WINDOW` added by template/dependencies) before Play Store submission.
- [ ] Set `EXPO_PUBLIC_IS_SHOW_ADS=true` in production build config if shipping with ads enabled.

---

© 2026 [Thetasofts](https://www.thetasofts.com/). All rights reserved.
