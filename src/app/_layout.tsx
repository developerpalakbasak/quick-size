import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View, useColorScheme } from 'react-native';

import { BannerAdFooter } from '@/components/ads/BannerAdFooter';
import { getMobileAdsModule } from '@/components/ads/adConfig';
import { APP_INFO } from '@/constants/appInfo';
import { Colors } from '@/constants/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const palette = isDark ? Colors.dark : Colors.light;

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});

    const adsModule = getMobileAdsModule();
    if (adsModule) {
      adsModule.default().initialize().catch(() => {});
    }
  }, []);

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: palette.background }}>
        <View style={{ flex: 1 }}>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: palette.background },
              headerTintColor: palette.text,
              headerTitleStyle: { fontWeight: '700' },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: palette.background },
            }}>
            <Stack.Screen
              name="index"
              options={{ title: APP_INFO.name, headerShown: false }}
            />
            <Stack.Screen
              name="compress-image"
              options={{ title: 'Compress to Exact KB' }}
            />
            <Stack.Screen
              name="photo-resizer"
              options={{ title: 'Photo & Signature Resizer' }}
            />
            <Stack.Screen
              name="result"
              options={{ title: 'Export Result' }}
            />
            <Stack.Screen
              name="about"
              options={{ title: `About ${APP_INFO.name}` }}
            />
          </Stack>
        </View>
        <BannerAdFooter />
      </View>
    </ThemeProvider>
  );
}
