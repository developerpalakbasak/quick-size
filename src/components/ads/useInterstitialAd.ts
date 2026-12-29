import { useCallback, useEffect, useRef, useState } from 'react';

import { ANDROID_TEST_AD_UNITS, getMobileAdsModule } from './adConfig';

// Module-level counter so frequency capping persists across ResultScreen visits
let actionCounter = 0;
const INTERSTITIAL_FREQUENCY = 2;

interface UseInterstitialAdReturn {
  isLoaded: boolean;
  /**
   * Triggers an interstitial ad at most once every 2 Save/Share actions.
   * Safe to call in Expo Go or offline (no-ops cleanly).
   */
  maybeShowInterstitial: () => Promise<void>;
}

export function useInterstitialAd(): UseInterstitialAdReturn {
  const [isLoaded, setIsLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const adRef = useRef<ReturnType<NonNullable<ReturnType<typeof getMobileAdsModule>>['InterstitialAd']['createForAdRequest']> | null>(null);
  const resolverRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const adsModule = getMobileAdsModule();
    if (!adsModule) return;

    const { InterstitialAd, AdEventType, TestIds } = adsModule;
    const unitId = __DEV__ ? TestIds.INTERSTITIAL : ANDROID_TEST_AD_UNITS.INTERSTITIAL;

    const interstitial = InterstitialAd.createForAdRequest(unitId, {
      requestNonPersonalizedAdsOnly: true,
    });
    adRef.current = interstitial;

    const unsubLoaded = interstitial.addAdEventListener(AdEventType.LOADED, () => {
      setIsLoaded(true);
    });

    const unsubClosed = interstitial.addAdEventListener(AdEventType.CLOSED, () => {
      setIsLoaded(false);
      const resolve = resolverRef.current;
      resolverRef.current = null;
      resolve?.();
      setReloadKey((k) => k + 1);
    });

    const unsubError = interstitial.addAdEventListener(AdEventType.ERROR, () => {
      setIsLoaded(false);
      const resolve = resolverRef.current;
      resolverRef.current = null;
      resolve?.();
    });

    interstitial.load();

    return () => {
      unsubLoaded();
      unsubClosed();
      unsubError();
      resolverRef.current = null;
    };
  }, [reloadKey]);

  const maybeShowInterstitial = useCallback(async (): Promise<void> => {
    actionCounter += 1;
    if (actionCounter % INTERSTITIAL_FREQUENCY !== 0) {
      return;
    }

    const adsModule = getMobileAdsModule();
    if (!adsModule || !adRef.current || !isLoaded) {
      return;
    }

    return new Promise<void>((resolve) => {
      resolverRef.current = resolve;
      adRef.current?.show().catch(() => {
        resolverRef.current = null;
        resolve();
      });
    });
  }, [isLoaded]);

  return { isLoaded, maybeShowInterstitial };
}
