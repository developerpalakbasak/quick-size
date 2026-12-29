import { Directory, File } from 'expo-file-system';
import { Image } from 'expo-image';
import { Album, Asset, Query, requestPermissionsAsync } from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type FileConflictChoice, useFileConflictPrompt } from '@/components/FileConflictModal';
import { ActionButton, SurfaceCard } from '@/components/ScreenPrimitives';
import { useInterstitialAd } from '@/components/ads/useInterstitialAd';
import { useTheme } from '@/hooks/use-theme';
import {
  calculateSavedPercent,
  ensureFileExtension,
  formatBytes,
  getFileSize,
  getOutputsDirectory,
  safeDeleteFile,
} from '@/utils/formatters';

export interface ResultItem {
  uri: string;
  fileName: string;
  originalSize: number;
  outputSize: number;
  extraInfo?: string;
}

export default function ResultScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{
    uri?: string;
    fileName?: string;
    type?: 'image' | 'pdf';
    originalSize?: string;
    outputSize?: string;
    extraInfo?: string;
    items?: string;
  }>();

  const { maybeShowInterstitial } = useInterstitialAd();
  const [saving, setSaving] = useState(false);
  const [sharingUri, setSharingUri] = useState<string | null>(null);
  const { conflictModal, promptFileConflict } = useFileConflictPrompt();

  const items = useMemo<ResultItem[]>(() => {
    if (params.items) {
      try {
        const parsed = JSON.parse(params.items) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter(
            (entry): entry is ResultItem =>
              typeof entry === 'object' &&
              entry !== null &&
              typeof (entry as ResultItem).uri === 'string' &&
              typeof (entry as ResultItem).fileName === 'string'
          );
        }
      } catch {
        // Fallback to single-item params below
      }
    }

    const singleUri = params.uri ?? '';
    if (!singleUri) return [];
    const singleOutput = Number(params.outputSize ?? 0) || getFileSize(singleUri);
    return [
      {
        uri: singleUri,
        fileName: params.fileName ?? 'quicksize_output',
        originalSize: Number(params.originalSize ?? 0),
        outputSize: singleOutput,
        extraInfo: params.extraInfo,
      },
    ];
  }, [params.extraInfo, params.fileName, params.items, params.originalSize, params.outputSize, params.uri]);

  const isBatch = items.length > 1;
  const primaryItem = items[0];
  const fileType = params.type === 'pdf' ? 'pdf' : 'image';
  const totalOriginalSize = items.reduce((sum, item) => sum + (item.originalSize || 0), 0);
  const totalOutputSize = items.reduce(
    (sum, item) => sum + (item.outputSize || getFileSize(item.uri)),
    0
  );
  const savedPercent = calculateSavedPercent(totalOriginalSize, totalOutputSize);

  const handleSaveToDevice = async () => {
    if (items.length === 0) {
      Alert.alert('Missing File', 'No output file was found to save.');
      return;
    }

    setSaving(true);
    try {
      if (fileType === 'image') {
        const permission = await requestPermissionsAsync(false);
        if (!permission.granted) {
          Alert.alert(
            'Permission Required',
            'Please allow media library access in Settings to save photos to your gallery.'
          );
          return;
        }
        const albumName = 'Image Compressor';
        let existingAlbum = await Album.get(albumName);
        const existingByName = new Map<string, string>();
        if (existingAlbum) {
          const existingMeta = await new Query().album(existingAlbum).exeForMetadata();
          for (const meta of existingMeta) {
            if (meta.filename) {
              existingByName.set(meta.filename.toLowerCase(), meta.id);
            }
          }
        }

        const getNextNumberedName = (name: string): string => {
          const dotIdx = name.lastIndexOf('.');
          const base = dotIdx > 0 ? name.slice(0, dotIdx) : name;
          const ext = dotIdx > 0 ? name.slice(dotIdx) : '';
          let idx = 1;
          while (idx < 10000) {
            const candidate = `${base} (${idx})${ext}`;
            if (!existingByName.has(candidate.toLowerCase())) {
              return candidate;
            }
            idx += 1;
          }
          return `${base}_${Date.now()}${ext}`;
        };

        let savedCount = 0;
        let applyAllAction: 'numbered' | 'replace' | null = null;
        for (const item of items) {
          let targetName = item.fileName;

          while (existingByName.has(targetName.toLowerCase())) {
            const numberedName = getNextNumberedName(targetName);
            const choice: FileConflictChoice = applyAllAction
              ? { action: applyAllAction }
              : await promptFileConflict(targetName, numberedName, {
                  showApplyToAll: items.length > 1,
                });

            if (
              !applyAllAction &&
              choice.applyToAll &&
              (choice.action === 'numbered' || choice.action === 'replace')
            ) {
              applyAllAction = choice.action;
            }

            if (choice.action === 'cancel') {
              if (savedCount > 0) {
                Alert.alert(
                  'Partially Saved',
                  `Saved ${savedCount} of ${items.length} images to Pictures/${albumName}.`
                );
              }
              return;
            }

            if (choice.action === 'replace') {
              const existingAssetId = existingByName.get(targetName.toLowerCase());
              if (existingAssetId) {
                await new Asset(existingAssetId).delete();
                existingByName.delete(targetName.toLowerCase());
              }
              break;
            }

            if (choice.action === 'numbered') {
              targetName = numberedName;
              break;
            }

            targetName = ensureFileExtension(choice.fileName, 'jpg');
          }

          let sourceUri = item.uri;
          let tempRenamedUri: string | null = null;
          if (targetName !== item.fileName) {
            const renamedFile = new File(getOutputsDirectory(), targetName);
            if (renamedFile.exists) {
              renamedFile.delete();
            }
            await new File(item.uri).copy(renamedFile);
            sourceUri = renamedFile.uri;
            tempRenamedUri = renamedFile.uri;
          }

          try {
            const asset = await Asset.create(sourceUri);
            if (existingAlbum) {
              await existingAlbum.add(asset);
            } else {
              existingAlbum = await Album.create(albumName, [asset], true);
            }
            existingByName.set(targetName.toLowerCase(), asset.id);
            savedCount += 1;
          } finally {
            if (tempRenamedUri) {
              safeDeleteFile(tempRenamedUri);
            }
          }
        }

        await maybeShowInterstitial();
        Alert.alert(
          'Saved to Gallery',
          isBatch
            ? `${savedCount} images have been saved to Pictures/${albumName}.`
            : `${primaryItem.fileName} has been saved to Pictures/${albumName}.`
        );
      } else if (primaryItem) {
        const pickedDir = await Directory.pickDirectoryAsync();
        const srcFile = new File(primaryItem.uri);
        if (!srcFile.exists) {
          Alert.alert('File Missing', 'The generated PDF could not be found.');
          return;
        }
        const bytes = await srcFile.bytes();
        const targetFile = pickedDir.createFile(primaryItem.fileName, 'application/pdf');
        await targetFile.write(bytes);
        await maybeShowInterstitial();
        Alert.alert('PDF Saved', `${primaryItem.fileName} was saved to your chosen folder.`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save file.';
      // Android SAF picker throws or cancels if user backs out
      if (!message.toLowerCase().includes('cancel')) {
        Alert.alert('Save Failed', message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleShareItem = async (item: ResultItem) => {
    if (!item.uri) {
      Alert.alert('Missing File', 'No output file was found to share.');
      return;
    }

    setSharingUri(item.uri);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Sharing Unavailable', 'Sharing is not supported on this device.');
        return;
      }

      await Sharing.shareAsync(item.uri, {
        mimeType: fileType === 'pdf' ? 'application/pdf' : 'image/jpeg',
        dialogTitle: `Share ${item.fileName}`,
      });
      await maybeShowInterstitial();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to share file.';
      Alert.alert('Share Failed', message);
    } finally {
      setSharingUri(null);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      {!isBatch && primaryItem ? (
        <SurfaceCard style={styles.previewCard}>
          {fileType === 'image' && primaryItem.uri ? (
            <Image
              source={{ uri: primaryItem.uri }}
              style={[styles.previewImage, { backgroundColor: theme.backgroundSelected }]}
              contentFit="contain"
            />
          ) : (
            <View style={[styles.pdfPreview, { backgroundColor: theme.warningSoft }]}>
              <Text style={[styles.pdfBadge, { color: theme.warning }]}>PDF READY</Text>
              <Text style={[styles.pdfTitle, { color: theme.text }]} numberOfLines={2}>
                {primaryItem.fileName}
              </Text>
            </View>
          )}
          <Text style={[styles.fileName, { color: theme.text }]} numberOfLines={1}>
            {primaryItem.fileName}
          </Text>
          {primaryItem.extraInfo ? (
            <Text style={[styles.extraInfo, { color: theme.textSecondary }]}>
              {primaryItem.extraInfo}
            </Text>
          ) : null}
        </SurfaceCard>
      ) : (
        <View style={styles.batchList}>
          {items.map((item, index) => {
            const itemSaved = calculateSavedPercent(item.originalSize, item.outputSize);
            return (
              <SurfaceCard key={`${item.uri}_${index}`} style={styles.batchItemCard}>
                <Image
                  source={{ uri: item.uri }}
                  style={[styles.batchThumb, { backgroundColor: theme.backgroundSelected }]}
                  contentFit="cover"
                />
                <View style={styles.batchMeta}>
                  <Text style={[styles.batchName, { color: theme.text }]} numberOfLines={1}>
                    {item.fileName}
                  </Text>
                  <Text style={[styles.batchDetail, { color: theme.textSecondary }]}>
                    {formatBytes(item.originalSize)} → {formatBytes(item.outputSize)}
                    {itemSaved > 0 ? ` (-${itemSaved}%)` : ''}
                  </Text>
                  {item.extraInfo ? (
                    <Text style={[styles.batchExtra, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.extraInfo}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => handleShareItem(item)}
                  disabled={sharingUri !== null}
                  style={({ pressed }) => [
                    styles.shareChip,
                    {
                      backgroundColor: theme.primarySoft,
                      opacity: pressed || sharingUri === item.uri ? 0.65 : 1,
                    },
                  ]}>
                  <Text style={[styles.shareChipText, { color: theme.primary }]}>
                    {sharingUri === item.uri ? '...' : 'Share'}
                  </Text>
                </Pressable>
              </SurfaceCard>
            );
          })}
        </View>
      )}

      <SurfaceCard style={styles.statsCard}>
        <View style={styles.statRow}>
          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
              {isBatch ? 'Total Original' : 'Original Size'}
            </Text>
            <Text style={[styles.statValue, { color: theme.text }]}>
              {formatBytes(totalOriginalSize)}
            </Text>
          </View>

          <Text style={[styles.arrow, { color: theme.textSecondary }]}>→</Text>

          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
              {isBatch ? 'Total New' : 'New Size'}
            </Text>
            <Text style={[styles.statValue, { color: theme.primary }]}>
              {formatBytes(totalOutputSize)}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.savingsBanner,
            {
              backgroundColor: savedPercent > 0 ? theme.successSoft : theme.primarySoft,
            },
          ]}>
          <Text
            style={[
              styles.savingsText,
              { color: savedPercent > 0 ? theme.success : theme.primary },
            ]}>
            {savedPercent > 0
              ? `${savedPercent}% smaller (${formatBytes(Math.max(0, totalOriginalSize - totalOutputSize))} saved)`
              : `Output ready (${formatBytes(totalOutputSize)})`}
          </Text>
        </View>
      </SurfaceCard>

      <View style={styles.actions}>
        <ActionButton
          label={
            fileType === 'image'
              ? isBatch
                ? `Save All ${items.length} to Gallery`
                : 'Save to Gallery'
              : 'Save PDF to Folder'
          }
          onPress={handleSaveToDevice}
          loading={saving}
        />
        {!isBatch && primaryItem ? (
          <ActionButton
            label="Share File"
            onPress={() => handleShareItem(primaryItem)}
            variant="secondary"
            loading={sharingUri === primaryItem.uri}
          />
        ) : null}
        <ActionButton
          label="Back to Home"
          onPress={() => router.replace('/')}
          variant="outline"
        />
      </View>
      {conflictModal}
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
  previewCard: {
    alignItems: 'center',
  },
  previewImage: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    marginBottom: 12,
  },
  pdfPreview: {
    width: '100%',
    height: 150,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    marginBottom: 12,
  },
  pdfBadge: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  pdfTitle: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  fileName: {
    fontSize: 14,
    fontWeight: '700',
  },
  extraInfo: {
    fontSize: 12,
    marginTop: 4,
  },
  batchList: {
    gap: 10,
  },
  batchItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
  },
  batchThumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
  },
  batchMeta: {
    flex: 1,
    gap: 2,
  },
  batchName: {
    fontSize: 13,
    fontWeight: '700',
  },
  batchDetail: {
    fontSize: 12,
    fontWeight: '600',
  },
  batchExtra: {
    fontSize: 11,
  },
  shareChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  shareChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statsCard: {
    gap: 14,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  arrow: {
    fontSize: 20,
    fontWeight: '700',
    paddingHorizontal: 8,
  },
  savingsBanner: {
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  savingsText: {
    fontSize: 13,
    fontWeight: '700',
  },
  actions: {
    gap: 10,
  },
});
