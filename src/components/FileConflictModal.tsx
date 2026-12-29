import React, { useCallback, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ActionButton } from '@/components/ScreenPrimitives';
import { useTheme } from '@/hooks/use-theme';

export type FileConflictChoice =
  | { action: 'numbered'; applyToAll?: boolean }
  | { action: 'replace'; applyToAll?: boolean }
  | { action: 'custom'; fileName: string; applyToAll?: boolean }
  | { action: 'cancel'; applyToAll?: boolean };

export interface FileConflictPromptOptions {
  showApplyToAll?: boolean;
}

interface ConflictPromptState {
  existingName: string;
  numberedName: string;
  showApplyToAll: boolean;
}

function stripExtension(fileName: string): string {
  const dotIdx = fileName.lastIndexOf('.');
  return dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
}

export function useFileConflictPrompt() {
  const theme = useTheme();
  const [promptState, setPromptState] = useState<ConflictPromptState | null>(null);
  const [customName, setCustomName] = useState('');
  const [applyToAll, setApplyToAll] = useState(false);
  const resolverRef = useRef<((choice: FileConflictChoice) => void) | null>(null);

  const resolveAndClose = useCallback((choice: FileConflictChoice) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setPromptState(null);
    setApplyToAll(false);
    resolve?.(choice);
  }, []);

  const promptFileConflict = useCallback(
    (
      existingName: string,
      numberedName: string,
      options?: FileConflictPromptOptions
    ): Promise<FileConflictChoice> => {
      return new Promise((resolve) => {
        resolverRef.current = resolve;
        setCustomName(stripExtension(existingName));
        setApplyToAll(false);
        setPromptState({
          existingName,
          numberedName,
          showApplyToAll: Boolean(options?.showApplyToAll),
        });
      });
    },
    []
  );

  const conflictModal = (
    <Modal
      visible={promptState !== null}
      transparent
      animationType="fade"
      onRequestClose={() => resolveAndClose({ action: 'cancel' })}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}>
          <Text style={[styles.title, { color: theme.text }]}>
            File Already Exists
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            &ldquo;{promptState?.existingName}&rdquo; already exists. Choose how to save this file:
          </Text>

          <ActionButton
            label={`Add Numbered (${promptState?.numberedName ?? ''})`}
            onPress={() => resolveAndClose({ action: 'numbered', applyToAll })}
          />

          <View style={styles.customBox}>
            <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
              Or enter a custom filename
            </Text>
            <TextInput
              value={customName}
              onChangeText={setCustomName}
              placeholder="Enter custom filename"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.background,
                  borderColor: theme.border,
                },
              ]}
            />
            <ActionButton
              label="Save with Custom Name"
              variant="secondary"
              disabled={!customName.trim()}
              onPress={() =>
                resolveAndClose({
                  action: 'custom',
                  fileName: customName.trim(),
                  applyToAll: false,
                })
              }
            />
          </View>

          <ActionButton
            label="Replace Existing File"
            variant="danger"
            onPress={() => resolveAndClose({ action: 'replace', applyToAll })}
          />

          {promptState?.showApplyToAll && (
            <Pressable
              onPress={() => setApplyToAll((prev) => !prev)}
              hitSlop={6}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: applyToAll }}
              style={styles.checkboxRow}>
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: applyToAll ? theme.primary : theme.border,
                    backgroundColor: applyToAll ? theme.primary : 'transparent',
                  },
                ]}>
                {applyToAll && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <View style={styles.checkboxTextWrap}>
                <Text style={[styles.checkboxLabel, { color: theme.text }]}>
                  Apply to all
                </Text>
                <Text style={[styles.checkboxHint, { color: theme.textSecondary }]}>
                  Use Add Numbered or Replace for remaining conflicts
                </Text>
              </View>
            </Pressable>
          )}

          <ActionButton
            label="Cancel"
            variant="outline"
            onPress={() => resolveAndClose({ action: 'cancel' })}
          />
        </View>
      </View>
    </Modal>
  );

  return { conflictModal, promptFileConflict };
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  customBox: {
    gap: 8,
    marginVertical: 2,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 16,
  },
  checkboxTextWrap: {
    flex: 1,
  },
  checkboxLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  checkboxHint: {
    fontSize: 11,
  },
});
