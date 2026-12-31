import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMarketCatalog,selectedMarketChange,marketQuote,marketVolumeUsd24h} from '../src/lib/market-catalog.ts';
const known=[{entityId:'club:barcelona',symbol:'FCB',name:'FC Barcelona',category:'Clubs'}];
const index={entityId:'club:barcelona',symbol:'BAR',aliases:['FCB'],referenceMicros:1200000000,lowerMicros:1100000000,upperMicros:1300000000,indexChangePct:2.4};
test('public index data retains app identity and observed change without inventing a trading contract',()=>{
 const [row]=normalizeMarketCatalog([], [index],known);assert.equal(row.symbol,'FCB');assert.equal(row.referenceTicks,'1200000000');assert.equal(row.indexChangePct,2.4);assert.equal(row.tradable,false);assert.equal(row.marketId,'');
});
test('legacy runtime catalogue without symbol or economics remains browseable and cannot enable orders',()=>{
 const [row]=normalizeMarketCatalog([{entityId:'club:barcelona',marketId:'football:barcelona',referenceTicks:'1250000000',marketVersion:'2',marketHash:'hash'}],[index],known);
 assert.equal(row.symbol,'FCB');assert.equal(row.referenceTicks,'1250000000');assert.equal(row.tradable,false);assert.equal(row.indexChangePct,2.4);
});
test('published runtime economics and identity override public display projections',()=>{
 const market={...index,marketId:'football:barcelona',marketVersion:'2',marketHash:'hash',referenceTicks:'1250000000',terms:{priceDecimals:'6',minimumOrderLots:'1',quoteMinorPerIndexUnitPerLot:'100',feePolicyVersion:'2'},marginPolicy:{initialMarginPpm:'200000',maintenanceMarginPpm:'100000'},feePolicy:{policyVersion:'2',makerRatePpm:'200',takerRatePpm:'600'}};
 const [row]=normalizeMarketCatalog([market],[index],known);assert.equal(row.tradable,true);assert.equal(row.terms,market.terms);assert.equal(row.marketHash,'hash');
});


test('BAR/RMD joins legacy FCB/RMD display but retains the backend entity ID for history',()=>{
 const known=[{entityId:'fcb-rmd',symbol:'FCB/RMD',name:'FCB/RMD',category:'Pairs'}];
 const [pair]=normalizeMarketCatalog([{entityId:'pair:bar-rmd',symbol:'BAR/RMD',marketId:'pair:live'}],[],known);
 assert.equal(pair.symbol,'FCB/RMD');assert.equal(pair.entityId,'pair:bar-rmd');assert.equal(pair.marketId,'pair:live');
});

test('runtime close-only flags cannot be overridden by a display projection',()=>{
 const market={...index,marketId:'retired',launchEligible:false,tradable:false,terms:{priceDecimals:'6',minimumOrderLots:'1',quoteMinorPerIndexUnitPerLot:'0.0001',feePolicyVersion:'2'},feePolicy:{policyVersion:'2'},marginPolicy:{initialMarginPpm:'20000',maintenanceMarginPpm:'10000'}};
 const [row]=normalizeMarketCatalog([market],[index],known);assert.equal(row.marketId,'retired');assert.equal(row.tradable,false);
});

test('index and market changes stay distinct and never silently fall back',()=>{
 const market={indexChangePct:-2.4,statistics:{changePct24h:0.3}};
 assert.equal(selectedMarketChange(market,'Index update'),-2.4);
 assert.equal(selectedMarketChange(market,'24h market'),0.3);
 assert.equal(selectedMarketChange({statistics:{changePct24h:'0.3'}},'24h market'),0.3);
 assert.equal(selectedMarketChange({statistics:{changePct24h:null}},'24h market'),0);
 assert.equal(selectedMarketChange({indexChangePct:-2.4},'24h market'),0);
 assert.ok(Number.isNaN(selectedMarketChange({statistics:{changePct24h:0.3}},'Index update')));
});

 test('missing 24h comparisons default to zero without replacing index updates',()=>{
 assert.equal(selectedMarketChange({statistics:{changePct24h:null,volumeLots24h:'0'}},'24h market'),0);
 assert.equal(selectedMarketChange({statistics:{changePct24h:null,volumeLots24h:'10'}},'24h market'),0);
 assert.ok(Number.isNaN(selectedMarketChange(undefined,'24h market')));
 });

test('cards follow the latest market price instead of an unchanged index reference',()=>{
 const market={referenceTicks:'6185786643',terms:{priceDecimals:'6'},statistics:{lastPriceTicks:'6170322176'}};
 assert.equal(marketQuote(market),6170.322176);
 assert.equal(marketQuote({...market,statistics:{}}),6185.786643);
});

import { MAJOR_PAIRS } from '../src/data/pairs.ts';
test('all eight RC4 pairs resolve in production direction with their own market IDs', () => {
  const symbols = ['BAR/RMD', 'MCI/MUN', 'ACM/INT', 'BAY/BVB', 'ARS/CHE', 'HLD/MBP', 'MBP/VJR', 'LMY/RAPH'];
  const trading = symbols.map(symbol => ({symbol, marketId: 'market:' + symbol, entityId: 'pair:' + symbol.toLowerCase().replace('/', '-')}));
  const known = MAJOR_PAIRS.map(({id, title, left, right}) => {
    assert.equal(title, left + '/' + right);
    assert.equal(id, title.toLowerCase().replace('/', '-'));
    return {symbol: title, entityId: id, name: title, category: 'Pairs'};
  });
  assert.equal(known.length, symbols.length);
  const rows = normalizeMarketCatalog(trading, [], known);
  assert.deepEqual(rows.map(row => row.marketId).sort(), trading.map(row => row.marketId).sort());
});

test('24h volume uses chart USD directly even when legacy execution volume is zero',()=>{
 const [row]=normalizeMarketCatalog([{entityId:index.entityId,statistics:{volumeMinor24h:'0',chartVolumeUsd24h:14740}}],[index],known);
 assert.equal(marketVolumeUsd24h(row),14740);
 assert.equal(marketVolumeUsd24h({statistics:{chartVolumeUsd24h:'12.50'}}),12.5);
 assert.equal(marketVolumeUsd24h({statistics:{chartVolumeUsd24h:0}}),0);
});
test('unavailable chart volume stays missing without falling back to executions',()=>{
 for(const chartVolumeUsd24h of [undefined,null,'','  ',-1,'invalid',Infinity]){
  assert.ok(Number.isNaN(marketVolumeUsd24h({statistics:{chartVolumeUsd24h,volumeMinor24h:'800'}})));
 }
});
