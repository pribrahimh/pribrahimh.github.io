import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { forwardRef, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatMoney } from '../core/bank.ts';
import { font, radius, space, useColors } from './theme.ts';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function tap() {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
}

/* ---------------- layout ---------------- */

export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  edges = ['bottom'],
  contentStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const inner = [styles.content, contentStyle];
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.primary} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const c = useColors();
  const base = [styles.card, { backgroundColor: c.surface, borderColor: c.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}
    >
      {children}
    </Pressable>
  );
}

export function SectionTitle({ children, action }: { children: string; action?: { label: string; onPress: () => void } }) {
  const c = useColors();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionTitle, { color: c.muted }]} accessibilityRole="header">{children.toUpperCase()}</Text>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={10} accessibilityRole="button">
          <Text style={{ color: c.primary, fontWeight: '600', fontSize: font.small }}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function T({ children, style, variant = 'body', color, numberOfLines, selectable }: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  variant?: 'body' | 'small' | 'title' | 'heading' | 'hero' | 'label';
  color?: string;
  numberOfLines?: number;
  selectable?: boolean;
}) {
  const c = useColors();
  const v: Record<string, TextStyle> = {
    body: { fontSize: font.body, color: c.text },
    small: { fontSize: font.small, color: c.muted },
    label: { fontSize: font.small, color: c.text, fontWeight: '600' },
    title: { fontSize: font.title, color: c.text, fontWeight: '700' },
    heading: { fontSize: font.heading, color: c.text, fontWeight: '700', letterSpacing: -0.3 },
    hero: { fontSize: font.hero, color: c.text, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  };
  return (
    <Text style={[v[variant], color ? { color } : null, style]} numberOfLines={numberOfLines} selectable={selectable}>
      {children}
    </Text>
  );
}

export function Money({ pence, sign, style, variant = 'body', colored }: {
  pence: number;
  sign?: boolean;
  colored?: boolean;
  variant?: 'body' | 'title' | 'heading' | 'hero' | 'label';
  style?: StyleProp<TextStyle>;
}) {
  const c = useColors();
  const color = colored && pence > 0 ? c.positive : undefined;
  return (
    <T variant={variant} color={color} style={[{ fontVariant: ['tabular-nums'] }, style]}>
      {formatMoney(pence, { sign })}
    </T>
  );
}

/* ---------------- controls ---------------- */

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style }: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const palette = {
    primary: { bg: c.primary, fg: c.primaryText, border: c.primary },
    secondary: { bg: c.surface, fg: c.primary, border: c.border },
    danger: { bg: c.surface, fg: c.negative, border: c.border },
    ghost: { bg: 'transparent', fg: c.primary, border: 'transparent' },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.55 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon && <Ionicons name={icon} size={18} color={palette.fg} />}
          <Text style={[styles.buttonText, { color: palette.fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export type TextInputRef = ComponentRef<typeof TextInput>;

export const Field = forwardRef<TextInputRef, TextInputProps & { label: string; hint?: string; error?: string | null; prefix?: string }>(
  function Field({ label, hint, error, prefix, style, ...rest }, ref) {
    const c = useColors();
    return (
      <View style={{ marginBottom: space.lg }}>
        <T variant="label" style={{ marginBottom: 6 }}>{label}</T>
        <View style={[styles.inputWrap, { backgroundColor: c.surface, borderColor: error ? c.negative : c.border }]}>
          {prefix && <Text style={[styles.prefix, { color: c.muted }]}>{prefix}</Text>}
          <TextInput
            ref={ref}
            placeholderTextColor={c.muted}
            style={[styles.input, { color: c.text }, style]}
            accessibilityLabel={label}
            accessibilityHint={hint}
            {...rest}
          />
        </View>
        {error ? (
          <T variant="small" color={c.negative} style={{ marginTop: 4 }}>{error}</T>
        ) : hint ? (
          <T variant="small" style={{ marginTop: 4 }}>{hint}</T>
        ) : null}
      </View>
    );
  },
);

export function Segmented<V extends string>({ options, value, onChange }: { options: { label: string; value: V }[]; value: V; onChange: (v: V) => void }) {
  const c = useColors();
  return (
    <View style={[styles.segmented, { backgroundColor: c.surfaceAlt }]} accessibilityRole="tablist">
      {options.map(o => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => { tap(); onChange(o.value); }}
            style={[styles.segment, active && { backgroundColor: c.surface, shadowOpacity: 0.08 }]}
          >
            <Text style={{ color: active ? c.text : c.muted, fontWeight: active ? '700' : '500', fontSize: font.small }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => { tap(); onPress(); }}
      style={[styles.chip, { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primarySoft : c.surface }]}
    >
      <Text style={{ color: selected ? c.primary : c.text, fontSize: font.small, fontWeight: selected ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}

/* ---------------- rows and feedback ---------------- */

export function ListRow({ title, subtitle, right, icon, iconColor, onPress, selected, first, last, accessibilityLabel }: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  icon?: IconName;
  iconColor?: string;
  onPress?: () => void;
  selected?: boolean;
  first?: boolean;
  last?: boolean;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const body = (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }]}>
      {icon && (
        <View style={[styles.rowIcon, { backgroundColor: (iconColor ?? c.primary) + '22' }]}>
          <Ionicons name={icon} size={18} color={iconColor ?? c.primary} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T numberOfLines={1} style={{ fontWeight: '600' }}>{title}</T>
        {subtitle ? <T variant="small" numberOfLines={1}>{subtitle}</T> : null}
      </View>
      {right}
      {selected !== undefined && (
        <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={selected ? c.primary : c.border} />
      )}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      accessibilityRole={selected !== undefined ? 'radio' : 'button'}
      accessibilityState={selected !== undefined ? { checked: selected } : undefined}
      accessibilityLabel={accessibilityLabel}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [pressed && { backgroundColor: c.surfaceAlt }, first && styles.firstRow, last && styles.lastRow]}
    >
      {body}
    </Pressable>
  );
}

export function Banner({ message, tone = 'error', icon }: { message: string; tone?: 'error' | 'info' | 'warning'; icon?: IconName }) {
  const c = useColors();
  const bg = tone === 'error' ? c.negativeSoft : tone === 'warning' ? c.warningSoft : c.primarySoft;
  const fg = tone === 'error' ? c.negative : c.text;
  return (
    <View style={[styles.banner, { backgroundColor: bg }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name={icon ?? (tone === 'error' ? 'alert-circle' : 'information-circle')} size={20} color={tone === 'error' ? c.negative : c.primary} />
      <Text style={{ color: fg, flex: 1, fontSize: font.small, lineHeight: 19 }}>{message}</Text>
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, padding: space.xl }}>
      <ActivityIndicator size="large" color={c.primary} />
    </View>
  );
}

export function Empty({ icon, title, message }: { icon: IconName; title: string; message?: string }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.sm }}>
      <Ionicons name={icon} size={36} color={c.muted} />
      <T style={{ fontWeight: '600' }}>{title}</T>
      {message ? <T variant="small" style={{ textAlign: 'center' }}>{message}</T> : null}
    </View>
  );
}

export function KeyValue({ label, value, selectable }: { label: string; value: string; selectable?: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.kv, { borderBottomColor: c.border }]}>
      <T variant="small">{label}</T>
      <T style={{ flexShrink: 1, textAlign: 'right', fontWeight: '500' }} selectable={selectable}>{value}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xxl, gap: space.lg },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: -space.sm },
  sectionTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  button: { minHeight: 50, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  buttonText: { fontSize: font.body, fontWeight: '700' },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md },
  prefix: { fontSize: font.body, marginRight: 4 },
  input: { flex: 1, minHeight: 48, fontSize: font.body },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.sm, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowRadius: 2, shadowOpacity: 0 },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 56 },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  firstRow: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  lastRow: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  banner: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', padding: space.md, borderRadius: radius.md },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
