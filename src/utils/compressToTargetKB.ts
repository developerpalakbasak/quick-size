import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { type FileConflictChoice } from '@/components/FileConflictModal';

import {
  buildNumberedFileName,
  buildOutputFileName,
  ensureFileExtension,
  getFileSize,
  getOutputsDirectory,
  safeDeleteFile,
} from './formatters';

export interface CompressProgress {
  percent: number;
  label: string;
  currentSizeBytes?: number;
}

export interface CompressToTargetOptions {
  sourceUri: string;
  targetKB: number;
  originalWidth?: number;
  originalSize?: number;
  fileNamePrefix?: string;
  outputFileName?: string;
  maxIterations?: number;
  onProgress?: (progress: CompressProgress) => void;
  onFileConflict?: (
    existingName: string,
    suggestedNumberedName: string
  ) => Promise<FileConflictChoice>;
}

export interface CompressToTargetResult {
  uri: string;
  fileName: string;
  originalSize: number;
  outputSize: number;
  width: number;
  height: number;
  iterations: number;
  targetMet: boolean;
}

const SCALE_STEPS = [1, 0.78, 0.58, 0.42, 0.28, 0.18, 0.12, 0.08];

async function renderJpegVariant(
  sourceUri: string,
  compress: number,
  targetWidth?: number
): Promise<{ uri: string; size: number; width: number; height: number }> {
  const ctx = ImageManipulator.manipulate(sourceUri);
  if (targetWidth && targetWidth > 0) {
    ctx.resize({ width: Math.max(64, Math.round(targetWidth)) });
  }
  const rendered = await ctx.renderAsync();
  const saved = await rendered.saveAsync({
    compress: Math.min(1, Math.max(0.05, compress)),
    format: SaveFormat.JPEG,
  });
  let size = getFileSize(saved.uri);
  if (size <= 0) {
    try {
      size = (await new File(saved.uri).bytes()).byteLength;
    } catch {
      size = 0;
    }
  }
  return {
    uri: saved.uri,
    size,
    width: saved.width,
    height: saved.height,
  };
}

/**
 * Compresses an image to JPEG under `targetKB` using a binary search over quality
 * (up to `maxIterations`, default 8) and progressively scaling down width if needed.
 */
export async function compressToTargetKB(
  options: CompressToTargetOptions
): Promise<CompressToTargetResult> {
  const {
    sourceUri,
    targetKB,
    originalWidth,
    originalSize: providedOriginalSize,
    fileNamePrefix,
    outputFileName,
    maxIterations = 8,
    onProgress,
    onFileConflict,
  } = options;

  if (!sourceUri) {
    throw new Error('No source image provided.');
  }
  if (!Number.isFinite(targetKB) || targetKB < 5) {
    throw new Error('Target size must be at least 5 KB.');
  }

  onProgress?.({ percent: 5, label: 'Analyzing image...' });

  const targetBytes = Math.round(targetKB * 1024);
  const originalSize = providedOriginalSize ?? getFileSize(sourceUri);

  // Probe base dimensions if not provided
  let baseWidth = originalWidth ?? 0;
  if (baseWidth <= 0) {
    const probe = await renderJpegVariant(sourceUri, 0.92);
    baseWidth = probe.width;
    safeDeleteFile(probe.uri);
  }

  type VariantCandidate = { uri: string; size: number; width: number; height: number };
  let bestUnderTarget = null as VariantCandidate | null;
  let smallestOverall = null as VariantCandidate | null;
  let totalIterations = 0;

  for (let scaleIndex = 0; scaleIndex < SCALE_STEPS.length; scaleIndex++) {
    const scale = SCALE_STEPS[scaleIndex];
    const scaledWidth = scale < 1 ? Math.max(64, Math.round(baseWidth * scale)) : undefined;

    // Quick floor check: if even minimum quality (0.05) at this scale exceeds targetBytes,
    // skip binary search at this resolution and scale down immediately.
    const floorCandidate = await renderJpegVariant(sourceUri, 0.05, scaledWidth);
    totalIterations += 1;
    if (floorCandidate.size > 0 && floorCandidate.size > targetBytes) {
      if (!smallestOverall || floorCandidate.size < smallestOverall.size) {
        if (smallestOverall && smallestOverall.uri !== bestUnderTarget?.uri) {
          safeDeleteFile(smallestOverall.uri);
        }
        smallestOverall = floorCandidate;
      } else {
        safeDeleteFile(floorCandidate.uri);
      }
      onProgress?.({
        percent: Math.min(90, Math.round(12 + ((scaleIndex + 1) / SCALE_STEPS.length) * 45)),
        label: `Scaling down to ${Math.round(scale * 100)}% to fit under ${targetKB} KB...`,
        currentSizeBytes: smallestOverall?.size,
      });
      continue;
    }

    if (floorCandidate.size > 0 && floorCandidate.size <= targetBytes) {
      if (!bestUnderTarget || floorCandidate.size > bestUnderTarget.size) {
        if (bestUnderTarget && bestUnderTarget.uri !== smallestOverall?.uri) {
          safeDeleteFile(bestUnderTarget.uri);
        }
        bestUnderTarget = floorCandidate;
      } else {
        safeDeleteFile(floorCandidate.uri);
      }
    } else {
      safeDeleteFile(floorCandidate.uri);
    }

    let low = 0.05;
    let high = 1.0;

    for (let i = 0; i < maxIterations; i++) {
      totalIterations += 1;
      const mid = (low + high) / 2;
      const percent = Math.min(92, Math.round(55 + ((i + 1) / maxIterations) * 37));
      onProgress?.({
        percent,
        label:
          scale < 1
            ? `Optimizing at ${Math.round(scale * 100)}% size (${i + 1}/${maxIterations})...`
            : `Optimizing quality for ${targetKB} KB (${i + 1}/${maxIterations})...`,
        currentSizeBytes: bestUnderTarget?.size ?? smallestOverall?.size,
      });

      const candidate = await renderJpegVariant(sourceUri, mid, scaledWidth);
      let kept = false;

      if (candidate.size > 0 && candidate.size <= targetBytes) {
        // Keep the highest-quality variant that still fits under targetBytes
        if (!bestUnderTarget || candidate.size > bestUnderTarget.size) {
          if (bestUnderTarget && bestUnderTarget.uri !== smallestOverall?.uri) {
            safeDeleteFile(bestUnderTarget.uri);
          }
          bestUnderTarget = candidate;
          kept = true;
        }
        low = mid;
      } else {
        if (!smallestOverall || candidate.size < smallestOverall.size) {
          if (smallestOverall && smallestOverall.uri !== bestUnderTarget?.uri) {
            safeDeleteFile(smallestOverall.uri);
          }
          smallestOverall = candidate;
          kept = true;
        }
        high = mid;
      }

      if (!kept) {
        safeDeleteFile(candidate.uri);
      }

      if (high - low < 0.04) {
        break;
      }
    }

    if (bestUnderTarget) {
      break;
    }
  }

  const chosen = bestUnderTarget ?? smallestOverall;
  if (!chosen) {
    throw new Error('Failed to compress the selected image.');
  }

  // Clean up the other candidate if different
  if (bestUnderTarget && smallestOverall && bestUnderTarget.uri !== smallestOverall.uri) {
    safeDeleteFile(smallestOverall.uri);
  }

  onProgress?.({ percent: 96, label: 'Saving compressed image...', currentSizeBytes: chosen.size });

  const outputsDir = getOutputsDirectory();
  let fileName = outputFileName
    ? ensureFileExtension(outputFileName, 'jpg')
    : buildOutputFileName(
        fileNamePrefix ?? `compressed_${Math.round(targetKB)}kb`,
        'jpg'
      );
  let destination = new File(outputsDir, fileName);

  while (destination.exists) {
    const numberedName = buildNumberedFileName(outputsDir, fileName);
    if (!onFileConflict) {
      fileName = numberedName;
      destination = new File(outputsDir, fileName);
      break;
    }

    const choice = await onFileConflict(fileName, numberedName);
    if (choice.action === 'cancel') {
      safeDeleteFile(chosen.uri);
      throw new Error('Save cancelled.');
    }
    if (choice.action === 'replace') {
      destination.delete();
      break;
    }
    if (choice.action === 'numbered') {
      fileName = numberedName;
      destination = new File(outputsDir, fileName);
      break;
    }
    fileName = ensureFileExtension(choice.fileName, 'jpg');
    destination = new File(outputsDir, fileName);
  }

  const chosenFile = new File(chosen.uri);
  await chosenFile.copy(destination);
  safeDeleteFile(chosen.uri);

  onProgress?.({ percent: 100, label: 'Done!', currentSizeBytes: chosen.size });

  return {
    uri: destination.uri,
    fileName,
    originalSize,
    outputSize: getFileSize(destination.uri) || chosen.size,
    width: chosen.width,
    height: chosen.height,
    iterations: totalIterations,
    targetMet: chosen.size <= targetBytes,
  };
}
