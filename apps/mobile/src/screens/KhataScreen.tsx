import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../api/client';
import { getKhata } from '../api/khata';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  Screen,
  ScreenTitle,
  SectionHeader,
  type IconName,
} from '../components/ui';
import { formatDate, formatNpr, formatSignedNpr } from '../lib/format';
import { ledgerEntryKind, ledgerEntryLabel } from '../lib/orders';
import { colors, radius, spacing, type } from '../theme';
import { KhataStatement, LedgerEntry } from '../types';

const PAGE_SIZE = 20;

function entryVisual(entry: LedgerEntry): { icon: IconName; bg: string; fg: string } {
  if (entry.type === 'PAYMENT') return { icon: 'cash-outline', bg: colors.greenSoft, fg: colors.green };
  if (entry.type === 'ADJUSTMENT') return { icon: 'swap-horizontal-outline', bg: colors.blueSoft, fg: colors.blue };
  return { icon: 'cart-outline', bg: colors.redSoft, fg: colors.red };
}

/** Positive numbers increase what the shop owes; negative numbers reduce it. */
function signedDelta(entry: LedgerEntry): number {
  return entry.direction === 'DEBIT' ? entry.amount : -entry.amount;
}

export function KhataScreen() {
  const [statement, setStatement] = useState<KhataStatement | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);
  const requestSeq = useRef(0);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'more' | 'silent') => {
    const seq = ++requestSeq.current;
    if (mode === 'initial') {
      setLoading(true);
      setError(null);
    }
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'more') setLoadingMore(true);
    try {
      const skip = mode === 'more' ? entries.length : 0;
      const res = await getKhata({ take: PAGE_SIZE, skip });
      if (seq !== requestSeq.current) return;
      setStatement(res);
      setTotal(res.total);
      if (mode === 'more') {
        setEntries((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          return [...prev, ...res.entries.filter((e) => !seen.has(e.id))];
        });
      } else {
        setEntries(res.entries);
      }
      setError(null);
      loadedOnce.current = true;
    } catch (err) {
      if (seq !== requestSeq.current) return;
      if (mode === 'refresh' || mode === 'more') {
        setError(errorMessage(err));
      } else if (!loadedOnce.current || mode === 'silent') {
        if (!loadedOnce.current) setError(errorMessage(err));
      }
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!loadedOnce.current) return;
      void load('silent');
    }, [load]),
  );

  const retry = () => {
    void load(loadedOnce.current ? 'silent' : 'initial');
  };

  if (loading && !statement) {
    return (
      <Screen>
        <ScreenTitle title="My khata" subtitle="Balance, credit limit and statement" />
        <LoadingState label="Loading your khata…" />
      </Screen>
    );
  }

  if (!statement) {
    return (
      <Screen>
        <ScreenTitle title="My khata" subtitle="Balance, credit limit and statement" />
        <ErrorState message={error ?? 'We could not load your khata right now.'} onRetry={retry} />
      </Screen>
    );
  }

  const { balance, creditLimit, pendingCredit, availableCredit } = statement;
  const used = Math.max(0, balance) + Math.max(0, pendingCredit);
  const limit = Math.max(0, creditLimit);
  const usedRatio = limit > 0 ? Math.min(1, used / limit) : used > 0 ? 1 : 0;
  const barColor = usedRatio >= 0.9 ? colors.red : usedRatio >= 0.6 ? colors.amber : colors.green;
  const limitUsedUp = availableCredit <= 0;
  const payments = entries.filter((e) => e.type === 'PAYMENT').slice(0, 5);
  const balanceCaption =
    balance > 0 ? 'Amount due to dStore' : balance < 0 ? 'Advance balance with dStore' : 'All settled — nothing due';

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        void load('refresh');
      }}
      contentStyle={{ paddingTop: spacing.xl }}
    >
      <ScreenTitle title="My khata" subtitle="Balance, credit limit and statement" />

      {error ? (
        <Notice tone="error" message={`Could not refresh your khata: ${error}`} onDismiss={() => setError(null)} style={{ marginTop: spacing.md }} />
      ) : null}

      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Outstanding balance</Text>
        <Text style={styles.balanceValue} adjustsFontSizeToFit numberOfLines={1}>
          {formatNpr(balance)}
        </Text>
        <Text style={styles.balanceCaption}>{balanceCaption}</Text>

        <View style={styles.balanceGrid}>
          <View style={styles.balanceCell}>
            <Text style={styles.cellLabel}>Credit limit</Text>
            <Text style={styles.cellValue}>{formatNpr(creditLimit)}</Text>
          </View>
          <View style={styles.cellDivider} />
          <View style={styles.balanceCell}>
            <Text style={styles.cellLabel}>Pending orders</Text>
            <Text style={styles.cellValue}>{formatNpr(pendingCredit)}</Text>
          </View>
        </View>
      </View>

      <Card style={{ marginTop: spacing.lg }}>
        <View style={styles.limitHead}>
          <Text style={type.section}>Credit available</Text>
          <Text style={[type.bodyStrong, { color: limitUsedUp ? colors.red : colors.green }]}>
            {formatNpr(availableCredit)}
          </Text>
        </View>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${Math.round(usedRatio * 100)}%`, backgroundColor: barColor }]} />
        </View>
        <Text style={[type.caption, { marginTop: spacing.sm }]}>
          {limit > 0
            ? `${formatNpr(used)} of ${formatNpr(limit)} credit is in use.`
            : 'No credit limit has been set for your shop yet.'}
        </Text>
        {pendingCredit > 0 ? (
          <Text style={[type.caption, { marginTop: 2 }]}>
            Includes {formatNpr(pendingCredit)} for open credit orders not yet dispatched. That amount is added to your
            balance when the order is dispatched.
          </Text>
        ) : null}
        {limitUsedUp ? (
          <Notice
            tone="warn"
            icon="alert-circle-outline"
            message="Your credit limit is fully used. Choose Cash on Delivery, or pay your khata to free up credit."
            style={{ marginTop: spacing.md }}
          />
        ) : limit > 0 ? (
          <Text style={[type.caption, { marginTop: spacing.xs, color: colors.green, fontWeight: '600' }]}>
            You can order up to {formatNpr(availableCredit)} on credit.
          </Text>
        ) : null}
      </Card>

      <Card style={{ marginTop: spacing.lg }}>
        <Text style={type.section}>Payments received</Text>
        <Text style={[type.caption, { marginTop: 2 }]}>Payments recorded by our office appear here.</Text>
        {payments.length === 0 ? (
          <Text style={[type.body, { color: colors.grey, marginTop: spacing.md }]}>
            {entries.length < total ? 'No payments on this page of the statement.' : 'No payments recorded yet.'}
          </Text>
        ) : (
          <View style={{ marginTop: spacing.sm }}>
            {payments.map((entry, index) => (
              <View key={entry.id} style={[styles.paymentRow, index === 0 && { borderTopWidth: 0 }]}>
                <View style={styles.entryIcon}>
                  <Ionicons name="cash-outline" size={16} color={colors.green} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={type.bodyStrong} numberOfLines={1}>
                    {ledgerEntryLabel(entry)}
                  </Text>
                  <Text style={[type.caption, { marginTop: 2 }]}>{formatDate(entry.createdAt)}</Text>
                </View>
                <Text style={styles.paymentAmount}>{formatNpr(entry.amount)}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <SectionHeader
        title="Statement"
        subtitle="Newest first · running balance after each entry"
        style={{ marginTop: spacing.xxl }}
      />

      {entries.length === 0 ? (
        <EmptyState
          icon="book-outline"
          title="No khata entries yet"
          message="Credit purchases and payments will show up here once your first credit order is dispatched."
        />
      ) : (
        <Card padded={false} style={{ marginTop: spacing.md }}>
          {entries.map((entry, index) => {
            const visual = entryVisual(entry);
            const delta = signedDelta(entry);
            return (
              <View key={entry.id} style={[styles.entryRow, index === 0 && { borderTopWidth: 0 }]}>
                <View style={[styles.entryIcon, { backgroundColor: visual.bg }]}>
                  <Ionicons name={visual.icon} size={17} color={visual.fg} />
                </View>
                <View style={{ flex: 1, marginRight: spacing.sm }}>
                  <Text style={type.bodyStrong}>{ledgerEntryLabel(entry)}</Text>
                  <Text style={[type.caption, { marginTop: 2 }]}>
                    {ledgerEntryKind(entry)} · {formatDate(entry.createdAt)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.entryDelta, { color: delta > 0 ? colors.red : colors.green }]}>
                    {formatSignedNpr(delta)}
                  </Text>
                  <Text style={[type.caption, { marginTop: 2 }]}>Bal. {formatNpr(entry.balanceAfter)}</Text>
                </View>
              </View>
            );
          })}
        </Card>
      )}

      {entries.length > 0 && entries.length < total ? (
        <Button
          title={`Load older entries (${entries.length} of ${total})`}
          variant="secondary"
          loading={loadingMore}
          disabled={loadingMore}
          onPress={() => {
            void load('more');
          }}
          style={{ marginTop: spacing.md }}
        />
      ) : entries.length > 0 && total > PAGE_SIZE ? (
        <Text style={styles.endNote}>You have reached the start of your khata.</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  balanceCard: {
    backgroundColor: colors.navy,
    borderRadius: radius.card,
    padding: spacing.xl,
    marginTop: spacing.lg,
  },
  balanceLabel: { ...type.captionStrong, color: '#B9C8E0', textTransform: 'uppercase', letterSpacing: 0.8 },
  balanceValue: { color: colors.white, fontSize: 32, lineHeight: 38, fontWeight: '800', marginTop: spacing.xs },
  balanceCaption: { color: '#C9D6EA', fontSize: 13, lineHeight: 18, marginTop: 2 },
  balanceGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginTop: spacing.lg,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.sm,
    paddingVertical: spacing.md,
  },
  balanceCell: { flex: 1, paddingHorizontal: spacing.md },
  cellDivider: { width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.22)' },
  cellLabel: { color: '#B9C8E0', fontSize: 11, lineHeight: 15, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  cellValue: { color: colors.white, fontSize: 15, lineHeight: 21, fontWeight: '700', marginTop: 3 },
  limitHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  barTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    marginTop: spacing.md,
  },
  barFill: { height: 8, borderRadius: radius.pill },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  paymentAmount: { ...type.bodyStrong, color: colors.green, marginLeft: spacing.sm },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  entryIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  entryDelta: { ...type.bodyStrong, fontSize: 14 },
  endNote: { ...type.caption, textAlign: 'center', marginTop: spacing.lg },
});
