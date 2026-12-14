import {target as exitPrice,preview as exitPreview} from '@/lib/exit-price';
import {useAuth} from '@/context/auth-context';
import {AccountPrompt} from '@/components/account/account-prompt';
import {formatTimestamp} from '@/lib/format';
import {useNotification} from '@/context/notification-context';
import { useState } from 'react';
import { TextInput, Pressable, ScrollView, Text, View } from 'react-native';
import { MarketIdentityAvatar } from '@/components/market/market-identity-avatar';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { useExchange } from '@/context/exchange-context';
import { formatLeverage, formatMoney, formatPercent, formatPrice } from '@/lib/format';
import { radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-context';
import { createThemedStyles } from '@/theme/use-themed-styles';
import type { OpenOrder, Position, TradeRecord } from '@/types/exchange';

type PortfolioTab = 'Positions' | 'Orders' | 'P&L' | 'Journal';

export default function PortfolioScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { cashBalance, usedMargin, totalEquity, unrealizedPnl, realizedPnl, positions, unavailablePositions, orders, history, settings } = useExchange();
  const [tab, setTab] = useState<PortfolioTab>('Positions');
  const {session}=useAuth();
  if(!session)return <AccountPrompt title="Your portfolio" description="Sign in to see your positions, orders and trading history."/>;
  const counts = { Positions: positions.length + unavailablePositions.length, Orders: orders.length, 'P&L': history.length, Journal: history.length };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}><Text style={styles.title}>Portfolio</Text></View>

        <View style={styles.equity}>
          <Text style={styles.eyebrow}>Total equity</Text>
          <Text style={styles.equityValue}>{formatMoney(totalEquity, settings.currency)}</Text>
          <Text style={[styles.today, { color: unrealizedPnl >= 0 ? colors.positive : colors.negative }]}>{unrealizedPnl >= 0 ? '+' : ''}{formatMoney(unrealizedPnl, settings.currency)} unrealized</Text>
          <Text style={[styles.today, { color: realizedPnl >= 0 ? colors.positive : colors.negative }]}>{realizedPnl >= 0 ? '+' : ''}{formatMoney(realizedPnl, settings.currency)} realized · after fees</Text>
          <View style={styles.balanceMetrics}>
            <BalanceMetric label="Available" value={formatMoney(cashBalance, settings.currency)} />
            <BalanceMetric label="In use" value={formatMoney(usedMargin, settings.currency)} />
          </View>
        </View>

        <View style={styles.tabs}>
          {(['Positions', 'Orders', 'P&L', 'Journal'] as const).map((item) => (
            <Pressable key={item} onPress={() => setTab(item)} style={[styles.tab, tab === item && styles.tabActive]}>
              <Text style={[styles.tabText, tab === item && styles.tabTextActive]}>{item}</Text>
              {item !== 'P&L' ? <View style={[styles.tabBadge, tab === item && styles.tabBadgeActive]}><Text style={[styles.tabCount, tab === item && styles.tabCountActive]}>{counts[item]}</Text></View> : null}
            </Pressable>
          ))}
        </View>

        <View style={styles.list}>
          {tab === 'Positions' ? <PositionsList /> : null}
          {tab === 'Orders' ? <OrdersList /> : null}
          {tab === 'Journal' ? <JournalList /> : null}
          {tab === 'P&L' ? <JournalList pnlHistory /> : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

function BalanceMetric({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return <View style={styles.balanceMetric}><Text style={styles.balanceLabel}>{label}</Text><Text style={styles.balanceValue}>{value}</Text></View>;
}

function PositionsList() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { positions, unavailablePositions, marketFor, priceFor, positionPnl, closePosition, settings, busy, ready, error } = useExchange();
  const notify=useNotification();
  const {saveTargets}=useExchange();
  const [unit,setUnit]=useState('ROI %'),[edit,setEdit]=useState(''),[takeProfit,setTakeProfit]=useState(''),[stopLoss,setStopLoss]=useState(''),[message,setMessage]=useState('');
  const [closing,setClosing]=useState<string|null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  if (!positions.length && !unavailablePositions.length) return <Empty title={ready?"No open positions":error?"Positions temporarily unavailable":"Loading positions…"} />;
  return <>{unavailablePositions.map((position) => <View key={position.positionId} style={styles.item}><View style={styles.itemMain}><View style={styles.itemCopy}><Text style={styles.itemTitle}>Market details unavailable</Text><Text style={styles.context}>Position {position.marketId}</Text><Text style={styles.context}>Lots: {position.positionLots}</Text><Text style={styles.context}>Position details are unavailable. Please retry shortly.</Text></View></View></View>)}{positions.map((position) => {
    const market = marketFor(position.symbol); if (!market) return null;
    const pnl = positionPnl(position); const current = position.markPrice ?? NaN; const open = expanded.has(position.id);
 const tp=exitPrice(takeProfit,unit,position.entryPrice,position.size,position.margin,position.side==='long',true);
 const sl=exitPrice(stopLoss,unit,position.entryPrice,position.size,position.margin,position.side==='long',false);
    const pnlPercent = (pnl / Math.max(position.margin, 1)) * 100;
    return (
      <View key={position.id} style={styles.item}>
        <Pressable onPress={() => toggle(position.id)} style={({ pressed }) => [styles.itemMain, pressed && styles.pressed]}>
          <MarketIdentityAvatar market={market} size={42} />
          <View style={styles.itemCopy}>
            <View style={styles.itemTitleLine}><Text numberOfLines={1} style={styles.itemTitle}>{market.name}</Text><Text style={styles.ticker}>{market.symbol}</Text></View>
            <Text style={[styles.sideMeta, { color: position.side === 'long' ? colors.positive : colors.negative }]}>{position.side === 'long' ? 'Long' : 'Short'} · {formatLeverage(position.leverage)}</Text>
          </View>
          <View style={styles.itemQuote}>
            <Text style={[styles.pnl, { color: pnl >= 0 ? colors.positive : colors.negative }]}>{pnl >= 0 ? '+' : ''}{formatMoney(pnl, settings.currency)}</Text>
            <Text style={[styles.contextMove, { color: pnl >= 0 ? colors.positive : colors.negative }]}>{formatPercent(pnlPercent)}</Text>
          </View>
          <Icon color={colors.textMuted} name="chevron" size={17} />
        </Pressable>
        <View style={styles.priceContext}>
          <Text style={styles.context}>Entry <Text style={styles.contextValue}>{formatPrice(position.entryPrice)}</Text></Text>
          <Icon color={colors.textFaint} name="chevron" size={13} />
          <Text style={styles.context}>Current <Text style={styles.contextValue}>{formatPrice(current)}</Text></Text>
        </View>
        {open ? (
          <View style={styles.details}>
            <Detail label="Position size" value={formatMoney(position.size, settings.currency)} />
            <Detail label="Margin" value={formatMoney(position.margin, settings.currency)} />
            <Detail label="Opened" value={formatAge(position.openedAt)} />
            <Pressable onPress={()=>{setEdit(edit===position.id?'':position.id);setMessage('');setTakeProfit('');setStopLoss('');setUnit('ROI %')}}><Text style={styles.contextValue}>Edit TP / SL</Text></Pressable>
 {edit===position.id&&<View><View style={{flexDirection:'row',gap:18,paddingVertical:8}}>{['ROI %','Price','USD'].map(u=><Pressable key={u} onPress={()=>{setUnit(u);setTakeProfit('');setStopLoss('')}}><Text style={{color:unit===u?'white':'#999'}}>{u}</Text></Pressable>)}</View>
 <TextInput style={styles.contextValue} placeholderTextColor="#999" keyboardType="decimal-pad" placeholder="Take profit" value={takeProfit} onChangeText={setTakeProfit}/>
 <TextInput style={styles.contextValue} placeholderTextColor="#999" keyboardType="decimal-pad" placeholder="Stop loss" value={stopLoss} onChangeText={setStopLoss}/>
 <Text style={styles.context}>{[tp,sl].map(v=>exitPreview(v,position.entryPrice,position.size,position.side==='long',market.lowerBand,market.upperBand)).filter(Boolean).join(' / ')}</Text>
 <Pressable disabled={busy||(!tp&&!sl)||Number.isNaN(tp)||Number.isNaN(sl)} onPress={()=>void saveTargets(position.id,tp,sl).then(()=>setMessage('Saved')).catch(()=>setMessage('Check targets and try again'))}><Text style={styles.contextValue}>Replace both targets · blank clears one</Text></Pressable><Text style={styles.context}>{message}</Text></View>}
 <Pressable disabled={busy||closing!==null||!ready} accessibilityState={{disabled:busy||closing!==null||!ready}} onPress={() => {setClosing(position.id);void closePosition(position.id).catch(e=>notify({title:'Close unavailable',message:e.message,tone:'error'})).finally(()=>setClosing(null));}} style={[styles.outlineButton,(busy||closing!==null||!ready)&&{opacity:0.5}]}><Text style={styles.outlineButtonText}>{closing===position.id?'Closing…':busy?'Awaiting confirmation':'Close position'}</Text></Pressable>
            {busy ? <Text style={styles.context}>A previous account action is awaiting confirmation. BlackBook is checking it automatically.</Text> : null}
          </View>
        ) : null}
      </View>
    );
  })}</>;
}

function OrdersList() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { orders, marketFor, priceFor, cancelOrder, settings, busy, ready, error } = useExchange();
  const notify=useNotification();
  if (!orders.length) return <Empty title={ready?"No open orders":error?"Orders temporarily unavailable":"Loading orders…"} />;
  return <>{orders.map((order: OpenOrder) => {
    const market = marketFor(order.symbol); if (!market) return null;
    const current = priceFor(order.symbol);
    const distance = ((order.targetPrice - current) / current) * 100;
    return (
      <View key={order.id} style={styles.item}>
        <View style={styles.itemMain}>
          <MarketIdentityAvatar market={market} size={42} />
          <View style={styles.itemCopy}>
            <View style={styles.itemTitleLine}><Text numberOfLines={1} style={styles.itemTitle}>{market.name}</Text><Text style={styles.ticker}>{market.symbol}</Text></View>
            <Text style={[styles.sideMeta, { color: order.side === 'long' ? colors.positive : colors.negative }]}>{order.side === 'long' ? 'Long' : 'Short'} · {order.type} · {formatLeverage(order.leverage)}</Text>
            <View style={styles.orderNumbers}>
              <Text style={styles.context}>{order.type==='market'?'Index at submission':'Target'} <Text style={styles.contextValue}>{formatPrice(order.targetPrice)}</Text></Text>
              <Text style={styles.context}>Current <Text style={styles.contextValue}>{formatPrice(current)}</Text></Text>
            </View>
            <Text style={styles.orderMeta}>{formatMoney(order.size, settings.currency)} · placed {formatAge(order.createdAt)}</Text>
          </View>
          <View style={styles.orderQuote}>
            <Text style={[styles.distance, { color: distance >= 0 ? colors.positive : colors.negative }]}>{distance >= 0 ? '+' : ''}{distance.toFixed(2)}%</Text>
            <Pressable disabled={!ready} accessibilityState={{disabled:!ready}} onPress={() => {void cancelOrder(order.id).catch(e=>notify({title:'Cancel unavailable',message:e.message,tone:'error'}));}} style={[styles.cancel,(!ready)&&{opacity:0.5}]}><Text style={styles.cancelText}>{!ready?'Connecting…':busy?'Check & cancel':'Cancel'}</Text></Pressable>
          </View>
        </View>
      </View>
    );
  })}</>;
}

function JournalList({ pnlHistory = false }: { pnlHistory?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { history, marketFor, settings, ready, error } = useExchange();
  if (!history.length) return <Empty title={ready?(pnlHistory?"No P&L history yet":"No journal entries"):error?"Journal temporarily unavailable":"Loading journal…"} />;
  return <>{history.map((record: TradeRecord, index) => {
    const market = marketFor(record.symbol); if (!market) return null;
    const prior = history[index - 1];
    const showDate = !prior || new Date(prior.createdAt).toDateString() !== new Date(record.createdAt).toDateString();
    return (
      <View key={record.id}>
        {showDate ? <Text style={styles.dateHeading}>{formatDate(record.createdAt)}</Text> : null}
        <View style={styles.journalRow}>
          <View style={styles.journalIdentity}>
            <MarketIdentityAvatar market={market} size={38} />
            <View style={[styles.journalEventDot, { backgroundColor: record.pnl === undefined ? colors.textMuted : record.pnl >= 0 ? colors.positive : colors.negative }]} />
          </View>
          <View style={styles.journalCopy}>
            <View style={styles.journalHeadline}>
              <Text numberOfLines={1} style={styles.journalTitle}>{pnlHistory ? market.name : journalTitle(record, market.name)}</Text>
              <Text style={styles.journalTicker}>{market.symbol}</Text>
            </View>
            <Text style={styles.journalDetail}>{record.side === 'long' ? 'Buy' : 'Sell'} · {formatLeverage(record.leverage)} · {formatMoney(record.size, settings.currency)}</Text>
            <Text style={styles.journalDetail}>{formatPrice(record.entryPrice)}{record.exitPrice ? ` → ${formatPrice(record.exitPrice)}` : ''} · fee {formatMoney(record.fee, settings.currency)}</Text>
            {pnlHistory ? <Text style={styles.journalDetail}>Net realized P&L · after trading fees</Text> : null}
          </View>
          {record.pnl !== undefined ? <Text style={[styles.journalPnl, { color: record.pnl >= 0 ? colors.positive : colors.negative }]}>{record.pnl >= 0 ? '+' : ''}{formatMoney(record.pnl, settings.currency)}</Text> : null}
        </View>
      </View>
    );
  })}</>;
}

function Detail({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return <View style={styles.detail}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>;
}

function Empty({ title }: { title: string }) {
  const styles = useStyles();
  return <View style={styles.empty}><Text style={styles.emptyText}>{title}</Text></View>;
}

function journalTitle(record: TradeRecord, name: string) {
  if (record.event === 'closed') return `Closed ${name}`;
  if (record.event === 'cancelled') return `Cancelled ${name} order`;
  if (record.event === 'opened') return `Opened ${name}`;
  return `${name} order filled`;
}

function formatAge(timestamp: number) {
  const minutes = Math.max(1, Math.round((Date.now() - timestamp) / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
}

function formatDate(timestamp: number) {
  return formatTimestamp(timestamp);
}

const useStyles = createThemedStyles((colors) => ({
  content: { paddingBottom: spacing.xl },
  header: { justifyContent: 'center', minHeight: 64, paddingHorizontal: spacing.page },
  title: { color: colors.text, fontFamily: typography.bold, fontSize: 27, letterSpacing: -0.8 },
  equity: { backgroundColor: colors.section, borderBottomColor: colors.dividerSoft, borderBottomWidth: 1, borderTopColor: colors.dividerSoft, borderTopWidth: 1, paddingHorizontal: spacing.page, paddingVertical: spacing.lg },
  eyebrow: { color: colors.textMuted, fontFamily: typography.semibold, fontSize: 11.5 },
  equityValue: { color: colors.text, fontFamily: typography.monoBold, fontSize: 36, fontVariant: ['tabular-nums', 'lining-nums'], letterSpacing: -1.7, marginTop: 4 },
  today: { fontFamily: typography.monoSemibold, fontSize: 11.5, fontVariant: ['tabular-nums'], marginTop: spacing.xs },
  balanceMetrics: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.lg },
  balanceMetric: { minWidth: 100 },
  balanceLabel: { color: colors.textMuted, fontFamily: typography.semibold, fontSize: 10.5 },
  balanceValue: { color: colors.text, fontFamily: typography.monoSemibold, fontSize: 12.5, fontVariant: ['tabular-nums'], marginTop: 4 },
  tabs: { backgroundColor: colors.control, borderRadius: radii.pill, flexDirection: 'row', gap: 3, marginHorizontal: spacing.page, marginTop: spacing.lg, padding: 3 },
  tab: { alignItems: 'center', borderRadius: radii.pill, flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', minHeight: 38 },
  tabActive: { backgroundColor: colors.surfaceRaised },
  tabText: { color: colors.textMuted, fontFamily: typography.semibold, fontSize: 11.5 },
  tabTextActive: { color: colors.text },
  tabBadge: { alignItems: 'center', backgroundColor: colors.surfaceRaised, borderRadius: radii.pill, height: 18, justifyContent: 'center', minWidth: 18, paddingHorizontal: 5 },
  tabBadgeActive: { backgroundColor: colors.text },
  tabCount: { color: colors.textMuted, fontFamily: typography.monoSemibold, fontSize: 9 },
  tabCountActive: { color: colors.bg },
  list: { paddingHorizontal: spacing.page, paddingTop: spacing.sm },
  item: { borderBottomColor: colors.dividerSoft, borderBottomWidth: 1, paddingVertical: spacing.md },
  itemMain: { alignItems: 'center', flexDirection: 'row', minHeight: 48 },
  itemCopy: { flex: 1, marginLeft: spacing.sm, minWidth: 0 },
  itemTitleLine: { alignItems: 'baseline', flexDirection: 'row', gap: spacing.xs },
  itemTitle: { color: colors.text, flexShrink: 1, fontFamily: typography.bold, fontSize: 15.5, letterSpacing: -0.35 },
  ticker: { color: colors.textMuted, fontFamily: typography.monoSemibold, fontSize: 9 },
  sideMeta: { fontFamily: typography.monoSemibold, fontSize: 10.5, marginTop: 4, textTransform: 'capitalize' },
  itemQuote: { alignItems: 'flex-end', marginRight: spacing.xs },
  pnl: { fontFamily: typography.monoBold, fontSize: 12.5, fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  contextMove: { fontFamily: typography.monoSemibold, fontSize: 10.5, fontVariant: ['tabular-nums'], marginTop: 3 },
  context: { color: colors.textMuted, fontFamily: typography.semibold, fontSize: 10 },
  contextValue: { color: colors.text, fontFamily: typography.monoSemibold, fontVariant: ['tabular-nums'] },
  priceContext: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs, marginLeft: 54, marginTop: spacing.sm },
  details: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginLeft: 54, marginTop: spacing.md },
  detail: { minWidth: 84 },
  detailLabel: { color: colors.textMuted, fontFamily: typography.medium, fontSize: 9 },
  detailValue: { color: colors.text, fontFamily: typography.monoSemibold, fontSize: 11, marginTop: 4 },
  outlineButton: { alignItems: 'center', borderColor: colors.divider, borderRadius: radii.pill, borderWidth: 1, height: 34, justifyContent: 'center', paddingHorizontal: spacing.md },
  outlineButtonText: { color: colors.text, fontFamily: typography.semibold, fontSize: 10 },
  cancel: { alignItems: 'center', borderColor: colors.divider, borderRadius: radii.pill, borderWidth: 1, height: 32, justifyContent: 'center', paddingHorizontal: spacing.md },
  cancelText: { color: colors.text, fontFamily: typography.semibold, fontSize: 10 },
  orderNumbers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.sm },
  orderQuote: { alignItems: 'flex-end', alignSelf: 'stretch', justifyContent: 'space-between', marginLeft: spacing.sm },
  distance: { fontFamily: typography.monoSemibold, fontSize: 10.5, fontVariant: ['tabular-nums'] },
  orderMeta: { color: colors.textMuted, fontFamily: typography.mono, fontSize: 9, marginTop: spacing.xs },
  dateHeading: { color: colors.textMuted, fontFamily: typography.semibold, fontSize: 11, marginBottom: spacing.sm, marginTop: spacing.md },
  journalRow: { alignItems: 'flex-start', flexDirection: 'row', minHeight: 84 },
  journalIdentity: { height: 38, position: 'relative', width: 38 },
  journalEventDot: { borderColor: colors.bg, borderRadius: 5, borderWidth: 2, bottom: -1, height: 10, position: 'absolute', right: -1, width: 10 },
  journalCopy: { flex: 1, marginLeft: spacing.sm, minWidth: 0 },
  journalHeadline: { alignItems: 'baseline', flexDirection: 'row', gap: spacing.xs },
  journalTitle: { color: colors.text, flexShrink: 1, fontFamily: typography.bold, fontSize: 14 },
  journalTicker: { color: colors.textMuted, fontFamily: typography.monoSemibold, fontSize: 9 },
  journalDetail: { color: colors.textMuted, fontFamily: typography.mono, fontSize: 9, marginTop: 5 },
  journalPnl: { fontFamily: typography.monoSemibold, fontSize: 11, marginLeft: spacing.xs },
  empty: { alignItems: 'center', paddingVertical: 64 },
  emptyText: { color: colors.textMuted, fontFamily: typography.medium, fontSize: 13 },
  pressed: { opacity: 0.65 },
}));


