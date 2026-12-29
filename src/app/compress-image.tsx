import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useFileConflictPrompt } from '@/components/FileConflictModal';
import { ActionButton, SelectChip, SurfaceCard } from '@/components/ScreenPrimitives';
import { useTheme } from '@/hooks/use-theme';
import { compressToTargetKB, type CompressProgress } from '@/utils/compressToTargetKB';
import { formatBytes, getFileSize } from '@/utils/formatters';
import { addRecentFile } from '@/utils/recentFiles';
import type { ResultItem } from './result';

interface PickedImage {
  id: string;
  uri: string;
  name: string;
  width: number;
  height: number;
  size: number;
}

const PRESETS = [50, 100, 200, 500] as const;

function stripExtension(name: string): string {
  const dotIdx = name.lastIndexOf('.');
  return dotIdx > 0 ? name.slice(0, dotIdx) : name;
}

export default function ImageCompressScreen() {
  const theme = useTheme();
  const [images, setImages] = useState<PickedImage[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<number | 'custom'>(100);
  const [customKB, setCustomKB] = useState('150');
  const [picking, setPicking] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<CompressProgress>({ percent: 0, label: '' });
  const { conflictModal, promptFileConflict } = useFileConflictPrompt();

  const handlePickImages = async () => {
    setPicking(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Gallery Access Denied',
          'Please allow photo library access in Settings to select images.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
        allowsMultipleSelection: true,
        selectionLimit: 0,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const valid: PickedImage[] = [];
      for (let i = 0; i < result.assets.length; i++) {
        const asset = result.assets[i];
        const size = asset.fileSize ?? getFileSize(asset.uri);
        if (size <= 0) {
          continue;
        }
        valid.push({
          id: `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`,
          uri: asset.uri,
          name: asset.fileName ?? `Image_${images.length + i + 1}.jpg`,
          width: asset.width,
          height: asset.height,
          size,
        });
      }

      if (valid.length === 0) {
        Alert.alert('Invalid Files', 'Could not read the selected image files.');
        return;
      }

      setImages((prev) => [...prev, ...valid]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to open gallery.';
      Alert.alert('Picker Error', message);
    } finally {
      setPicking(false);
    }
  };

  const removeItem = (id: string) => {
    setImages((prev) => prev.filter((item) => item.id !== id));
  };

  const getTargetKB = (): number => {
    if (selectedPreset !== 'custom') return selectedPreset;
    const parsed = Number(customKB.trim());
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const handleCompress = async () => {
    if (images.length === 0) {
      Alert.alert('No Images', 'Please select at least one image first.');
      return;
    }

    const targetKB = getTargetKB();
    if (!Number.isFinite(targetKB) || targetKB < 5 || targetKB > 50000) {
      Alert.alert('Invalid Target Size', 'Enter a target size between 5 KB and 50,000 KB.');
      return;
    }

    setProcessing(true);
    setProgress({ percent: 2, label: 'Starting compression...' });
    try {
      const results: ResultItem[] = [];
      let applyAllAction: 'numbered' | 'replace' | null = null;

      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        const prefix = images.length > 1 ? `Image ${i + 1}/${images.length}: ` : '';

        const res = await compressToTargetKB({
          sourceUri: item.uri,
          targetKB,
          originalWidth: item.width,
          originalSize: item.size,
          outputFileName: `${stripExtension(item.name)}_${Math.round(targetKB)}kb.jpg`,
          onFileConflict: async (existingName, numberedName) => {
            if (applyAllAction) {
              return { action: applyAllAction };
            }
            const choice = await promptFileConflict(existingName, numberedName, {
              showApplyToAll: images.length > 1,
            });
            if (
              choice.applyToAll &&
              (choice.action === 'numbered' || choice.action === 'replace')
            ) {
              applyAllAction = choice.action;
            }
            return choice;
          },
          onProgress: (p) => {
            const overallPercent = Math.round(((i + p.percent / 100) / images.length) * 100);
            setProgress({
              percent: Math.max(2, Math.min(100, overallPercent)),
              label: `${prefix}${p.label}`,
              currentSizeBytes: p.currentSizeBytes,
            });
          },
        });

        await addRecentFile({
          name: res.fileName,
          type: 'image',
          tool: 'compress',
          originalSize: res.originalSize,
          outputSize: res.outputSize,
          uri: res.uri,
        });

        results.push({
          uri: res.uri,
          fileName: res.fileName,
          originalSize: res.originalSize,
          outputSize: res.outputSize,
          extraInfo: `${res.width}×${res.height} px · ${res.targetMet ? `Target ${targetKB} KB` : 'Closest possible size'}`,
        });
      }

      if (results.length === 1) {
        const only = results[0];
        router.push({
          pathname: '/result',
          params: {
            uri: only.uri,
            fileName: only.fileName,
            type: 'image',
            originalSize: String(only.originalSize),
            outputSize: String(only.outputSize),
            extraInfo: only.extraInfo,
          },
        });
      } else {
        router.push({
          pathname: '/result',
          params: {
            type: 'image',
            items: JSON.stringify(results),
          },
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Compression failed.';
      if (message !== 'Save cancelled.') {
        Alert.alert('Compression Error', message);
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      <SurfaceCard style={styles.pickerCard}>
        {images.length === 0 ? (
          <View style={styles.emptyPreview}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              Select Photos to Compress
            </Text>
            <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
              Pick one or more photos for offline binary-search JPEG compression to hit your exact KB limit.
            </Text>
          </View>
        ) : images.length === 1 ? (
          <>
            <View style={styles.previewWrap}>
              <Image
                source={{ uri: images[0].uri }}
                style={[styles.preview, { backgroundColor: theme.backgroundSelected }]}
                contentFit="contain"
                onLoadStart={() => setPreviewLoading(true)}
                onLoadEnd={() => setPreviewLoading(false)}
              />
              {previewLoading && (
                <View style={styles.previewLoader}>
                  <ActivityIndicator size="large" color={theme.primary} />
                </View>
              )}
            </View>
            <View style={styles.singleMetaRow}>
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>
                {images[0].width}×{images[0].height} px · Original: {formatBytes(images[0].size)}
              </Text>
              <Pressable onPress={() => removeItem(images[0].id)} hitSlop={8}>
                <Text style={[styles.removeText, { color: theme.danger }]}>Remove</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.list}>
            <View style={styles.listHeader}>
              <Text style={[styles.listCount, { color: theme.text }]}>
                {images.length} Images Selected
              </Text>
              <Pressable onPress={() => setImages([])} hitSlop={8} disabled={processing}>
                <Text style={[styles.removeText, { color: theme.danger }]}>Clear All</Text>
              </Pressable>
            </View>
            {images.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.itemRow,
                  {
                    backgroundColor: theme.background,
                    borderColor: theme.border,
                  },
                ]}>
                <Image
                  source={{ uri: item.uri }}
                  style={[styles.thumb, { backgroundColor: theme.backgroundSelected }]}
                  contentFit="cover"
                />
                <View style={styles.itemMeta}>
                  <Text style={[styles.itemName, { color: theme.text }]} numberOfLines={1}>
                    {idx + 1}. {item.name}
                  </Text>
                  <Text style={[styles.itemDetail, { color: theme.textSecondary }]}>
                    {item.width}×{item.height} px · {formatBytes(item.size)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => removeItem(item.id)}
                  disabled={processing}
                  style={[styles.removeBtn, { backgroundColor: theme.dangerSoft }]}>
                  <Text style={[styles.removeBtnText, { color: theme.danger }]}>✕</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {picking && (
          <View style={styles.pickingRow}>
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={[styles.pickingText, { color: theme.textSecondary }]}>
              Loading selected images...
            </Text>
          </View>
        )}

        <ActionButton
          label={images.length === 0 ? 'Pick Images from Gallery' : '+ Add More Images'}
          onPress={handlePickImages}
          variant={images.length === 0 ? 'primary' : 'secondary'}
          disabled={processing || picking}
          loading={picking}
        />
      </SurfaceCard>

      <SurfaceCard style={styles.optionsCard}>
        <Text style={[styles.sectionLabel, { color: theme.text }]}>Target File Size</Text>

        <View style={styles.chipRow}>
          {PRESETS.map((kb) => (
            <SelectChip
              key={kb}
              label={`${kb} KB`}
              selected={selectedPreset === kb}
              onPress={() => setSelectedPreset(kb)}
            />
          ))}
          <SelectChip
            label="Custom KB"
            selected={selectedPreset === 'custom'}
            onPress={() => setSelectedPreset('custom')}
          />
        </View>

        {selectedPreset === 'custom' && (
          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
              Custom target (KB)
            </Text>
            <TextInput
              value={customKB}
              onChangeText={setCustomKB}
              keyboardType="numeric"
              placeholder="e.g. 75"
              placeholderTextColor={theme.textSecondary}
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.background,
                  borderColor: theme.border,
                },
              ]}
            />
          </View>
        )}
      </SurfaceCard>

      {processing && (
        <SurfaceCard style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <Text style={[styles.progressLabel, { color: theme.text }]}>
              {progress.label || 'Compressing...'}
            </Text>
            <Text style={[styles.progressPercent, { color: theme.primary }]}>
              {progress.percent}%
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: theme.primary,
                  width: `${Math.max(4, Math.min(100, progress.percent))}%`,
                },
              ]}
            />
          </View>
          {progress.currentSizeBytes ? (
            <Text style={[styles.progressSub, { color: theme.textSecondary }]}>
              Current best: {formatBytes(progress.currentSizeBytes)}
            </Text>
          ) : null}
        </SurfaceCard>
      )}

      <ActionButton
        label={
          processing
            ? `Compressing (${progress.percent}%)...`
            : images.length > 1
              ? `Compress ${images.length} Images`
              : 'Compress Image'
        }
        onPress={handleCompress}
        disabled={images.length === 0}
        loading={processing}
      />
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
  pickerCard: {
    gap: 12,
  },
  previewWrap: {
    position: 'relative',
  },
  preview: {
    width: '100%',
    height: 210,
    borderRadius: 12,
  },
  previewLoader: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  pickingText: {
    fontSize: 13,
    fontWeight: '600',
  },
  singleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaText: {
    fontSize: 13,
    fontWeight: '500',
  },
  removeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  list: {
    gap: 8,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  listCount: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 8,
    gap: 10,
  },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: 8,
  },
  itemMeta: {
    flex: 1,
  },
  itemName: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
  },
  itemDetail: {
    fontSize: 12,
  },
  removeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  emptyPreview: {
    paddingVertical: 26,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  optionsCard: {
    gap: 14,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '600',
  },
  progressCard: {
    gap: 10,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  progressPercent: {
    fontSize: 14,
    fontWeight: '800',
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressSub: {
    fontSize: 12,
  },
});
