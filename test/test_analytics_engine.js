const assert = require('assert');
const engine = require('../src/analytics-engine.js');

const nowMs = Date.parse('2026-12-07T03:00:00Z');
const samplePools = [
  {
    id: 'solana_pool1',
    attributes: {
      address: 'Pool111111111111111111111111111111111111111',
      name: 'SOL / USDC',
      base_token_price_usd: '195.42',
      fdv_usd: '92000000000',
      reserve_in_usd: '18500000',
      volume_usd: { h24: '42000000', h1: '2100000' },
      price_change_percentage: { h24: '4.25', h1: '0.6' },
      transactions: { h24: { buys: 4200, sells: 3900 } },
      pool_created_at: '2026-11-01T00:00:00Z'
    },
    relationships: { dex: { data: { id: 'raydium' } } }
  },
  {
    id: 'solana_pool2',
    attributes: {
      address: 'Pool222222222222222222222222222222222222222',
      name: '<script>alert(1)</script> / SOL',
      base_token_price_usd: '0.00042',
      fdv_usd: '500000',
      reserve_in_usd: '3200',
      volume_usd: { h24: '160000', h1: '40000' },
      price_change_percentage: { h24: '142.5', h1: '35.0' },
      transactions: { h24: { buys: 190, sells: 10 } },
      pool_created_at: '2026-12-07T01:00:00Z'
    },
    relationships: { dex: { data: { id: 'pump-fun' } } }
  }
];

const analysis = engine.analyzePools(samplePools, nowMs);
assert.strictEqual(analysis.summary.totalPools, 2);
assert.strictEqual(analysis.summary.survivedCount, 1);
assert.strictEqual(analysis.summary.survivalRatePct, 50);
assert.strictEqual(analysis.pools[1].name.includes('<script>'), false, 'HTML angle brackets must be stripped');
assert.ok(analysis.pools[1].flags.includes('THIN_LIQUIDITY'));
assert.ok(analysis.pools[1].flags.includes('LOW_LIQ_FDV'));
assert.ok(analysis.pools[1].flags.includes('HIGH_TURNOVER_ANOMALY'));
assert.ok(analysis.pools[1].flags.includes('ORDERFLOW_SKEW'));
assert.ok(analysis.pools[0].health > analysis.pools[1].health);

const md = engine.generateDataBriefMarkdown(analysis, { solPriceUsd: 195.42, solChange24h: 4.25, fetchedAt: '2026-12-07T03:00:00Z' });
assert.ok(md.includes('Solana Long-Tail Liquidity & Survival Brief'));
assert.ok(md.includes('raydium'));
assert.ok(md.includes('geckoterminal.com/solana/pools/'));

const embed = engine.generateEmbedSnippet('https://ontechnologyco.github.io/soltail-radar/', 'new_pools');
assert.ok(embed.includes('embed=1&feed=new_pools'));

const csv = engine.toCsv(analysis);
assert.ok(csv.includes('pool_name,dex,pool_address'));
assert.ok(csv.includes('raydium'));

const eco = engine.analyzeEcosystemCoins([
  { id: 'solana', symbol: 'sol', name: 'Solana', current_price: 195, market_cap: 90000000000, total_volume: 4500000000, price_change_percentage_24h: 3.5 },
  { id: 'jupiter-exchange-solana', symbol: 'jup', name: 'Jupiter', current_price: 1.12, market_cap: 1500000000, total_volume: 150000000, price_change_percentage_24h: -1.2 }
]);
assert.strictEqual(eco.summary.totalCoins, 2);
assert.strictEqual(eco.summary.breadthPct, 50);

console.log('SOLTAIL_ENGINE_TESTS_PASSED:', JSON.stringify(analysis.summary));
