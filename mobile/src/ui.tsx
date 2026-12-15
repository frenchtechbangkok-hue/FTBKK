import { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { colors, radius, space } from './theme';

export function Screen({
  children,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ padding: space(4), paddingBottom: space(12), gap: space(4) }}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={colors.brand}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function H2({ children }: { children: ReactNode }) {
  return (
    <Text style={styles.h2} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Muted({ children, style, ...rest }: TextProps & { children: ReactNode }) {
  return (
    <Text style={[styles.muted, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  busy,
  small,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
  disabled?: boolean;
  busy?: boolean;
  small?: boolean;
}) {
  const v = buttonStyles[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        v.box,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={v.text.color} />
      ) : (
        <Text style={[styles.buttonText, small && { fontSize: 14 }, v.text]}>{label}</Text>
      )}
    </Pressable>
  );
}

const buttonStyles = {
  primary: { box: { backgroundColor: colors.brand }, text: { color: colors.paper } },
  secondary: {
    box: { borderWidth: 1, borderColor: colors.navy, backgroundColor: colors.paper },
    text: { color: colors.navy },
  },
  danger: {
    box: { borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.paper },
    text: { color: colors.danger },
  },
  quiet: { box: { backgroundColor: 'transparent' }, text: { color: colors.accent } },
};

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: keyof typeof badgeTones;
}) {
  const t = badgeTones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={[styles.badgeText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const badgeTones = {
  neutral: { bg: '#ECEBF2', fg: colors.ink },
  brand: { bg: '#FBE4E8', fg: colors.brandDark },
  success: { bg: '#E2F3E9', fg: colors.success },
  warning: { bg: '#FDF0DC', fg: colors.warning },
  accent: { bg: '#E0EBFF', fg: '#0047B8' },
};

export function Loading() {
  return (
    <View style={{ padding: space(10), alignItems: 'center' }}>
      <ActivityIndicator color={colors.brand} size="large" />
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ borderColor: colors.danger }}>
      <Text style={{ color: colors.danger, fontSize: 15 }}>{message}</Text>
      {onRetry && (
        <View style={{ marginTop: space(3) }}>
          <Button label="Try again" variant="secondary" small onPress={onRetry} />
        </View>
      )}
    </Card>
  );
}

export function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <Card style={{ alignItems: 'center', borderStyle: 'dashed' }}>
      <Text style={{ fontWeight: '600', color: colors.navy, fontSize: 16 }}>{title}</Text>
      {text && <Muted style={{ textAlign: 'center', marginTop: space(1) }}>{text}</Muted>}
    </Card>
  );
}

/** Two or three choices side by side (Members | Listings). */
export function Segments<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, on && { color: colors.paper }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space(4),
  },
  h2: { fontSize: 18, fontWeight: '700', color: colors.navy },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  body: { fontSize: 15, color: colors.ink, lineHeight: 21 },
  muted: { fontSize: 14, color: colors.muted },
  button: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: space(5),
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { minHeight: 40, paddingHorizontal: space(4) },
  buttonText: { fontSize: 16, fontWeight: '600' },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  segments: {
    flexDirection: 'row',
    backgroundColor: colors.paper,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 3,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: colors.navy },
  segmentText: { fontSize: 15, fontWeight: '600', color: colors.navy },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: space(4),
    fontSize: 17,
    color: colors.ink,
    backgroundColor: colors.paper,
  },
});
