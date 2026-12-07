(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SolTailEngine = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function safeStr(v, maxLen) {
    const s = String(v == null ? '' : v).replace(/[<>]/g, '').trim();
    return maxLen ? s.slice(0, maxLen) : s;
  }

  function parsePoolItem(raw, nowMs) {
    const attr = (raw && raw.attributes) || raw || {};
    const rel = (raw && raw.relationships) || {};
    const id = safeStr((raw && raw.id) || attr.address || 'unknown', 120);
    const address = safeStr(attr.address || id.replace(/^solana_/, ''), 80);
    const baseTokenId = safeStr(
      (rel.base_token && rel.base_token.data && rel.base_token.data.id) || '',
      100
    ).replace(/^solana_/, '');
    const name = safeStr(attr.name || 'Unknown Pool', 80);
    const dexId = safeStr((rel.dex && rel.dex.data && rel.dex.data.id) || attr.dex_id || 'solana-dex', 40);

    const priceUsd = num(attr.base_token_price_usd);
    const fdvUsd = num(attr.fdv_usd || attr.market_cap_usd);
    const reserveUsd = num(attr.reserve_in_usd);
    const vol24h = num(attr.volume_usd && attr.volume_usd.h24);
    const vol1h = num(attr.volume_usd && attr.volume_usd.h1);
    const change24h = num(attr.price_change_percentage && attr.price_change_percentage.h24);
    const change1h = num(attr.price_change_percentage && attr.price_change_percentage.h1);

    const tx24 = (attr.transactions && attr.transactions.h24) || {};
    const buys24h = num(tx24.buys);
    const sells24h = num(tx24.sells);
    const totalTx24h = buys24h + sells24h;
    const buyRatioPct = totalTx24h > 0 ? Math.round((buys24h / totalTx24h) * 1000) / 10 : 50;

    const createdMs = attr.pool_created_at ? Date.parse(attr.pool_created_at) : NaN;
    const refNow = Number.isFinite(nowMs) ? nowMs : Date.now();
    const ageHours = Number.isFinite(createdMs) ? Math.max(0, Math.round(((refNow - createdMs) / 3600000) * 10) / 10) : null;

    const liqToFdvPct = fdvUsd > 0 ? Math.round((reserveUsd / fdvUsd) * 10000) / 100 : 0;
    const turnover24h = reserveUsd > 0 ? Math.round((vol24h / reserveUsd) * 100) / 100 : 0;

    const flags = [];
    if (reserveUsd < 10000) flags.push('THIN_LIQUIDITY');
    if (fdvUsd > 0 && liqToFdvPct < 2) flags.push('LOW_LIQ_FDV');
    if (turnover24h > 25) flags.push('HIGH_TURNOVER_ANOMALY');
    if (totalTx24h >= 20 && (buyRatioPct >= 85 || buyRatioPct <= 15)) flags.push('ORDERFLOW_SKEW');

    let health = 100;
    if (reserveUsd < 10000) health -= 35;
    else if (reserveUsd < 50000) health -= 15;
    if (fdvUsd > 0 && liqToFdvPct < 2) health -= 20;
    else if (fdvUsd > 0 && liqToFdvPct < 5) health -= 8;
    if (turnover24h > 25) health -= 20;
    else if (turnover24h > 10) health -= 8;
    if (totalTx24h >= 20 && (buyRatioPct >= 85 || buyRatioPct <= 15)) health -= 15;
    if (totalTx24h < 10) health -= 10;
    health = Math.max(0, Math.min(100, Math.round(health)));

    const survived = reserveUsd >= 10000 && totalTx24h >= 10;
    const mintForSwap = baseTokenId || address;

    return {
      id,
      address,
      baseTokenId,
      name,
      dexId,
      priceUsd,
      fdvUsd,
      reserveUsd,
      vol24h,
      vol1h,
      change24h,
      change1h,
      buys24h,
      sells24h,
      totalTx24h,
      buyRatioPct,
      ageHours,
      liqToFdvPct,
      turnover24h,
      health,
      survived,
      flags,
      geckoUrl: 'https://www.geckoterminal.com/solana/pools/' + encodeURIComponent(address),
      solscanUrl: 'https://solscan.io/account/' + encodeURIComponent(address),
      jupiterUrl: 'https://jup.ag/swap/SOL-' + encodeURIComponent(mintForSwap)
    };
  }

  function analyzePools(rawPools, nowMs) {
    const pools = (Array.isArray(rawPools) ? rawPools : []).map(function (p) {
      return parsePoolItem(p, nowMs);
    });

    const total = pools.length;
    const survivedCount = pools.filter(function (p) { return p.survived; }).length;
    const survivalRatePct = total > 0 ? Math.round((survivedCount / total) * 1000) / 10 : 0;
    const totalLiquidityUsd = pools.reduce(function (s, p) { return s + p.reserveUsd; }, 0);
    const totalVol24hUsd = pools.reduce(function (s, p) { return s + p.vol24h; }, 0);
    const avgHealth = total > 0 ? Math.round(pools.reduce(function (s, p) { return s + p.health; }, 0) / total) : 0;
    const flaggedCount = pools.filter(function (p) { return p.flags.length > 0; }).length;

    const byDexMap = {};
    pools.forEach(function (p) {
      if (!byDexMap[p.dexId]) {
        byDexMap[p.dexId] = { dexId: p.dexId, count: 0, survived: 0, totalLiquidityUsd: 0, totalVol24hUsd: 0, healthSum: 0 };
      }
      const d = byDexMap[p.dexId];
      d.count += 1;
      if (p.survived) d.survived += 1;
      d.totalLiquidityUsd += p.reserveUsd;
      d.totalVol24hUsd += p.vol24h;
      d.healthSum += p.health;
    });

    const dexBreakdown = Object.keys(byDexMap).map(function (k) {
      const d = byDexMap[k];
      return {
        dexId: d.dexId,
        count: d.count,
        survived: d.survived,
        survivalRatePct: Math.round((d.survived / d.count) * 1000) / 10,
        totalLiquidityUsd: Math.round(d.totalLiquidityUsd),
        totalVol24hUsd: Math.round(d.totalVol24hUsd),
        avgHealth: Math.round(d.healthSum / d.count)
      };
    }).sort(function (a, b) { return b.totalVol24hUsd - a.totalVol24hUsd; });

    const topMovers = pools.slice().sort(function (a, b) { return b.change24h - a.change24h; }).slice(0, 5);
    const highestRisk = pools.slice().sort(function (a, b) { return a.health - b.health; }).slice(0, 5);

    return {
      summary: {
        totalPools: total,
        survivedCount,
        survivalRatePct,
        totalLiquidityUsd: Math.round(totalLiquidityUsd),
        totalVol24hUsd: Math.round(totalVol24hUsd),
        avgHealth,
        flaggedCount
      },
      dexBreakdown,
      topMovers,
      highestRisk,
      pools
    };
  }

  function analyzeEcosystemCoins(rawCoins) {
    const coins = (Array.isArray(rawCoins) ? rawCoins : []).map(function (c) {
      const mcap = num(c.market_cap);
      const vol = num(c.total_volume);
      const ch24 = num(c.price_change_percentage_24h);
      const volToMcapPct = mcap > 0 ? Math.round((vol / mcap) * 10000) / 100 : 0;
      return {
        id: safeStr(c.id, 60),
        symbol: safeStr(c.symbol, 20).toUpperCase(),
        name: safeStr(c.name, 60),
        priceUsd: num(c.current_price),
        marketCapUsd: mcap,
        vol24hUsd: vol,
        change24h: ch24,
        volToMcapPct,
        coingeckoUrl: 'https://www.coingecko.com/en/coins/' + encodeURIComponent(safeStr(c.id, 60))
      };
    });
    const totalMcap = coins.reduce(function (s, c) { return s + c.marketCapUsd; }, 0);
    const totalVol = coins.reduce(function (s, c) { return s + c.vol24hUsd; }, 0);
    const gainers = coins.filter(function (c) { return c.change24h > 0; }).length;
    const breadthPct = coins.length > 0 ? Math.round((gainers / coins.length) * 1000) / 10 : 0;
    return {
      summary: { totalCoins: coins.length, totalMcapUsd: Math.round(totalMcap), totalVol24hUsd: Math.round(totalVol), gainers, breadthPct },
      coins
    };
  }

  function formatUsd(n) {
    const v = num(n);
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
    return '$' + v.toFixed(2);
  }

  function toCsv(analysis) {
    const headers = ['pool_name', 'dex', 'pool_address', 'price_usd', 'liquidity_usd', 'vol_24h_usd', 'change_24h_pct', 'buy_ratio_pct', 'turnover_24h', 'health_score', 'survived', 'flags', 'geckoterminal_url'];
    const esc = function (v) {
      const s = String(v == null ? '' : v);
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const rows = [headers.join(',')];
    (analysis.pools || []).forEach(function (p) {
      rows.push([
        p.name, p.dexId, p.address, p.priceUsd, p.reserveUsd, p.vol24h,
        p.change24h, p.buyRatioPct, p.turnover24h, p.health, p.survived ? 'YES' : 'NO',
        p.flags.join('|'), p.geckoUrl
      ].map(esc).join(','));
    });
    return '\uFEFF' + rows.join('\n');
  }

  function generateDataBriefMarkdown(analysis, meta) {
    const m = meta || {};
    const s = analysis.summary;
    const ts = safeStr(m.fetchedAt || new Date().toISOString(), 40);
    const sourceUrl = safeStr(m.sourceUrl || 'https://api.geckoterminal.com/api/v2/networks/solana/trending_pools', 200);
    const solLine = m.solPriceUsd ? ('- **SOL Spot Price (CoinGecko):** $' + num(m.solPriceUsd).toFixed(2) + ' (' + (num(m.solChange24h) >= 0 ? '+' : '') + num(m.solChange24h).toFixed(2) + '% 24h)') : '';

    const lines = [
      '# Solana Long-Tail Liquidity & Survival Brief (SolTail Radar)',
      '',
      '- **Generated At:** ' + ts,
      '- **Live Data Source:** ' + sourceUrl,
      solLine,
      '- **Pools Analyzed:** ' + s.totalPools + ' | **Real-Liquidity Survival (>= $10K & >=10 tx):** ' + s.survivedCount + '/' + s.totalPools + ' (' + s.survivalRatePct + '%)',
      '- **Aggregate Liquidity:** ' + formatUsd(s.totalLiquidityUsd) + ' | **24h Volume:** ' + formatUsd(s.totalVol24hUsd) + ' | **Avg Health Score:** ' + s.avgHealth + '/100',
      '- **Risk-Flagged Pools:** ' + s.flaggedCount + '/' + s.totalPools,
      '',
      '## DEX Liquidity Breakdown',
      '| DEX | Pools | Survival Rate | Liquidity | 24h Volume | Avg Health |',
      '| --- | ---: | ---: | ---: | ---: | ---: |'
    ].filter(Boolean);

    analysis.dexBreakdown.slice(0, 8).forEach(function (d) {
      lines.push('| ' + d.dexId + ' | ' + d.count + ' | ' + d.survivalRatePct + '% | ' + formatUsd(d.totalLiquidityUsd) + ' | ' + formatUsd(d.totalVol24hUsd) + ' | ' + d.avgHealth + '/100 |');
    });

    lines.push('', '## Top 5 24h Movers (Traceable Links)');
    analysis.topMovers.forEach(function (p, idx) {
      lines.push((idx + 1) + '. **' + p.name + '** (' + p.dexId + '): ' + (p.change24h >= 0 ? '+' : '') + p.change24h.toFixed(2) + '% 24h | Liq ' + formatUsd(p.reserveUsd) + ' | Vol ' + formatUsd(p.vol24h) + ' | Health ' + p.health + '/100 — [GeckoTerminal](' + p.geckoUrl + ') · [Solscan](' + p.solscanUrl + ')');
    });

    return lines.join('\n');
  }

  function generateEmbedSnippet(baseUrl, mode) {
    const cleanBase = safeStr(baseUrl || 'https://ontechnologyco.github.io/soltail-radar/', 200);
    const cleanMode = mode === 'new_pools' ? 'new_pools' : 'trending_pools';
    return '<iframe src="' + cleanBase + '?embed=1&feed=' + cleanMode + '" width="100%" height="480" style="border:1px solid #23314d;border-radius:12px;" loading="lazy" title="SolTail Radar — Live Solana Pool Analytics"></iframe>';
  }

  return {
    parsePoolItem,
    analyzePools,
    analyzeEcosystemCoins,
    formatUsd,
    toCsv,
    generateDataBriefMarkdown,
    generateEmbedSnippet
  };
}));
