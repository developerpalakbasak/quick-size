import { useCallback, useEffect, useRef, useState } from 'react';

import { ANDROID_TEST_AD_UNITS, getMobileAdsModule } from './adConfig';

interface UseRewardedAdReturn {
  isLoaded: boolean;
  isLoading: boolean;
  /**
   * Shows the rewarded ad if loaded.
   * Resolves `true` if the user earned the reward OR if ads are unavailable (offline / Expo Go),
   * and `false` only if the user dismissed the ad before earning the reward.
   */
  showRewardedAd: () => Promise<boolean>;
}

export function useRewardedAd(): UseRewardedAdReturn {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const adRef = useRef<ReturnType<NonNullable<ReturnType<typeof getMobileAdsModule>>['RewardedAd']['createForAdRequest']> | null>(null);
  const resolverRef = useRef<((earned: boolean) => void) | null>(null);
  const earnedRef = useRef(false);

  useEffect(() => {
    const adsModule = getMobileAdsModule();
    if (!adsModule) return;

    const { RewardedAd, RewardedAdEventType, AdEventType, TestIds } = adsModule;
    const unitId = __DEV__ ? TestIds.REWARDED : ANDROID_TEST_AD_UNITS.REWARDED;

    const rewarded = RewardedAd.createForAdRequest(unitId, {
      requestNonPersonalizedAdsOnly: true,
    });
    adRef.current = rewarded;

    const unsubLoaded = rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
      setIsLoaded(true);
      setIsLoading(false);
    });

    const unsubEarned = rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      earnedRef.current = true;
    });

    const unsubClosed = rewarded.addAdEventListener(AdEventType.CLOSED, () => {
      setIsLoaded(false);
      const resolve = resolverRef.current;
      resolverRef.current = null;
      if (resolve) {
        resolve(earnedRef.current);
      }
      earnedRef.current = false;
      setReloadKey((k) => k + 1);
    });

    const unsubError = rewarded.addAdEventListener(AdEventType.ERROR, () => {
      setIsLoaded(false);
      setIsLoading(false);
      const resolve = resolverRef.current;
      resolverRef.current = null;
      if (resolve) {
        // Offline or no fill: do not block core offline functionality
        resolve(true);
      }
    });

    rewarded.load();

    return () => {
      unsubLoaded();
      unsubEarned();
      unsubClosed();
      unsubError();
      resolverRef.current = null;
    };
  }, [reloadKey]);

  const showRewardedAd = useCallback(async (): Promise<boolean> => {
    const adsModule = getMobileAdsModule();
    if (!adsModule || !adRef.current || !isLoaded) {
      return true;
    }

    earnedRef.current = false;
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      adRef.current?.show().catch(() => {
        resolverRef.current = null;
        resolve(true);
      });
    });
  }, [isLoaded]);

  return { isLoaded, isLoading, showRewardedAd };
}
