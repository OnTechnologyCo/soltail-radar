# SolTail Radar — Solana Long-Tail Liquidity, Survival & Narrative Analytics

> Built for the **Superteam × CoinGecko Long Tail Hackathon** (`Analytics, Data & Media` Track).

- **Live Web App (GitHub Pages):** https://ontechnologyco.github.io/soltail-radar/
- **Embeddable Widget Demo (New Launchpad Pools):** https://ontechnologyco.github.io/soltail-radar/?embed=1&feed=new_pools
- **GitHub Repository:** https://github.com/OnTechnologyCo/soltail-radar

## What It Solves
Solana launches thousands of long-tail tokens daily, but raw price tickers hide thin liquidity, wash-volume turnover anomalies, and extreme orderflow skew. **SolTail Radar** turns live **CoinGecko API** and **GeckoTerminal Solana Onchain API** feeds into:
1. **Launchpad & New-Pool Survival Study:** Live survival rate (`Liquidity >= $10,000` & `24h Tx >= 10`), DEX breakdown (`Raydium`, `Pump.fun`, `Meteora`, `Orca`, etc.), and a deterministic 0–100 Liquidity Health Score.
2. **Solana Ecosystem Narrative Breadth:** Live CoinGecko `solana-ecosystem` market cap, 24h volume, breadth ratio, and volume-to-market-cap turnover.
3. **Traceable Research Briefs & CSV Export:** 1-click Markdown brief where every figure cites its exact live CoinGecko/GeckoTerminal API endpoint, pool address, Solscan link, and Jupiter swap deep link — zero fabricated numbers.
4. **Embeddable Writer Cards (`?embed=1`):** Drop-in `<iframe>` widget for Substack, Medium, and X researchers that stays live after publishing.

## Run Locally (Zero Dependencies)
```bash
# Run automated Node unit tests
node test/test_analytics_engine.js

# Serve locally on http://localhost:8080
npx serve docs
```

## Security & Architecture
- **100% Client-Side Static Web App:** Zero backend secrets, zero committed API keys, zero `innerHTML` (XSS-safe DOM construction).
- **Solana Integration:** Live Solana onchain DEX pools, Solscan & Jupiter deep links, and optional read-only Phantom/Solflare wallet connection.
