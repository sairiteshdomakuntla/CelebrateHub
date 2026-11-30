import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors } from '@/theme';

export type StatusType = keyof typeof colors.status | 'neutral' | 'brand';

interface StatusTagProps {
  label: string;
  status: StatusType;
  style?: ViewStyle;
  /** Leading dot, useful for live states like "Active" */
  dot?: boolean;
}

const EXTRA = {
  neutral: { bg: '#F1EFEB', fg: '#5F5C66', border: '#E6E3DD' },
  brand: { bg: '#FBE9EE', fg: '#B42E4F', border: '#F4CCD7' },
} as const;

export function StatusTag({ label, status, style, dot }: StatusTagProps) {
  const c =
    status === 'neutral' || status === 'brand'
      ? EXTRA[status]
      : colors.status[status] ?? colors.status.info;
  return (
    <View style={[styles.tag, { backgroundColor: c.bg, borderColor: c.border }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: c.fg }]} /> : null}
      <Text style={[styles.text, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: 12, fontWeight: '600' },
});
