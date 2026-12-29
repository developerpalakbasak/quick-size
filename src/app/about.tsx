import * as Linking from 'expo-linking';
import React from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ActionButton, SurfaceCard } from '@/components/ScreenPrimitives';
import { APP_INFO } from '@/constants/appInfo';
import { useTheme } from '@/hooks/use-theme';

const FEATURES = [
  {
    title: 'Compress to Exact KB',
    description:
      'Compress single or multiple photos offline to hit 50, 100, 200, 500 KB or any custom target size.',
  },
  {
    title: 'Photo & Signature Resizer',
    description:
      'Crop with an exact-ratio frame, pinch or tap to zoom, and resize to 300×300, 300×80, 600×600, or custom pixels.',
  },
  {
    title: 'Smart File Handling',
    description:
      'Resolve duplicate filenames with numbered copies, custom names, replace, and Apply to All for batches.',
  },
  {
    title: '100% Private & Offline',
    description:
      'Every photo is processed directly on your device. No images are uploaded to external servers.',
  },
];

export default function AboutScreen() {
  const theme = useTheme();

  const handleOpenWebsite = async () => {
    try {
      const supported = await Linking.canOpenURL(APP_INFO.website);
      if (supported) {
        await Linking.openURL(APP_INFO.website);
      } else {
        Alert.alert('Website', APP_INFO.website);
      }
    } catch {
      Alert.alert('Unable to Open Link', `Please visit ${APP_INFO.website}`);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <SurfaceCard style={styles.heroCard}>
        <View style={[styles.badge, { backgroundColor: theme.successSoft }]}>
          <Text style={[styles.badgeText, { color: theme.success }]}>
            100% OFFLINE • YOUR DATA IS SAFE
          </Text>
        </View>
        <Text style={[styles.appName, { color: theme.text }]}>{APP_INFO.name}</Text>
        <Text style={[styles.tagline, { color: theme.textSecondary }]}>
          {APP_INFO.tagline}
        </Text>
        <Text style={[styles.version, { color: theme.textSecondary }]}>
          Version {APP_INFO.version}
        </Text>
      </SurfaceCard>

      <SurfaceCard
        style={{
          ...styles.privacyCard,
          backgroundColor: theme.primarySoft,
          borderColor: theme.primary,
        }}>
        <Text style={[styles.privacyTitle, { color: theme.text }]}>
          Your Photos Stay Private
        </Text>
        <Text style={[styles.privacyText, { color: theme.textSecondary }]}>
          Quick Size works completely without the internet. Your photos are never sent,
          uploaded, or saved on any server — everything happens safely right on your phone.
        </Text>
        <View style={styles.privacyPoints}>
          <Text style={[styles.privacyPoint, { color: theme.text }]}>
            • Works offline anytime, even without mobile data or Wi-Fi
          </Text>
          <Text style={[styles.privacyPoint, { color: theme.text }]}>
            • No sign-up, no account, and no cloud uploads
          </Text>
          <Text style={[styles.privacyPoint, { color: theme.text }]}>
            • Only you can see and save your photos
          </Text>
        </View>
      </SurfaceCard>

      <SurfaceCard style={styles.sectionCard}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Key Features</Text>
        <View style={styles.featureList}>
          {FEATURES.map((feature) => (
            <View key={feature.title} style={styles.featureItem}>
              <Text style={[styles.featureTitle, { color: theme.text }]}>
                {feature.title}
              </Text>
              <Text style={[styles.featureDesc, { color: theme.textSecondary }]}>
                {feature.description}
              </Text>
            </View>
          ))}
        </View>
      </SurfaceCard>

      <SurfaceCard style={styles.sectionCard}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Developed By</Text>
        <Text style={[styles.companyName, { color: theme.primary }]}>
          {APP_INFO.company}
        </Text>
        <Text style={[styles.featureDesc, { color: theme.textSecondary }]}>
          Visit our website for product updates, support, and more apps from {APP_INFO.company}.
        </Text>
        <ActionButton
          label={`Visit ${APP_INFO.websiteLabel}`}
          onPress={handleOpenWebsite}
        />
      </SurfaceCard>

      <Text style={[styles.footerText, { color: theme.textSecondary }]}>
        © {APP_INFO.copyrightYear} {APP_INFO.company}. All rights reserved.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 18,
    gap: 16,
    paddingBottom: 32,
  },
  heroCard: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 6,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  appName: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  tagline: {
    fontSize: 14,
    textAlign: 'center',
  },
  version: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  privacyCard: {
    gap: 8,
  },
  privacyTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  privacyText: {
    fontSize: 13,
    lineHeight: 19,
  },
  privacyPoints: {
    gap: 4,
    marginTop: 2,
  },
  privacyPoint: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  sectionCard: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  featureList: {
    gap: 12,
  },
  featureItem: {
    gap: 3,
  },
  featureTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  featureDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  companyName: {
    fontSize: 20,
    fontWeight: '800',
  },
  footerText: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
});
