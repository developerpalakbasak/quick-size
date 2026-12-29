import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useTheme } from '@/hooks/use-theme';

export interface CropRegion {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

interface ImageCropperProps {
  uri: string;
  imageWidth: number;
  imageHeight: number;
  targetWidth: number;
  targetHeight: number;
  onCropChange: (region: CropRegion) => void;
  onInteractionStart?: () => void;
  onInteractionEnd?: () => void;
}

const VIEWPORT_HEIGHT = 280;
const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getTouchDistance(
  touches: readonly { pageX: number; pageY: number }[]
): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.hypot(dx, dy);
}

export function ImageCropper({
  uri,
  imageWidth,
  imageHeight,
  targetWidth,
  targetHeight,
  onCropChange,
  onInteractionStart,
  onInteractionEnd,
}: ImageCropperProps) {
  const theme = useTheme();
  const [viewportWidth, setViewportWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [loading, setLoading] = useState(false);

  const safeTargetW = Math.max(16, Number.isFinite(targetWidth) ? targetWidth : 300);
  const safeTargetH = Math.max(16, Number.isFinite(targetHeight) ? targetHeight : 300);
  const cropAspect = safeTargetW / safeTargetH;

  const cropBox = useMemo(() => {
    if (viewportWidth <= 0) {
      return { width: 200, height: 200, left: 0, top: 0 };
    }
    const maxW = Math.max(80, viewportWidth - 36);
    const maxH = VIEWPORT_HEIGHT - 36;
    let width: number;
    let height: number;
    if (maxW / maxH > cropAspect) {
      height = maxH;
      width = height * cropAspect;
    } else {
      width = maxW;
      height = width / cropAspect;
    }
    return {
      width,
      height,
      left: (viewportWidth - width) / 2,
      top: (VIEWPORT_HEIGHT - height) / 2,
    };
  }, [cropAspect, viewportWidth]);

  const baseScale = useMemo(() => {
    if (imageWidth <= 0 || imageHeight <= 0) return 1;
    return Math.max(cropBox.width / imageWidth, cropBox.height / imageHeight);
  }, [cropBox.height, cropBox.width, imageHeight, imageWidth]);

  const displayScale = baseScale * zoom;
  const dispW = imageWidth * displayScale;
  const dispH = imageHeight * displayScale;
  const maxPanX = Math.max(0, (dispW - cropBox.width) / 2);
  const maxPanY = Math.max(0, (dispH - cropBox.height) / 2);

  const clampedPanX = clamp(pan.x, -maxPanX, maxPanX);
  const clampedPanY = clamp(pan.y, -maxPanY, maxPanY);

  // Emit crop region whenever geometry changes
  useEffect(() => {
    if (viewportWidth <= 0 || imageWidth <= 0 || imageHeight <= 0 || displayScale <= 0) {
      return;
    }
    const relX = (dispW - cropBox.width) / 2 - clampedPanX;
    const relY = (dispH - cropBox.height) / 2 - clampedPanY;

    const originX = clamp(Math.round(relX / displayScale), 0, Math.max(0, imageWidth - 1));
    const originY = clamp(Math.round(relY / displayScale), 0, Math.max(0, imageHeight - 1));
    const width = clamp(
      Math.round(cropBox.width / displayScale),
      1,
      imageWidth - originX
    );
    const height = clamp(
      Math.round(cropBox.height / displayScale),
      1,
      imageHeight - originY
    );

    onCropChange({ originX, originY, width, height });
  }, [
    clampedPanX,
    clampedPanY,
    cropBox.height,
    cropBox.width,
    dispH,
    dispW,
    displayScale,
    imageHeight,
    imageWidth,
    onCropChange,
    viewportWidth,
  ]);

  const stateRef = useRef({
    zoom: 1,
    panX: 0,
    panY: 0,
    baseScale: 1,
    cropW: 200,
    cropH: 200,
    imageWidth,
    imageHeight,
  });

  useEffect(() => {
    stateRef.current = {
      zoom,
      panX: clampedPanX,
      panY: clampedPanY,
      baseScale,
      cropW: cropBox.width,
      cropH: cropBox.height,
      imageWidth,
      imageHeight,
    };
  }, [baseScale, clampedPanX, clampedPanY, cropBox.height, cropBox.width, imageHeight, imageWidth, zoom]);

  const callbacksRef = useRef({ onInteractionStart, onInteractionEnd });
  useEffect(() => {
    callbacksRef.current = { onInteractionStart, onInteractionEnd };
  }, [onInteractionEnd, onInteractionStart]);

  const gestureStartRef = useRef({
    pageX: 0,
    pageY: 0,
    panX: 0,
    panY: 0,
    zoom: 1,
    pinchDist: 0,
    wasPinching: false,
  });

  const handleResponderGrant = useCallback((evt: GestureResponderEvent) => {
    callbacksRef.current.onInteractionStart?.();
    const touches = evt.nativeEvent.touches;
    const first = touches[0];
    gestureStartRef.current = {
      pageX: first?.pageX ?? 0,
      pageY: first?.pageY ?? 0,
      panX: stateRef.current.panX,
      panY: stateRef.current.panY,
      zoom: stateRef.current.zoom,
      pinchDist: getTouchDistance(touches),
      wasPinching: touches.length >= 2,
    };
  }, []);

  const handleResponderMove = useCallback((evt: GestureResponderEvent) => {
    const touches = evt.nativeEvent.touches;
    const s = stateRef.current;

    if (touches.length >= 2) {
      const dist = getTouchDistance(touches);
      if (!gestureStartRef.current.wasPinching || gestureStartRef.current.pinchDist <= 0) {
        gestureStartRef.current.pinchDist = dist;
        gestureStartRef.current.zoom = s.zoom;
        gestureStartRef.current.panX = s.panX;
        gestureStartRef.current.panY = s.panY;
        gestureStartRef.current.wasPinching = true;
        return;
      }
      const nextZoom = clamp(
        gestureStartRef.current.zoom * (dist / gestureStartRef.current.pinchDist),
        MIN_ZOOM,
        MAX_ZOOM
      );
      const nextScale = s.baseScale * nextZoom;
      const mX = Math.max(0, (s.imageWidth * nextScale - s.cropW) / 2);
      const mY = Math.max(0, (s.imageHeight * nextScale - s.cropH) / 2);
      setZoom(nextZoom);
      setPan({
        x: clamp(gestureStartRef.current.panX, -mX, mX),
        y: clamp(gestureStartRef.current.panY, -mY, mY),
      });
      return;
    }

    const first = touches[0];
    if (!first) return;

    if (gestureStartRef.current.wasPinching) {
      gestureStartRef.current.wasPinching = false;
      gestureStartRef.current.pageX = first.pageX;
      gestureStartRef.current.pageY = first.pageY;
      gestureStartRef.current.panX = s.panX;
      gestureStartRef.current.panY = s.panY;
      return;
    }

    const dx = first.pageX - gestureStartRef.current.pageX;
    const dy = first.pageY - gestureStartRef.current.pageY;
    const curScale = s.baseScale * s.zoom;
    const mX = Math.max(0, (s.imageWidth * curScale - s.cropW) / 2);
    const mY = Math.max(0, (s.imageHeight * curScale - s.cropH) / 2);
    setPan({
      x: clamp(gestureStartRef.current.panX + dx, -mX, mX),
      y: clamp(gestureStartRef.current.panY + dy, -mY, mY),
    });
  }, []);

  const handleResponderEnd = useCallback(() => {
    callbacksRef.current.onInteractionEnd?.();
  }, []);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    setViewportWidth(e.nativeEvent.layout.width);
  }, []);

  const applyZoom = (nextZoom: number) => {
    const clamped = clamp(Number(nextZoom.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    const nextScale = baseScale * clamped;
    const mX = Math.max(0, (imageWidth * nextScale - cropBox.width) / 2);
    const mY = Math.max(0, (imageHeight * nextScale - cropBox.height) / 2);
    setZoom(clamped);
    setPan({
      x: clamp(clampedPanX, -mX, mX),
      y: clamp(clampedPanY, -mY, mY),
    });
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const baseW = imageWidth * baseScale;
  const baseH = imageHeight * baseScale;
  const baseImgLeft = (viewportWidth - baseW) / 2;
  const baseImgTop = (VIEWPORT_HEIGHT - baseH) / 2;

  return (
    <View style={styles.wrapper}>
      <View
        onLayout={handleLayout}
        style={styles.viewport}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleResponderGrant}
        onResponderMove={handleResponderMove}
        onResponderRelease={handleResponderEnd}
        onResponderTerminate={handleResponderEnd}>
        {viewportWidth > 0 && (
          <>
            <Image
              source={{ uri }}
              style={{
                position: 'absolute',
                left: baseImgLeft,
                top: baseImgTop,
                width: baseW,
                height: baseH,
                transform: [
                  { translateX: clampedPanX },
                  { translateY: clampedPanY },
                  { scale: zoom },
                ],
              }}
              contentFit="fill"
              onLoadStart={() => setLoading(true)}
              onLoadEnd={() => setLoading(false)}
            />

            {/* Darkened mask outside crop rectangle */}
            <View pointerEvents="none" style={styles.overlayRoot}>
              <View style={[styles.mask, { height: cropBox.top }]} />
              <View style={[styles.middleRow, { height: cropBox.height }]}>
                <View style={[styles.mask, { width: cropBox.left }]} />
                <View
                  style={[
                    styles.cropFrame,
                    {
                      width: cropBox.width,
                      height: cropBox.height,
                      borderColor: theme.primary,
                    },
                  ]}>
                  <View style={[styles.gridLineH, { top: '33.33%' }]} />
                  <View style={[styles.gridLineH, { top: '66.66%' }]} />
                  <View style={[styles.gridLineV, { left: '33.33%' }]} />
                  <View style={[styles.gridLineV, { left: '66.66%' }]} />
                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />
                </View>
                <View style={[styles.mask, { flex: 1 }]} />
              </View>
              <View style={[styles.mask, { flex: 1 }]} />
            </View>

            {loading && (
              <View pointerEvents="none" style={styles.loaderOverlay}>
                <ActivityIndicator size="large" color={theme.primary} />
              </View>
            )}
          </>
        )}
      </View>

      <View style={styles.controlsRow}>
        <Pressable
          onPress={() => applyZoom(zoom - 0.25)}
          disabled={zoom <= MIN_ZOOM}
          style={[
            styles.zoomBtn,
            {
              backgroundColor: theme.background,
              borderColor: theme.border,
              opacity: zoom <= MIN_ZOOM ? 0.4 : 1,
            },
          ]}>
          <Text style={[styles.zoomBtnText, { color: theme.text }]}>−</Text>
        </Pressable>

        <Text style={[styles.zoomLabel, { color: theme.textSecondary }]}>
          Drag to position · Pinch or tap ({zoom.toFixed(1)}×)
        </Text>

        <Pressable
          onPress={() => applyZoom(zoom + 0.25)}
          disabled={zoom >= MAX_ZOOM}
          style={[
            styles.zoomBtn,
            {
              backgroundColor: theme.background,
              borderColor: theme.border,
              opacity: zoom >= MAX_ZOOM ? 0.4 : 1,
            },
          ]}>
          <Text style={[styles.zoomBtnText, { color: theme.text }]}>+</Text>
        </Pressable>

        {(zoom > 1 || clampedPanX !== 0 || clampedPanY !== 0) && (
          <Pressable
            onPress={handleReset}
            style={[
              styles.resetBtn,
              { backgroundColor: theme.primarySoft },
            ]}>
            <Text style={[styles.resetBtnText, { color: theme.primary }]}>Reset</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  viewport: {
    width: '100%',
    height: VIEWPORT_HEIGHT,
    backgroundColor: '#090D16',
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  overlayRoot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  mask: {
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  middleRow: {
    flexDirection: 'row',
  },
  cropFrame: {
    borderWidth: 2,
    position: 'relative',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  corner: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderColor: '#FFFFFF',
  },
  cornerTL: {
    top: -1,
    left: -1,
    borderTopWidth: 3,
    borderLeftWidth: 3,
  },
  cornerTR: {
    top: -1,
    right: -1,
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  cornerBL: {
    bottom: -1,
    left: -1,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
  },
  cornerBR: {
    bottom: -1,
    right: -1,
    borderBottomWidth: 3,
    borderRightWidth: 3,
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  zoomBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 20,
  },
  zoomLabel: {
    flex: 1,
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '500',
  },
  resetBtn: {
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
