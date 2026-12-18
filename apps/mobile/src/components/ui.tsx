import { Ionicons } from '@expo/vector-icons';
import React, { ComponentProps, forwardRef, ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputInstance,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { Edge, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardBase, colors, radius, spacing, TOUCH, type } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ------------------------------------------------------------------ Button

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'success';

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
}

const BUTTON_BG: Record<ButtonVariant, string> = {
  primary: colors.blue,
  secondary: colors.card,
  ghost: 'transparent',
  outline: 'transparent',
  danger: colors.red,
  success: colors.green,
};

const BUTTON_BORDER: Record<ButtonVariant, string | undefined> = {
  primary: undefined,
  secondary: colors.borderStrong,
  ghost: undefined,
  outline: colors.blue,
  danger: undefined,
  success: undefined,
};

const BUTTON_FG: Record<ButtonVariant, string> = {
  primary: colors.white,
  secondary: colors.ink,
  ghost: colors.blue,
  outline: colors.blue,
  danger: colors.white,
  success: colors.white,
};

const BUTTON_HEIGHT: Record<'sm' | 'md' | 'lg', number> = { sm: TOUCH, md: 48, lg: 54 };

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconRight,
  fullWidth = false,
  style,
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const inactive = disabled || loading;
  const fg = BUTTON_FG[variant];
  const border = BUTTON_BORDER[variant];
  const iconSize = size === 'sm' ? 16 : 18;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: BUTTON_HEIGHT[size],
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.lg,
          backgroundColor: BUTTON_BG[variant],
          borderColor: border ?? 'transparent',
          borderWidth: border ? 1 : 0,
          opacity: inactive ? 0.55 : pressed ? 0.82 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={iconSize} color={fg} style={{ marginRight: spacing.sm }} /> : null}
          <Text
            numberOfLines={1}
            style={[
              styles.buttonText,
              { color: fg, fontSize: size === 'sm' ? 13 : size === 'lg' ? 16 : 15 },
            ]}
          >
            {title}
          </Text>
          {iconRight ? <Ionicons name={iconRight} size={iconSize} color={fg} style={{ marginLeft: spacing.sm }} /> : null}
        </>
      )}
    </Pressable>
  );
}

// ------------------------------------------------------------------ Card

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
  accessibilityLabel?: string;
}

export function Card({ children, style, onPress, padded = true, accessibilityLabel }: CardProps) {
  const base = [cardBase, padded && { padding: spacing.lg }, style];
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [base, { opacity: pressed ? 0.85 : 1 }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}

// ------------------------------------------------------------------ Badge

interface BadgeProps {
  label: string;
  bg: string;
  fg: string;
  size?: 'sm' | 'md';
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, bg, fg, size = 'md', icon, style }: BadgeProps) {
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: bg, paddingHorizontal: size === 'sm' ? spacing.sm : spacing.md },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={size === 'sm' ? 11 : 13} color={fg} style={{ marginRight: 4 }} /> : null}
      <Text style={{ color: fg, fontSize: size === 'sm' ? 11 : 12, lineHeight: size === 'sm' ? 14 : 16, fontWeight: '700' }}>
        {label}
      </Text>
    </View>
  );
}

// ------------------------------------------------------------------ Notice banner

type NoticeTone = 'info' | 'warn' | 'error' | 'success';

const NOTICE_TONES: Record<NoticeTone, { bg: string; fg: string; icon: IconName }> = {
  info: { bg: colors.blueSoft, fg: colors.blue, icon: 'information-circle' },
  warn: { bg: colors.amberSoft, fg: colors.amber, icon: 'alert-circle' },
  error: { bg: colors.redSoft, fg: colors.red, icon: 'close-circle' },
  success: { bg: colors.greenSoft, fg: colors.green, icon: 'checkmark-circle' },
};

interface NoticeProps {
  tone?: NoticeTone;
  message: string;
  title?: string;
  icon?: IconName;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function Notice({ tone = 'info', message, title, icon, onDismiss, actionLabel, onAction, style }: NoticeProps) {
  const t = NOTICE_TONES[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.bg }, style]} accessibilityRole="alert">
      <Ionicons name={icon ?? t.icon} size={18} color={t.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, marginLeft: spacing.sm }}>
        {title ? <Text style={[styles.noticeTitle, { color: t.fg }]}>{title}</Text> : null}
        <Text style={{ color: t.fg, ...type.body, fontSize: 13, lineHeight: 19 }}>{message}</Text>
        {actionLabel && onAction ? (
          <Pressable
            accessibilityRole="button"
            onPress={onAction}
            hitSlop={8}
            style={{ marginTop: spacing.sm, alignSelf: 'flex-start', minHeight: 28, justifyContent: 'center' }}
          >
            <Text style={{ color: t.fg, fontWeight: '700', fontSize: 13, textDecorationLine: 'underline' }}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {onDismiss ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onDismiss} hitSlop={10} style={{ padding: 2 }}>
          <Ionicons name="close" size={18} color={t.fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ Input

interface InputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  hint?: string;
  leftIcon?: IconName;
  right?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  optional?: boolean;
}

export const Input = forwardRef<TextInputInstance, InputProps>(function Input(
  { label, error, hint, leftIcon, right, containerStyle, inputStyle, optional, onFocus, onBlur, editable = true, multiline, style, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ marginBottom: spacing.lg }, containerStyle]}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={styles.label}>{label}</Text>
          {optional ? <Text style={styles.optional}>optional</Text> : null}
        </View>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          multiline && { minHeight: 96, alignItems: 'flex-start' },
          focused && { borderColor: colors.blue },
          !!error && { borderColor: colors.red },
          !editable && { backgroundColor: colors.surface },
        ]}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color={focused ? colors.blue : colors.grey}
            style={{ marginRight: spacing.sm, marginTop: multiline ? 2 : 0 }}
          />
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label ?? rest.placeholder}
          placeholderTextColor={colors.grey}
          editable={editable}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && { minHeight: 88, textAlignVertical: 'top', paddingTop: 2 }, inputStyle, style]}
          {...rest}
        />
        {right ? <View style={{ marginLeft: spacing.sm }}>{right}</View> : null}
      </View>
      {error ? (
        <Text style={styles.inputError} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.inputHint}>{hint}</Text>
      ) : null}
    </View>
  );
});

// ------------------------------------------------------------------ Screen

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  edges?: Edge[];
  footer?: ReactNode;
  footerInsetBottom?: boolean;
  background?: string;
  keyboard?: boolean;
}

export function Screen({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  padded = true,
  contentStyle,
  style,
  edges = ['top', 'left', 'right'],
  footer,
  footerInsetBottom = false,
  background = colors.bg,
  keyboard = false,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const pad = padded ? { paddingHorizontal: spacing.lg } : null;
  const refreshControl = onRefresh ? (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={colors.blue}
      colors={[colors.blue]}
      progressBackgroundColor={colors.card}
    />
  ) : undefined;

  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[pad, { paddingTop: spacing.lg, paddingBottom: spacing.xxxl }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, pad, contentStyle]}>{children}</View>
  );

  const wrapped = keyboard ? (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {body}
    </KeyboardAvoidingView>
  ) : (
    body
  );

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: background }, style]} edges={edges}>
      {wrapped}
      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: (footerInsetBottom ? insets.bottom : 0) + spacing.md },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

// ------------------------------------------------------------------ Text helpers

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, subtitle, actionLabel, onAction, style }: SectionHeaderProps) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={{ flex: 1 }}>
        <Text style={type.section}>{title}</Text>
        {subtitle ? <Text style={[type.caption, { marginTop: 2 }]}>{subtitle}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" style={{ minHeight: TOUCH, justifyContent: 'center', paddingLeft: spacing.md }}>
          <Text style={{ color: colors.blue, fontWeight: '700', fontSize: 13 }}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ScreenTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.titleRow}>
      <View style={{ flex: 1 }}>
        <Text style={type.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={[type.caption, { marginTop: 2 }]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, style]} />;
}

export function KeyValue({
  label,
  value,
  strong,
  tone,
  style,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5 }, style]}>
      <Text style={{ ...type.body, color: strong ? colors.ink : colors.grey, fontWeight: strong ? '700' : '400', flexShrink: 1 }}>
        {label}
      </Text>
      <Text
        style={{
          ...(strong ? type.bodyStrong : type.body),
          color: tone ?? colors.ink,
          marginLeft: spacing.md,
          textAlign: 'right',
        }}
      >
        {value}
      </Text>
    </View>
  );
}

// ------------------------------------------------------------------ States

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.stateBox}>
      <ActivityIndicator size="large" color={colors.blue} />
      <Text style={[type.body, { color: colors.grey, marginTop: spacing.md }]}>{label}</Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
  retryLabel = 'Try again',
  title = 'Something went wrong',
  compact = false,
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  title?: string;
  compact?: boolean;
}) {
  return (
    <View style={[styles.stateBox, compact && { paddingVertical: spacing.xl }]}>
      <View style={[styles.stateIcon, { backgroundColor: colors.redSoft }]}>
        <Ionicons name="cloud-offline-outline" size={28} color={colors.red} />
      </View>
      <Text style={[type.section, { marginTop: spacing.md, textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.body, { color: colors.grey, textAlign: 'center', marginTop: spacing.xs, maxWidth: 300 }]}>
        {message}
      </Text>
      {onRetry ? (
        <Button title={retryLabel} onPress={onRetry} icon="refresh" variant="secondary" style={{ marginTop: spacing.lg, minWidth: 150 }} />
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon = 'file-tray-outline',
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.stateBox}>
      <View style={[styles.stateIcon, { backgroundColor: colors.surface }]}>
        <Ionicons name={icon} size={28} color={colors.navy} />
      </View>
      <Text style={[type.section, { marginTop: spacing.md, textAlign: 'center' }]}>{title}</Text>
      {message ? (
        <Text style={[type.body, { color: colors.grey, textAlign: 'center', marginTop: spacing.xs, maxWidth: 300 }]}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} style={{ marginTop: spacing.lg, minWidth: 160 }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.button,
  },
  buttonText: { fontWeight: '700', letterSpacing: 0.1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: radius.card,
    padding: spacing.md,
  },
  noticeTitle: { ...type.captionStrong, fontSize: 13, lineHeight: 18, marginBottom: 1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  label: { ...type.captionStrong, color: colors.ink, fontSize: 13, lineHeight: 18 },
  optional: { ...type.caption, fontSize: 11 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 6,
  },
  input: { flex: 1, fontSize: 15, lineHeight: 20, color: colors.ink, paddingVertical: 0 },
  inputError: { color: colors.red, fontSize: 12, lineHeight: 16, marginTop: 5 },
  inputHint: { color: colors.grey, fontSize: 12, lineHeight: 16, marginTop: 5 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  stateBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.huge, paddingHorizontal: spacing.lg },
  stateIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
