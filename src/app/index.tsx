import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SurfaceCard } from '@/components/ScreenPrimitives';
import { APP_INFO } from '@/constants/appInfo';
import { useTheme } from '@/hooks/use-theme';
import { calculateSavedPercent, formatBytes, getFileSize } from '@/utils/formatters';
import {
  type RecentFileEntry,
  type RecentToolKind,
  clearRecentFiles,
  getRecentFiles,
} from '@/utils/recentFiles';

interface ToolItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  route: '/compress-image' | '/photo-resizer';
}

const TOOLS: ToolItem[] = [
  {
    id: 'compress',
    title: 'Compress to KB',
    subtitle: 'Exact 50, 100, 200 KB or custom size',
    badge: 'KB',
    accent: '#2563EB',
    route: '/compress-image',
  },
  {
    id: 'resize',
    title: 'Photo & Signature',
    subtitle: '300×300, 300×80, 600×600 & custom px',
    badge: 'PX',
    accent: '#7C3AED',
    route: '/photo-resizer',
  },
];

const TOOL_LABELS: Record<RecentToolKind, string> = {
  compress: 'Compressed',
  resize: 'Resized',
};

function formatTimeAgo(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>([]);

  const loadRecent = useCallback(async () => {
    const items = await getRecentFiles();
    setRecentFiles(items);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadRecent();
    }, [loadRecent])
  );

  const handleClearRecent = () => {
    Alert.alert(
      'Clear Recent Files',
      'Remove all entries from your recent files list? Saved files on your device will not be deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            await clearRecentFiles();
            setRecentFiles([]);
          },
        },
      ]
    );
  };

  const handleOpenRecent = (entry: RecentFileEntry) => {
    const currentSize = getFileSize(entry.uri);
    if (currentSize <= 0) {
      Alert.alert(
        'File Unavailable',
        'This temporary file is no longer on disk. Please process it again.'
      );
      return;
    }

    router.push({
      pathname: '/result',
      params: {
        uri: entry.uri,
        fileName: entry.name,
        type: entry.type,
        originalSize: String(entry.originalSize),
        outputSize: String(entry.outputSize),
      },
    });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top + 16, 28) },
      ]}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, { color: theme.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}>
            {APP_INFO.name}
          </Text>
          <Pressable
            onPress={() => router.push('/about')}
            hitSlop={8}
            style={({ pressed }) => [
              styles.aboutPill,
              {
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <Text style={[styles.aboutPillText, { color: theme.textSecondary }]}>
              About
            </Text>
          </Pressable>
        </View>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          {APP_INFO.tagline}
        </Text>
      </View>

      <View style={styles.grid}>
        {TOOLS.map((tool) => (
          <Pressable
            key={tool.id}
            onPress={() => router.push(tool.route)}
            style={({ pressed }) => [
              styles.toolCard,
              {
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
                opacity: pressed ? 0.84 : 1,
              },
            ]}>
            <View style={[styles.badgeBox, { backgroundColor: tool.accent }]}>
              <Text style={styles.badgeText}>{tool.badge}</Text>
            </View>
            <Text style={[styles.toolTitle, { color: theme.text }]} numberOfLines={2}>
              {tool.title}
            </Text>
            <Text
              style={[styles.toolSubtitle, { color: theme.textSecondary }]}
              numberOfLines={2}>
              {tool.subtitle}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.recentHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Files</Text>
        {recentFiles.length > 0 && (
          <Pressable onPress={handleClearRecent} hitSlop={8}>
            <Text style={[styles.clearText, { color: theme.primary }]}>Clear</Text>
          </Pressable>
        )}
      </View>

      {recentFiles.length === 0 ? (
        <SurfaceCard style={styles.emptyCard}>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>
            No processed files yet
          </Text>
          <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Choose a tool above to compress an image or resize a passport photo.
          </Text>
        </SurfaceCard>
      ) : (
        <View style={styles.recentList}>
          {recentFiles.map((item) => {
            const saved = calculateSavedPercent(item.originalSize, item.outputSize);
            return (
              <Pressable
                key={item.id}
                onPress={() => handleOpenRecent(item)}
                style={({ pressed }) => [
                  styles.recentRow,
                  {
                    backgroundColor: theme.backgroundElement,
                    borderColor: theme.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <View
                  style={[
                    styles.typeTag,
                    {
                      backgroundColor: theme.primarySoft,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.typeTagText,
                      {
                        color: theme.primary,
                      },
                    ]}>
                    JPG
                  </Text>
                </View>

                <View style={styles.recentMeta}>
                  <Text style={[styles.recentName, { color: theme.text }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.recentDetail, { color: theme.textSecondary }]}>
                    {TOOL_LABELS[item.tool]} · {formatBytes(item.originalSize)} →{' '}
                    {formatBytes(item.outputSize)} · {formatTimeAgo(item.timestamp)}
                  </Text>
                </View>

                {saved > 0 && (
                  <View style={[styles.savedBadge, { backgroundColor: theme.successSoft }]}>
                    <Text style={[styles.savedBadgeText, { color: theme.success }]}>
                      -{saved}%
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        <Text style={[styles.footerBrand, { color: theme.textSecondary }]}>
          {APP_INFO.name} v{APP_INFO.version} · by {APP_INFO.company}
        </Text>
        <Pressable
          onPress={() => {
            void Linking.openURL(APP_INFO.website).catch(() => {});
          }}
          hitSlop={8}>
          <Text style={[styles.footerLink, { color: theme.primary }]}>
            {APP_INFO.websiteLabel}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 28,
  },
  header: {
    marginBottom: 22,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  aboutPill: {
    flexShrink: 0,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  aboutPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    flex: 1,
    flexShrink: 1,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 4,
  },
  grid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    marginBottom: 26,
  },
  toolCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    minHeight: 142,
  },
  badgeBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  toolTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  toolSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  clearText: {
    fontSize: 14,
    fontWeight: '600',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  recentList: {
    gap: 10,
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  typeTag: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeTagText: {
    fontSize: 12,
    fontWeight: '800',
  },
  recentMeta: {
    flex: 1,
  },
  recentName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  recentDetail: {
    fontSize: 12,
  },
  savedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  savedBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    marginTop: 28,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 4,
  },
  footerBrand: {
    fontSize: 12,
    fontWeight: '600',
  },
  footerLink: {
    fontSize: 12,
    fontWeight: '700',
  },
});
