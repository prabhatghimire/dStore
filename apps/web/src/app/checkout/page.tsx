'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import type { IconName } from '@/components/icons';
import { useToast } from '@/components/Toast';
import {
  Button,
  Card,
  EmptyState,
  Input,
  KeyValue,
  Notice,
  SectionHeader,
} from '@/components/ui';
import { capture } from '@/lib/analytics';
import { createOrder, getKhata, isNetworkError } from '@/lib/api';
import { addDays, formatDate, formatNpr, localNoonIso, relativeDayLabel, roundMoney, startOfDay, toYmd } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/store/CartContext';
import { useSettings } from '@/store/SettingsContext';
import type { KhataStatement, OrderPaymentMethod } from '@/lib/types';

type DateChoice = 'today' | 'tomorrow' | 'pick';

const NOTES_MAX = 500;

export default function CheckoutPage() {
  const router = useRouter();
  const cart = useCart();
  const { retailer, refreshProfile } = useAuth();
  const { settings, refresh: refreshSettings } = useSettings();
  const { toast } = useToast();

  const today = useMemo(() => startOfDay(new Date()), []);
  const [khata, setKhata] = useState<KhataStatement | null>(null);
  const [khataLoading, setKhataLoading] = useState(true);
  const [method, setMethod] = useState<OrderPaymentMethod>('COD');
  const [dateChoice, setDateChoice] = useState<DateChoice>('today');
  const [pickedDate, setPickedDate] = useState<Date>(() => addDays(startOfDay(new Date()), 2));
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setKhataLoading(true);
    getKhata({ take: 1 })
      .then((res) => {
        if (!cancelled) setKhata(res);
      })
      .catch(() => {
        // Fall back to the cached retailer figures below.
      })
      .finally(() => {
        if (!cancelled) setKhataLoading(false);
      });
    void refreshSettings();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const subtotal = cart.subtotal;
  const deliveryCharge = subtotal >= settings.freeDeliveryAbove ? 0 : settings.deliveryCharge;
  const total = roundMoney(subtotal + deliveryCharge);
  const belowMinimum = subtotal < settings.minOrderValue;
  const shortfall = roundMoney(Math.max(0, settings.minOrderValue - subtotal));

  const availableCredit = khata
    ? khata.availableCredit
    : retailer
      ? roundMoney(Math.max(0, retailer.creditLimit - retailer.outstanding))
      : 0;
  const creditLimit = khata ? khata.creditLimit : (retailer?.creditLimit ?? 0);
  const pendingCredit = khata?.pendingCredit ?? 0;
  const creditEnough = availableCredit >= total;
  const creditRemaining = roundMoney(Math.max(0, availableCredit - total));

  useEffect(() => {
    if (method === 'CREDIT' && !khataLoading && !creditEnough) setMethod('COD');
  }, [method, khataLoading, creditEnough]);

  const selectedDate = useMemo(() => {
    if (dateChoice === 'today') return today;
    if (dateChoice === 'tomorrow') return addDays(today, 1);
    return startOfDay(pickedDate);
  }, [dateChoice, pickedDate, today]);

  const invalidLine = cart.lines.find((l) => l.product.stockQty < l.product.moq);
  const canPlace =
    !placing &&
    cart.lines.length > 0 &&
    !belowMinimum &&
    !invalidLine &&
    (method === 'COD' || (creditEnough && !khataLoading));

  const handlePlaceOrder = async () => {
    if (!canPlace) return;
    setPlacing(true);
    setError(null);
    try {
      const order = await createOrder({
        items: cart.lines.map((l) => ({ productId: l.product.id, qty: l.qty })),
        paymentMethod: method,
        notes: notes.trim() ? notes.trim() : undefined,
        deliveryDate: localNoonIso(selectedDate),
      });
      capture('order_placed', {
        order_id: order.id,
        payment_method: method,
        total: order.total,
        item_count: cart.lines.length,
      });
      cart.clear();
      void refreshProfile();
      router.replace(`/orders/${order.id}/placed?orderNo=${encodeURIComponent(order.orderNo)}`);
    } catch (err) {
      const message = isNetworkError(err)
        ? "Your order was not sent because we couldn't reach dStore. Check your connection and try again."
        : err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.';
      setError(message);
      if (!isNetworkError(err)) {
        getKhata({ take: 1 })
          .then(setKhata)
          .catch(() => undefined);
      }
    } finally {
      setPlacing(false);
    }
  };

  const callOffice = () => {
    toast('Phone number for the dStore office is not configured in the app yet.', 'info');
  };

  if (cart.lines.length === 0 && !placing) {
    return (
      <EmptyState
        icon="cart"
        title="Nothing to check out"
        message="Your cart is empty. Add products before placing an order."
        actionLabel="Browse products"
        onAction={() => router.push('/catalog')}
      />
    );
  }

  const deliveryLabel = relativeDayLabel(selectedDate);
  const deliveryFull = formatDate(selectedDate);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[22px] font-bold leading-7 text-ink">Checkout</h1>
      <p className="mt-0.5 text-xs text-muted">Confirm payment, delivery date and notes before placing your order.</p>

      <div className="mt-4 space-y-3">
        <Card>
          <div className="p-4">
            <SectionHeader title="How will you pay?" subtitle="Choose cash on delivery or your khata credit" />

            <PaymentOption
              icon="cash"
              title="Cash on Delivery"
              description={`Pay ${formatNpr(total)} in cash to the delivery rider when your order arrives.`}
              selected={method === 'COD'}
              onPress={() => setMethod('COD')}
            />

            <PaymentOption
              icon="card"
              title="Credit (Khata)"
              description={
                khataLoading
                  ? 'Checking your khata…'
                  : creditEnough
                    ? `Added to your khata when the order is dispatched. ${formatNpr(availableCredit)} available of ${formatNpr(creditLimit)} limit.`
                    : availableCredit <= 0
                      ? `Your credit limit (${formatNpr(creditLimit)}) is fully used. Choose Cash on Delivery or pay your khata first.`
                      : `You can order up to ${formatNpr(availableCredit)} on credit, but this order is ${formatNpr(total)}. Choose Cash on Delivery or pay your khata first.`
              }
              selected={method === 'CREDIT'}
              disabled={!creditEnough || khataLoading}
              onPress={() => setMethod('CREDIT')}
              footerNote={
                method === 'CREDIT' && creditEnough
                  ? `Remaining credit after this order: ${formatNpr(creditRemaining)}`
                  : pendingCredit > 0
                    ? `${formatNpr(pendingCredit)} of your limit is reserved for credit orders waiting for dispatch.`
                    : undefined
              }
            />

            {method === 'CREDIT' && creditEnough && (
              <Notice
                tone="info"
                icon="information"
                message="Credit orders are added to your khata only when the office dispatches them. You can cancel or the office may put the order on hold before dispatch."
                className="mt-2"
              />
            )}
          </div>
        </Card>

        <Card>
          <div className="p-4">
            <SectionHeader title="Requested delivery date" subtitle="The office confirms the exact delivery day" />
            <div className="flex flex-wrap gap-2">
              <DateChip
                label="Today"
                active={dateChoice === 'today'}
                onPress={() => setDateChoice('today')}
              />
              <DateChip
                label="Tomorrow"
                active={dateChoice === 'tomorrow'}
                onPress={() => setDateChoice('tomorrow')}
              />
              <DateChip
                label={dateChoice === 'pick' ? formatDate(pickedDate) : 'Pick date'}
                icon="calendar"
                active={dateChoice === 'pick'}
                onPress={() => setDateChoice('pick')}
              />
            </div>
            {dateChoice === 'pick' && (
              <div className="mt-3 max-w-xs">
                <Input
                  type="date"
                  aria-label="Delivery date"
                  min={toYmd(today)}
                  value={toYmd(pickedDate)}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    const [y, m, d] = e.target.value.split('-').map(Number);
                    const next = new Date(y, (m ?? 1) - 1, d ?? 1);
                    setPickedDate(next.getTime() < today.getTime() ? today : next);
                  }}
                  disabled={placing}
                />
              </div>
            )}
            <p className="mt-3 text-xs text-muted">
              Requested for{' '}
              <span className="font-bold text-ink">
                {deliveryLabel === deliveryFull ? deliveryFull : `${deliveryLabel}, ${deliveryFull}`}
              </span>
              {dateChoice === 'pick' && pickedDate.getTime() > today.getTime() + 86400000
                ? ` (${relativeDayLabel(pickedDate)})`
                : ''}
            </p>
          </div>
        </Card>

        <Card>
          <div className="p-4">
            <SectionHeader title="Notes for the office" subtitle="Optional" />
            <Input
              multiline
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, NOTES_MAX))}
              placeholder="Delivery instructions, gate code, preferred time…"
              maxLength={NOTES_MAX}
              disabled={placing}
              hint={`${notes.length}/${NOTES_MAX} characters`}
            />
          </div>
        </Card>

        <Card>
          <div className="p-4">
            <SectionHeader title="Order summary" actionLabel="Edit cart" onAction={() => router.push('/cart')} />
            {cart.lines.map((line) => (
              <div key={line.product.id} className="flex items-start gap-3 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm text-ink">{line.product.name}</p>
                  <p className="text-xs text-muted">
                    {line.qty} {line.product.unit} × {formatNpr(line.product.price)}
                  </p>
                </div>
                <p className="num shrink-0 text-sm font-semibold text-ink">
                  {formatNpr(roundMoney(line.product.price * line.qty))}
                </p>
              </div>
            ))}
            <hr className="my-2 border-slate-200" />
            <KeyValue label="Subtotal" value={formatNpr(subtotal)} />
            <KeyValue
              label="Delivery"
              value={deliveryCharge === 0 ? 'FREE' : formatNpr(deliveryCharge)}
              tone={deliveryCharge === 0 ? 'text-success' : undefined}
            />
            <hr className="my-2 border-slate-200" />
            <KeyValue label="Total" value={formatNpr(total)} strong />
          </div>
        </Card>

        {belowMinimum && (
          <Notice
            tone="warn"
            icon="information"
            title="Minimum order not met"
            message={`Minimum order value is ${formatNpr(settings.minOrderValue)}. Add ${formatNpr(shortfall)} more in your cart to place the order.`}
          />
        )}

        {invalidLine && (
          <Notice
            tone="error"
            title="An item in your cart is unavailable"
            message={`${invalidLine.product.name} is below its minimum order quantity. Go back to your cart and remove it.`}
          />
        )}

        <p className="text-center text-xs leading-[18px] text-muted">
          By placing this order you agree that prices, stock and delivery charges are confirmed by the dStore office
          when the order is approved.
        </p>

        <button
          type="button"
          onClick={callOffice}
          className="mx-auto flex min-h-[32px] items-center justify-center gap-1.5 rounded text-xs text-muted transition hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <Icon name="call" className="h-3.5 w-3.5" />
          Need help with an order? Contact the office
        </button>

        {error && <Notice tone="error" message={error} onDismiss={() => setError(null)} />}

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted">Total to pay</p>
              <p className="num text-base font-bold text-ink">{formatNpr(total)}</p>
            </div>
            <p className="text-right text-xs leading-4 text-muted">
              {method === 'COD' ? 'Cash on delivery' : 'On khata credit'}
              <br />
              Delivery {deliveryLabel}
            </p>
          </div>
          <Button
            size="md"
            fullWidth
            icon={placing ? undefined : 'checkCircle'}
            loading={placing}
            disabled={!canPlace}
            onClick={() => {
              void handlePlaceOrder();
            }}
          >
            {placing ? 'Placing order…' : belowMinimum ? `Add ${formatNpr(shortfall)} more to order` : 'Place order'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PaymentOption({
  icon,
  title,
  description,
  selected,
  disabled = false,
  onPress,
  footerNote,
}: {
  icon: IconName;
  title: string;
  description: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  footerNote?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      aria-label={`${title}. ${description}`}
      onClick={disabled ? undefined : onPress}
      className={`mt-2 flex w-full items-start rounded-xl border bg-white p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
        selected ? 'border-brand bg-[#F5F9FF]' : 'border-slate-300 hover:border-slate-400'
      } ${disabled ? 'cursor-not-allowed opacity-[0.62]' : ''}`}
    >
      <span
        className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 ${
          selected ? 'border-brand' : 'border-slate-300'
        }`}
      >
        {selected && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
      </span>
      <span className="ml-3 min-w-0 flex-1">
        <span className="flex items-center">
          <Icon name={icon} className={`mr-1.5 h-[17px] w-[17px] ${selected ? 'text-brand' : 'text-ink'}`} />
          <span className="text-[15px] font-semibold text-ink">{title}</span>
        </span>
        <span className="mt-1 block text-xs leading-[17px] text-muted">{description}</span>
        {footerNote && (
          <span className={`mt-1 block text-xs font-semibold ${selected ? 'text-success' : 'text-warn'}`}>
            {footerNote}
          </span>
        )}
      </span>
    </button>
  );
}

function DateChip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-pressed={active}
      className={`inline-flex min-h-[44px] min-w-[96px] items-center justify-center rounded-lg border px-3 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
        active ? 'border-navy bg-navy text-white' : 'border-slate-300 bg-white text-ink hover:border-slate-400'
      }`}
    >
      {icon && <Icon name={icon} className="mr-1.5 h-[15px] w-[15px]" />}
      <span className="truncate">{label}</span>
    </button>
  );
}
