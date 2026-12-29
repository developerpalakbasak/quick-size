import React, { Component, type ErrorInfo, type ReactNode, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';

import { ADS_ENABLED, ANDROID_TEST_AD_UNITS, getMobileAdsModule, isExpoGo } from './adConfig';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class AdErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Silently swallow ad rendering errors so core offline tools stay usable
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

export function BannerAdFooter() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [adFailed, setAdFailed] = useState(false);

  const adsModule = getMobileAdsModule();

  if (!ADS_ENABLED) {
    return <View style={{ height: insets.bottom }} />;
  }

  if (!adsModule || adFailed) {
    if (__DEV__ && isExpoGo()) {
      return (
        <View
          style={[
            styles.devPlaceholder,
            {
              paddingBottom: Math.max(insets.bottom, 6),
              backgroundColor: theme.backgroundElement,
              borderTopColor: theme.backgroundSelected,
            },
          ]}>
          <Text style={[styles.devText, { color: theme.textSecondary }]}>
            AdMob Banner (Dev Client / Prebuild required)
          </Text>
        </View>
      );
    }
    return <View style={{ height: insets.bottom }} />;
  }

  const { BannerAd, BannerAdSize, TestIds } = adsModule;
  const unitId = __DEV__ ? TestIds.ADAPTIVE_BANNER : ANDROID_TEST_AD_UNITS.ADAPTIVE_BANNER;

  return (
    <AdErrorBoundary fallback={<View style={{ height: insets.bottom }} />}>
      <View
        style={[
          styles.container,
          {
            paddingBottom: insets.bottom,
            backgroundColor: theme.background,
            borderTopColor: theme.backgroundSelected,
          },
        ]}>
        <BannerAd
          unitId={unitId}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={{ requestNonPersonalizedAdsOnly: true }}
          onAdFailedToLoad={() => setAdFailed(true)}
        />
      </View>
    </AdErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  devPlaceholder: {
    width: '100%',
    paddingTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  devText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
