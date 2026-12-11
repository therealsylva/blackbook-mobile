import {useAuth} from '@/context/auth-context';
import {useExchange} from '@/context/exchange-context';
import {useFocusEffect, useRouter} from 'expo-router';
import {useCallback, useState} from 'react';
import {AppState, Pressable, Text, View} from 'react-native';
import {Icon} from '@/components/ui/icon';
import {api} from '@/lib/backend';
import {activeDegenPlan, includesOrderBook} from '@/lib/degen';
import { formatPrice } from '@/lib/format';
import { typography } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-context';
import { createThemedStyles } from '@/theme/use-themed-styles';

interface OrderBookProps {
  symbol: string;
  price: number;
}

type DepthLevel = {priceTicks: string; quantityLots: string};
type Depth = {bids: DepthLevel[]; asks: DepthLevel[]};
type DepthState = {scope: string; status: 'ready'; book: Depth} | {scope: string; status: 'locked' | 'error'};

export function OrderBook({symbol, price}: OrderBookProps) {
  const styles = useStyles();
  const router = useRouter();
  const {session} = useAuth();
  const {bookFor, marketFor, degen} = useExchange();
  const quote = bookFor(symbol);
  const market = marketFor(symbol);
  const owner = session?.user.id;
  const plan = activeDegenPlan(degen)?.id;
  const locked = !owner || (plan !== undefined && !includesOrderBook(plan));
  const marketId = quote?.marketId;
  const scope = JSON.stringify([owner, marketId, plan, degen?.paidUntil]);
  const [depth, setDepth] = useState<DepthState | null>(null);

  useFocusEffect(useCallback(() => {
    setDepth(null);
    if (locked || !marketId) return;
    const path = '/v1/markets/' + encodeURIComponent(marketId) + '/order-book';
    let active = true;
    let loading = false;
    let denied = false;
    async function refresh() {
      if (!active || loading || denied || AppState.currentState === 'background') return;
      loading = true;
      try {
        const book = await api<Depth>(path);
        if (active) setDepth({scope, status: 'ready', book});
      } catch (error) {
        denied = (error as {code?: string; status?: number}).code === 'degen_pro_required'
          || (error as {status?: number}).status === 401;
        if (active) setDepth({scope, status: denied ? 'locked' : 'error'});
      } finally {
        loading = false;
      }
    }
    void refresh();
    const poll = setInterval(() => void refresh(), 3000);
    const appState = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { active = false; clearInterval(poll); appState.remove(); };
  }, [locked, marketId, scope]));

  const current = depth?.scope === scope ? depth : null;
  if (locked || current?.status === 'locked') {
    return <View style={styles.lock}>
      <Icon name="lock" size={22} />
      <Text style={styles.lockTitle}>Order Book is included with Degen Pro</Text>
      <Text style={styles.notice}>See resting buy and sell orders with Pro, Max or Ultra.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/degen')} style={styles.upgrade}>
        <Text style={styles.lockTitle}>Upgrade to Degen Pro</Text>
      </Pressable>
    </View>;
  }
  if (current?.status !== 'ready' || !market || !quote) {
    return <Text accessibilityLiveRegion="polite" style={styles.notice}>
      {current?.status === 'error' ? 'Order book unavailable. Retrying…' : 'Loading order book…'}
    </Text>;
  }
  const scale = Number(quote.referenceTicks) / market.reference;
  const rowAtPrice = (row: DepthLevel) => ({price: Number(row.priceTicks) / scale, size: Number(row.quantityLots)});
  const rows = {asks: current.book.asks.map(rowAtPrice).reverse(), bids: current.book.bids.map(rowAtPrice)};
  return (
    <View style={styles.root}>
      <View style={styles.header}><Text style={styles.label}>Price</Text><Text style={styles.label}>Size</Text></View>
      {rows.asks.map((row, index) => <BookRow key={'a' + index} price={row.price} size={row.size} side="ask" strength={(index + 2) / (rows.asks.length + 2)} />)}
      <Text style={styles.mid}>{formatPrice(price)}</Text>
      {!rows.asks.length && !rows.bids.length ? <Text style={styles.label}>No resting orders</Text> : null}
      {rows.bids.map((row, index) => <BookRow key={'b' + index} price={row.price} size={row.size} side="bid" strength={(rows.bids.length - index + 1) / (rows.bids.length + 2)} />)}
    </View>
  );
}

function BookRow({ price, size, side, strength }: { price: number; size: number; side: 'ask' | 'bid'; strength: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const color = side === 'bid' ? colors.positive : colors.negative;
  return (
    <View style={styles.row}>
      <View style={[styles.depth, { backgroundColor: color, opacity: 0.08, width: (String(Math.round(strength * 100)) + '%') as `${number}%` }]} />
      <Text style={[styles.number, { color }]}>{formatPrice(price, 6)}</Text><Text style={styles.size}>{size.toFixed(2)}</Text>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  root: { minWidth: 142 },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  label: { color: colors.textFaint, fontSize: 9 },
  row: { alignItems: 'center', flexDirection: 'row', height: 22, justifyContent: 'space-between', overflow: 'hidden', paddingHorizontal: 3 },
  depth: { bottom: 0, position: 'absolute', right: 0, top: 0 },
  number: { fontFamily: typography.mono, fontSize: 9.5 },
  size: { color: colors.textMuted, fontFamily: typography.mono, fontSize: 9.5 },
  mid: { color: colors.text, fontFamily: typography.mono, fontSize: 12, fontWeight: '700', paddingVertical: 5 },
  lock: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  lockTitle: { color: colors.text, fontFamily: typography.semibold, textAlign: 'center' },
  notice: { color: colors.textMuted, textAlign: 'center' },
  upgrade: { backgroundColor: colors.control, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 8 },
}));
