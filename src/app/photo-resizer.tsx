import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useFileConflictPrompt } from '@/components/FileConflictModal';
import { type CropRegion, ImageCropper } from '@/components/ImageCropper';
import { ActionButton, SelectChip, SurfaceCard } from '@/components/ScreenPrimitives';
import { useTheme } from '@/hooks/use-theme';
import { compressToTargetKB, type CompressProgress } from '@/utils/compressToTargetKB';
import { formatBytes, getFileSize, safeDeleteFile } from '@/utils/formatters';
import { addRecentFile } from '@/utils/recentFiles';

interface PickedImage {
  uri: string;
  name: string;
  width: number;
  height: number;
  size: number;
}

type DimensionPresetId = '300x300' | '300x80' | '600x600' | 'custom';

const DIMENSION_PRESETS: {
  id: DimensionPresetId;
  label: string;
  width?: number;
  height?: number;
}[] = [
  { id: '300x300', label: '300×300 Photo', width: 300, height: 300 },
  { id: '300x80', label: '300×80 Signature', width: 300, height: 80 },
  { id: '600x600', label: '600×600 Square', width: 600, height: 600 },
  { id: 'custom', label: 'Custom px' },
];

const TARGET_KB_PRESETS = [50, 100, 200, 500] as const;

function stripExtension(name: string): string {
  const dotIdx = name.lastIndexOf('.');
  return dotIdx > 0 ? name.slice(0, dotIdx) : name;
}

export default function PhotoResizerScreen() {
  const theme = useTheme();
  const [image, setImage] = useState<PickedImage | null>(null);
  const [preset, setPreset] = useState<DimensionPresetId>('300x300');
  const [customWidth, setCustomWidth] = useState('400');
  const [customHeight, setCustomHeight] = useState('400');
  const [cropEnabled, setCropEnabled] = useState(true);
  const [isCropping, setIsCropping] = useState(false);
  const [selectedTargetPreset, setSelectedTargetPreset] = useState<number | 'custom'>(100);
  const [customKB, setCustomKB] = useState('150');
  const [picking, setPicking] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<CompressProgress>({ percent: 0, label: '' });
  const cropRegionRef = useRef<CropRegion | null>(null);
  const { conflictModal, promptFileConflict } = useFileConflictPrompt();

  const handleCropChange = useCallback((region: CropRegion) => {
    cropRegionRef.current = region;
  }, []);

  const handleInteractionStart = useCallback(() => {
    setIsCropping(true);
  }, []);

  const handleInteractionEnd = useCallback(() => {
    setIsCropping(false);
  }, []);

  const handlePickImage = async () => {
    setPicking(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Gallery Access Denied',
          'Please allow photo library access in Settings to select an image.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
        allowsMultipleSelection: false,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      const size = asset.fileSize ?? getFileSize(asset.uri);
      if (size <= 0) {
        Alert.alert('Invalid File', 'Could not read the selected image file.');
        return;
      }

      cropRegionRef.current = null;
      setImage({
        uri: asset.uri,
        name: asset.fileName ?? 'photo.jpg',
        width: asset.width,
        height: asset.height,
        size,
      });

      if (!cropEnabled && asset.width > 0 && asset.height > 0) {
        const w = Math.max(16, Math.round(Number(customWidth.trim()) || 400));
        setCustomWidth(String(w));
        setCustomHeight(String(Math.max(16, Math.round((w * asset.height) / asset.width))));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to open gallery.';
      Alert.alert('Picker Error', message);
    } finally {
      setPicking(false);
    }
  };

  const handleWidthChange = (text: string) => {
    setCustomWidth(text);
    if (!cropEnabled && image && image.width > 0 && image.height > 0) {
      const w = Number(text.trim());
      if (Number.isFinite(w) && w > 0) {
        setCustomHeight(String(Math.max(16, Math.round((w * image.height) / image.width))));
      }
    }
  };

  const handleHeightChange = (text: string) => {
    setCustomHeight(text);
    if (!cropEnabled && image && image.width > 0 && image.height > 0) {
      const h = Number(text.trim());
      if (Number.isFinite(h) && h > 0) {
        setCustomWidth(String(Math.max(16, Math.round((h * image.width) / image.height))));
      }
    }
  };

  const handleToggleCropMode = (next: boolean) => {
    setCropEnabled(next);
    if (!next && image && image.width > 0 && image.height > 0) {
      const w = Math.max(16, Math.round(Number(customWidth.trim()) || 400));
      setCustomWidth(String(w));
      setCustomHeight(String(Math.max(16, Math.round((w * image.height) / image.width))));
    }
  };

  const resolveRawTargetDimensions = (): { width: number; height: number } => {
    const found = DIMENSION_PRESETS.find((p) => p.id === preset);
    if (found && found.width && found.height) {
      return { width: found.width, height: found.height };
    }
    return {
      width: Math.round(Number(customWidth.trim())),
      height: Math.round(Number(customHeight.trim())),
    };
  };

  const resolveDimensions = (): { width: number; height: number } => {
    const target = resolveRawTargetDimensions();
    if (
      !cropEnabled &&
      image &&
      image.width > 0 &&
      image.height > 0 &&
      Number.isFinite(target.width) &&
      Number.isFinite(target.height) &&
      target.width > 0 &&
      target.height > 0
    ) {
      const scale = Math.min(target.width / image.width, target.height / image.height);
      return {
        width: Math.max(16, Math.round(image.width * scale)),
        height: Math.max(16, Math.round(image.height * scale)),
      };
    }
    return target;
  };

  const getTargetKB = (): number => {
    if (selectedTargetPreset !== 'custom') return selectedTargetPreset;
    const parsed = Number(customKB.trim());
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const handleResizeAndCompress = async () => {
    if (!image) {
      Alert.alert('No Image', 'Please select an image first.');
      return;
    }

    const { width, height } = resolveDimensions();
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width < 16 ||
      height < 16 ||
      width > 6000 ||
      height > 6000
    ) {
      Alert.alert(
        'Invalid Dimensions',
        'Width and height must be between 16 px and 6000 px.'
      );
      return;
    }

    const targetKB = getTargetKB();
    if (!Number.isFinite(targetKB) || targetKB < 5 || targetKB > 50000) {
      Alert.alert('Invalid Target Size', 'Enter a target size between 5 KB and 50,000 KB.');
      return;
    }

    setProcessing(true);
    setProgress({ percent: 5, label: cropEnabled ? 'Cropping & resizing image...' : 'Resizing image...' });
    let tempResizedUri: string | null = null;
    try {
      const manipulator = ImageManipulator.manipulate(image.uri);
      const crop = cropRegionRef.current;
      if (cropEnabled && crop && crop.width > 0 && crop.height > 0) {
        const originX = Math.max(0, Math.min(Math.round(crop.originX), image.width - 1));
        const originY = Math.max(0, Math.min(Math.round(crop.originY), image.height - 1));
        const cropW = Math.max(1, Math.min(Math.round(crop.width), image.width - originX));
        const cropH = Math.max(1, Math.min(Math.round(crop.height), image.height - originY));
        manipulator.crop({ originX, originY, width: cropW, height: cropH });
      }
      const rendered = await manipulator
        .resize(cropEnabled ? { width, height } : { width })
        .renderAsync();

      const resized = await rendered.saveAsync({
        compress: 1,
        format: SaveFormat.JPEG,
      });
      tempResizedUri = resized.uri;

      const res = await compressToTargetKB({
        sourceUri: resized.uri,
        targetKB,
        originalWidth: resized.width,
        originalSize: image.size,
        outputFileName: `${stripExtension(image.name)}_${resized.width}x${resized.height}_${Math.round(targetKB)}kb.jpg`,
        onFileConflict: promptFileConflict,
        onProgress: setProgress,
      });

      await addRecentFile({
        name: res.fileName,
        type: 'image',
        tool: 'resize',
        originalSize: res.originalSize,
        outputSize: res.outputSize,
        uri: res.uri,
      });

      router.push({
        pathname: '/result',
        params: {
          uri: res.uri,
          fileName: res.fileName,
          type: 'image',
          originalSize: String(res.originalSize),
          outputSize: String(res.outputSize),
          extraInfo: `${res.width}×${res.height} px · ${res.targetMet ? `Target ${targetKB} KB` : 'Closest possible size'}`,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Resize & compression failed.';
      if (message !== 'Save cancelled.') {
        Alert.alert('Resize Error', message);
      }
    } finally {
      if (tempResizedUri) {
        safeDeleteFile(tempResizedUri);
      }
      setProcessing(false);
    }
  };

  const resolvedTarget = resolveDimensions();
  const hasValidCropDims =
    Number.isFinite(resolvedTarget.width) &&
    Number.isFinite(resolvedTarget.height) &&
    resolvedTarget.width >= 16 &&
    resolvedTarget.height >= 16;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
      scrollEnabled={!isCropping}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      <SurfaceCard style={styles.pickerCard}>
        {image ? (
          <>
            {cropEnabled && hasValidCropDims ? (
              <ImageCropper
                key={image.uri}
                uri={image.uri}
                imageWidth={image.width}
                imageHeight={image.height}
                targetWidth={resolvedTarget.width}
                targetHeight={resolvedTarget.height}
                onCropChange={handleCropChange}
                onInteractionStart={handleInteractionStart}
                onInteractionEnd={handleInteractionEnd}
              />
            ) : (
              <View style={styles.previewWrap}>
                <Image
                  source={{ uri: image.uri }}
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
            )}
            <Text style={[styles.metaText, { color: theme.textSecondary }]}>
              {image.width}×{image.height} px · Original: {formatBytes(image.size)}
            </Text>
          </>
        ) : (
          <View style={styles.emptyPreview}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              Passport Photo &amp; Signature Resizer
            </Text>
            <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
              Resize to exact pixel dimensions and compress to your target KB limit.
            </Text>
          </View>
        )}

        {picking && (
          <View style={styles.pickingRow}>
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={[styles.pickingText, { color: theme.textSecondary }]}>
              Loading selected image...
            </Text>
          </View>
        )}

        <ActionButton
          label={image ? 'Change Image' : 'Pick Image from Gallery'}
          onPress={handlePickImage}
          variant={image ? 'secondary' : 'primary'}
          disabled={processing || picking}
          loading={picking}
        />
      </SurfaceCard>

      <SurfaceCard style={styles.optionsCard}>
        <View style={styles.ratioRow}>
          <View style={styles.ratioTextCol}>
            <Text style={[styles.sectionLabel, { color: theme.text }]}>
              Crop to Resolution
            </Text>
            <Text style={[styles.ratioSub, { color: theme.textSecondary }]}>
              {cropEnabled
                ? 'Drag & zoom to select the exact area to keep'
                : 'Fits full image proportionally without cropping'}
            </Text>
          </View>
          <Switch
            value={cropEnabled}
            onValueChange={handleToggleCropMode}
            trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Text style={[styles.sectionLabel, { color: theme.text }]}>Resolution</Text>
        <View style={styles.chipRow}>
          {DIMENSION_PRESETS.map((item) => (
            <SelectChip
              key={item.id}
              label={item.label}
              selected={preset === item.id}
              onPress={() => setPreset(item.id)}
            />
          ))}
        </View>

        {preset === 'custom' && (
          <View style={styles.customRow}>
            <View style={styles.customCol}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Width (px)</Text>
              <TextInput
                value={customWidth}
                onChangeText={handleWidthChange}
                keyboardType="numeric"
                placeholder="400"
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
            <View style={styles.customCol}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Height (px)</Text>
              <TextInput
                value={customHeight}
                onChangeText={handleHeightChange}
                keyboardType="numeric"
                placeholder="400"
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
          </View>
        )}

        {image ? (
          <Text style={[styles.outputHint, { color: theme.primary }]}>
            {(() => {
              const out = resolveDimensions();
              if (!Number.isFinite(out.width) || !Number.isFinite(out.height)) {
                return 'Enter valid pixel dimensions';
              }
              return `Output resolution: ${out.width} × ${out.height} px`;
            })()}
          </Text>
        ) : null}

        <Text style={[styles.sectionLabel, styles.targetLabel, { color: theme.text }]}>
          Target File Size
        </Text>

        <View style={styles.chipRow}>
          {TARGET_KB_PRESETS.map((kb) => (
            <SelectChip
              key={kb}
              label={`${kb} KB`}
              selected={selectedTargetPreset === kb}
              onPress={() => setSelectedTargetPreset(kb)}
            />
          ))}
          <SelectChip
            label="Custom KB"
            selected={selectedTargetPreset === 'custom'}
            onPress={() => setSelectedTargetPreset('custom')}
          />
        </View>

        {selectedTargetPreset === 'custom' && (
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
        label={processing ? `Processing (${progress.percent}%)...` : 'Resize & Compress'}
        onPress={handleResizeAndCompress}
        disabled={!image}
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
    height: 190,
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
  metaText: {
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '500',
  },
  emptyPreview: {
    paddingVertical: 24,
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
  ratioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  ratioTextCol: {
    flex: 1,
    gap: 2,
  },
  ratioSub: {
    fontSize: 12,
  },
  outputHint: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  targetLabel: {
    marginTop: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  customRow: {
    flexDirection: 'row',
    gap: 12,
  },
  customCol: {
    flex: 1,
    gap: 6,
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
