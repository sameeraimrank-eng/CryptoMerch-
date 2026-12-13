import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { BarChart3, Filter, Flame, RefreshCw, Sparkles, TrendingUp } from 'lucide-react';
import { apiFetch, formatPkr } from '../lib/api';
import type { AnalyticsPayload, CoinTheme } from '../types';

interface AnalyticsSectionProps {
  coinThemes: CoinTheme[];
  isAdminView?: boolean;
}

interface LiveCoinEntry {
  priceUsd: number;
  change24h: number;
}

type LiveMarketMap = Record<string, LiveCoinEntry>;

const COINGECKO_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,dogecoin,chainlink,uniswap&vs_currencies=usd&include_24hr_change=true';

const COIN_BRAND_COLORS: Record<string, string> = {
  BTC: '#F7931A',
  ETH: '#627EEA',
  SOL: '#14F195',
  DOGE: '#C2A633',
  WEB3: '#2563EB',
};

const COIN_DISPLAY_LABELS: Record<string, string> = {
  BTC: '₿ Bitcoin',
  ETH: 'Ξ Ethereum',
  SOL: '◎ Solana',
  DOGE: 'Ð Dogecoin',
  WEB3: 'Web3',
};

const FALLBACK_SIMULATED_RATES: LiveMarketMap = {
  BTC: { priceUsd: 94250, change24h: 4.85 },
  ETH: { priceUsd: 3420, change24h: 3.12 },
  SOL: { priceUsd: 218.4, change24h: 7.64 },
  DOGE: { priceUsd: 0.382, change24h: -1.45 },
  WEB3: { priceUsd: 19.6, change24h: 2.38 },
};

function getDefaultDateRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - 29);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

function formatUsdCompact(price: number): string {
  if (price >= 100) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (price >= 1) return `$${price.toFixed(2)}`;
  return `$${price.toFixed(4)}`;
}

export function AnalyticsSection({ coinThemes, isAdminView = false }: AnalyticsSectionProps) {
  const defaults = getDefaultDateRange();
  const [fromDate, setFromDate] = useState(defaults.from);
  const [toDate, setToDate] = useState(defaults.to);
  const [coin, setCoin] = useState('ALL');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Live CoinGecko market ticker state (60s auto-refresh + offline fallback)
  const [liveMarket, setLiveMarket] = useState<LiveMarketMap>(FALLBACK_SIMULATED_RATES);
  const [isLiveFeed, setIsLiveFeed] = useState(false);
  const [marketSyncTime, setMarketSyncTime] = useState<string | null>(null);
  const [marketSyncing, setMarketSyncing] = useState(false);

  // Bull Run Simulator state
  const [simulating, setSimulating] = useState(false);
  const [simFeedback, setSimFeedback] = useState<string | null>(null);

  // Canvas refs for the 6 Chart.js charts
  const chart1Ref = useRef<HTMLCanvasElement | null>(null);
  const chart2Ref = useRef<HTMLCanvasElement | null>(null);
  const chart3Ref = useRef<HTMLCanvasElement | null>(null);
  const chart4Ref = useRef<HTMLCanvasElement | null>(null);
  const chart5Ref = useRef<HTMLCanvasElement | null>(null);
  const chart6Ref = useRef<HTMLCanvasElement | null>(null);

  const loadAnalytics = useCallback(async (f: string, t: string, c: string, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ from_date: f, to_date: t, coin: c });
      const res = await apiFetch<AnalyticsPayload>(`/api/analytics?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const fetchLiveCoinGecko = useCallback(async () => {
    setMarketSyncing(true);
    try {
      const response = await fetch(COINGECKO_URL, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`CoinGecko HTTP ${response.status}`);
      }
      const json = (await response.json()) as Record<
        string,
        { usd?: number; usd_24h_change?: number } | undefined
      >;

      const mapped: LiveMarketMap = { ...FALLBACK_SIMULATED_RATES };
      if (typeof json.bitcoin?.usd_24h_change === 'number') {
        mapped.BTC = {
          priceUsd: json.bitcoin.usd ?? FALLBACK_SIMULATED_RATES.BTC.priceUsd,
          change24h: Number(json.bitcoin.usd_24h_change.toFixed(2)),
        };
      }
      if (typeof json.ethereum?.usd_24h_change === 'number') {
        mapped.ETH = {
          priceUsd: json.ethereum.usd ?? FALLBACK_SIMULATED_RATES.ETH.priceUsd,
          change24h: Number(json.ethereum.usd_24h_change.toFixed(2)),
        };
      }
      if (typeof json.solana?.usd_24h_change === 'number') {
        mapped.SOL = {
          priceUsd: json.solana.usd ?? FALLBACK_SIMULATED_RATES.SOL.priceUsd,
          change24h: Number(json.solana.usd_24h_change.toFixed(2)),
        };
      }
      if (typeof json.dogecoin?.usd_24h_change === 'number') {
        mapped.DOGE = {
          priceUsd: json.dogecoin.usd ?? FALLBACK_SIMULATED_RATES.DOGE.priceUsd,
          change24h: Number(json.dogecoin.usd_24h_change.toFixed(2)),
        };
      }

      const linkChange = json.chainlink?.usd_24h_change;
      const uniChange = json.uniswap?.usd_24h_change;
      if (typeof linkChange === 'number' || typeof uniChange === 'number') {
        const vals = [linkChange, uniChange].filter((v): v is number => typeof v === 'number');
        const avgChange = vals.reduce((sum, v) => sum + v, 0) / vals.length;
        const avgPrice =
          ((json.chainlink?.usd ?? 0) + (json.uniswap?.usd ?? 0)) / Math.max(1, vals.length);
        mapped.WEB3 = {
          priceUsd: avgPrice,
          change24h: Number(avgChange.toFixed(2)),
        };
      }

      setLiveMarket(mapped);
      setIsLiveFeed(true);
      setMarketSyncTime(
        new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch {
      setLiveMarket(FALLBACK_SIMULATED_RATES);
      setIsLiveFeed(false);
    } finally {
      setMarketSyncing(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(defaults.from, defaults.to, 'ALL');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchLiveCoinGecko();
    const intervalId = window.setInterval(() => {
      fetchLiveCoinGecko();
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [fetchLiveCoinGecko]);

  const handleSelectCoinPill = (symbol: string) => {
    setCoin(symbol);
    loadAnalytics(fromDate, toDate, symbol);
  };

  const handleSimulateOrder = async () => {
    setSimulating(true);
    setSimFeedback(null);
    setError(null);
    try {
      const res = await apiFetch<{
        order: {
          order_code: string;
          product_name: string;
          coin_symbol: string;
          quantity: number;
          total_amount: number;
        };
      }>('/api/admin/simulate-order', {
        method: 'POST',
        body: JSON.stringify({ coin }),
      });
      setSimFeedback(
        `Simulated order ${res.order.order_code}: ${res.order.quantity}× ${res.order.product_name} (${formatPkr(res.order.total_amount)}) added to SQLite.`
      );
      await loadAnalytics(fromDate, toDate, coin, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to simulate order.');
    } finally {
      setSimulating(false);
    }
  };

  // Merge live CoinGecko 24h % change with SQLite Product Sales Change %
  const coinVsSalesMerged = useMemo(() => {
    if (!data) return [];
    return data.charts.coinVsSales.map((row) => {
      const live = liveMarket[row.symbol];
      return {
        ...row,
        brandColor: COIN_BRAND_COLORS[row.symbol] ?? row.accentHex,
        coinPriceChangePercent: live ? live.change24h : row.coinPriceChangePercent,
      };
    });
  }, [data, liveMarket]);

  // Smart "Market-to-Merch" plain-English insight
  const marketInsight = useMemo(() => {
    if (!data || coinVsSalesMerged.length === 0) return null;
    const sorted = [...coinVsSalesMerged].sort(
      (a, b) => b.productSalesChangePercent + b.coinPriceChangePercent - (a.productSalesChangePercent + a.coinPriceChangePercent)
    );
    const lead = sorted[0];
    const marketSign = lead.coinPriceChangePercent >= 0 ? '+' : '';
    const salesSign = lead.productSalesChangePercent >= 0 ? '+' : '';
    const isBull = lead.productSalesChangePercent >= 10 || lead.coinPriceChangePercent >= 1;

    return {
      isBull,
      title: isBull ? 'Bull Run Insight' : 'Market-to-Merch Insight',
      text: `${lead.name} (${lead.symbol}) is ${marketSign}${lead.coinPriceChangePercent.toFixed(1)}% in 24h market trading, while ${lead.symbol} merchandise sales moved ${salesSign}${lead.productSalesChangePercent.toFixed(1)}% (${formatPkr(lead.revenue)} across ${lead.unitsSold} units). ${
        isBull
          ? `Consider featuring ${lead.symbol} hoodies and tees on the homepage to capture momentum.`
          : `Keep ${lead.symbol} bundles visible in featured collections as demand stabilizes.`
      }`,
    };
  }, [data, coinVsSalesMerged]);

  // Chart 1: Dual-Axis Combo Chart (Bars = Merch Sales Growth %, Line = Coin Price Change %)
  useEffect(() => {
    if (!data || !chart1Ref.current || coinVsSalesMerged.length === 0) return;

    const chart1 = new Chart<'bar' | 'line', number[], string>(chart1Ref.current, {
      type: 'bar',
      data: {
        labels: coinVsSalesMerged.map((d) => `${d.name} (${d.symbol})`),
        datasets: [
          {
            type: 'bar',
            label: 'Merch Sales Growth % (Database)',
            data: coinVsSalesMerged.map((d) => d.productSalesChangePercent),
            backgroundColor: coinVsSalesMerged.map((d) => d.brandColor),
            borderRadius: 6,
            yAxisID: 'y',
            order: 2,
          },
          {
            type: 'line',
            label: isLiveFeed ? 'Coin Price Change % (Live 24h)' : 'Coin Price Change % (Simulated)',
            data: coinVsSalesMerged.map((d) => d.coinPriceChangePercent),
            borderColor: '#0F172A',
            backgroundColor: '#0F172A',
            pointBackgroundColor: coinVsSalesMerged.map((d) => d.brandColor),
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 2,
            pointRadius: 6,
            pointHoverRadius: 8,
            borderWidth: 2.5,
            tension: 0.35,
            yAxisID: 'y1',
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'top',
            labels: { boxWidth: 12, font: { family: 'DM Sans', weight: 600 } },
          },
          tooltip: {
            backgroundColor: '#0B1220',
            padding: 12,
            callbacks: {
              label: (ctx) => {
                const val = Number(ctx.parsed.y ?? 0);
                const sign = val >= 0 ? '+' : '';
                return `${ctx.dataset.label}: ${sign}${val.toFixed(2)}%`;
              },
            },
          },
        },
        scales: {
          y: {
            type: 'linear',
            position: 'left',
            title: { display: true, text: 'Merch Sales Growth %', font: { size: 11, weight: 600 } },
            ticks: { callback: (val) => `${val}%` },
            grid: { color: '#F1F5F9' },
          },
          y1: {
            type: 'linear',
            position: 'right',
            title: { display: true, text: 'Coin Price Change %', font: { size: 11, weight: 600 } },
            ticks: { callback: (val) => `${val}%` },
            grid: { drawOnChartArea: false },
          },
          x: { grid: { display: false } },
        },
      },
    });

    return () => {
      chart1.destroy();
    };
  }, [data, coinVsSalesMerged, isLiveFeed]);

  // Charts 2–6: Strictly database-driven charts
  useEffect(() => {
    if (!data) return;
    const instances: Array<{ destroy: () => void }> = [];

    // Chart 2: Top Performing Coin Merch (Horizontal Bar with custom coin brand colors)
    if (chart2Ref.current) {
      instances.push(
        new Chart(chart2Ref.current, {
          type: 'bar',
          data: {
            labels: data.charts.topPerformingCoins.map((c) => `${c.symbol} (${c.unitsSold} units)`),
            datasets: [
              {
                label: 'Revenue (PKR)',
                data: data.charts.topPerformingCoins.map((c) => c.revenue),
                backgroundColor: data.charts.topPerformingCoins.map(
                  (c) => COIN_BRAND_COLORS[c.symbol] ?? c.accentHex
                ),
                borderRadius: 6,
              },
            ],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: {
                ticks: { callback: (val) => `PKR ${Number(val).toLocaleString()}` },
                grid: { color: '#F1F5F9' },
              },
              y: { grid: { display: false } },
            },
          },
        })
      );
    }

    // Chart 3: Product Category Wise Revenue (Doughnut)
    if (chart3Ref.current) {
      instances.push(
        new Chart(chart3Ref.current, {
          type: 'doughnut',
          data: {
            labels: data.charts.categoryRevenue.map((c) => c.category),
            datasets: [
              {
                data: data.charts.categoryRevenue.map((c) => c.revenue),
                backgroundColor: ['#0B1220', '#627EEA', '#F7931A', '#14F195'],
                borderWidth: 2,
                borderColor: '#FFFFFF',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'bottom', labels: { boxWidth: 12 } },
            },
          },
        })
      );
    }

    // Chart 4: Revenue Per Day (Line)
    if (chart4Ref.current) {
      instances.push(
        new Chart(chart4Ref.current, {
          type: 'line',
          data: {
            labels: data.charts.revenuePerDay.map((d) => d.date.slice(5)),
            datasets: [
              {
                label: 'Daily Revenue (PKR)',
                data: data.charts.revenuePerDay.map((d) => d.revenue),
                borderColor: '#0D9488',
                backgroundColor: 'rgba(13, 148, 136, 0.12)',
                fill: true,
                tension: 0.3,
                pointRadius: 3,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: {
                beginAtZero: true,
                ticks: { callback: (val) => `PKR ${Number(val).toLocaleString()}` },
                grid: { color: '#F1F5F9' },
              },
              x: { grid: { display: false } },
            },
          },
        })
      );
    }

    // Chart 5: Sales By Size (Bar)
    if (chart5Ref.current) {
      instances.push(
        new Chart(chart5Ref.current, {
          type: 'bar',
          data: {
            labels: data.charts.salesBySize.map((s) => s.size),
            datasets: [
              {
                label: 'Units Sold',
                data: data.charts.salesBySize.map((s) => s.units),
                backgroundColor: '#1E293B',
                borderRadius: 6,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#F1F5F9' } },
              x: { grid: { display: false } },
            },
          },
        })
      );
    }

    // Chart 6: Order Status Breakdown (Doughnut)
    if (chart6Ref.current) {
      instances.push(
        new Chart(chart6Ref.current, {
          type: 'doughnut',
          data: {
            labels: data.charts.orderStatusBreakdown.map((s) => s.status),
            datasets: [
              {
                data: data.charts.orderStatusBreakdown.map((s) => s.count),
                backgroundColor: ['#D97706', '#2563EB', '#16A34A', '#DC2626'],
                borderWidth: 2,
                borderColor: '#FFFFFF',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'bottom', labels: { boxWidth: 12 } },
            },
          },
        })
      );
    }

    return () => {
      for (const chart of instances) {
        chart.destroy();
      }
    };
  }, [data]);

  return (
    <div className={isAdminView ? '' : 'mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8'}>
      {/* 1. Live Crypto Market Ticker Bar (Top of Dashboard) */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B1220] px-4 py-3 text-xs text-white lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold tracking-wide text-emerald-400">
            <span
              className={`h-2 w-2 rounded-full ${
                isLiveFeed ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            <span>{isLiveFeed ? 'LIVE MARKET' : 'SIMULATED RATES'}</span>
          </div>

          {['BTC', 'ETH', 'SOL', 'DOGE', 'WEB3'].map((sym) => {
            const entry = liveMarket[sym];
            if (!entry) return null;
            const rising = entry.change24h >= 0;
            return (
              <div key={sym} className="inline-flex items-center gap-2 font-mono tabular-nums">
                <span className="font-bold text-slate-200">{sym}</span>
                <span className="text-slate-300">{formatUsdCompact(entry.priceUsd)}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    rising ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                  }`}
                >
                  {rising ? '▲' : '▼'} {rising ? '+' : ''}
                  {entry.change24h.toFixed(2)}%
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {marketSyncTime && (
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              CoinGecko · {marketSyncTime}
            </span>
          )}
          <button
            type="button"
            disabled={marketSyncing}
            onClick={fetchLiveCoinGecko}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${marketSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* 2. Smart "Market-to-Merch" Insight Banner (Plain English Summary) */}
      {marketInsight && (
        <div
          className={`mt-4 flex flex-col justify-between gap-3 rounded-xl border px-5 py-3.5 sm:flex-row sm:items-center ${
            marketInsight.isBull
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-blue-200 bg-blue-50 text-blue-950'
          }`}
        >
          <div className="flex items-start gap-3 text-sm">
            <Flame
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                marketInsight.isBull ? 'text-amber-600' : 'text-blue-600'
              }`}
              aria-hidden="true"
            />
            <p className="leading-snug">
              <span className="font-semibold">{marketInsight.title}: </span>
              <span>{marketInsight.text}</span>
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950 whitespace-nowrap">
            Demo / Simulated Sales &amp; Market Data
          </span>
        </div>
      )}

      {/* Header, Interactive Coin Filter Pills, Date Range & Quick Simulator */}
      <div className="mt-6 space-y-4 border-b border-slate-200 pb-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-600">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Sales &amp; Coin-Market Correlation</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              CryptoMerch Sales Analytics
            </h1>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadAnalytics(fromDate, toDate, coin);
              }}
              className="flex flex-wrap items-end gap-2.5"
            >
              <div>
                <label htmlFor="an-from" className="block text-xs font-medium text-slate-600">
                  From Date
                </label>
                <input
                  id="an-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="an-to" className="block text-xs font-medium text-slate-600">
                  To Date
                </label>
                <input
                  id="an-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply Dates</span>
              </button>
            </form>

            {isAdminView && (
              <button
                type="button"
                disabled={simulating}
                onClick={handleSimulateOrder}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F7931A] px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#e8840e] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{simulating ? 'Simulating...' : 'Simulate New Bull Run Order'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 4. Interactive Coin Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelectCoinPill('ALL')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              coin === 'ALL'
                ? 'bg-[#0B1220] text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Coins
          </button>
          {coinThemes.map((c) => {
            const active = coin === c.symbol;
            const brandColor = COIN_BRAND_COLORS[c.symbol] ?? c.accent_hex;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectCoinPill(c.symbol)}
                style={active ? { backgroundColor: brandColor, color: '#0B1220' } : undefined}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {COIN_DISPLAY_LABELS[c.symbol] ?? `${c.symbol} ${c.name}`}
              </button>
            );
          })}
        </div>
      </div>

      {simFeedback && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <Sparkles className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{simFeedback}</span>
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      {loading || !data ? (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
          ))}
        </div>
      ) : (
        <>
          {/* 4 KPI Summary Cards */}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Revenue (PKR)</p>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatPkr(data.kpis.totalRevenue)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Excludes cancelled orders</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Orders</p>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {data.kpis.totalOrders}
              </p>
              <p className="mt-1 text-xs text-slate-500">Selected window</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Average Order Value (PKR)</p>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatPkr(data.kpis.averageOrderValue)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Per active order</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Top Performing Coin Merch</p>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {data.kpis.topCoin.symbol} · {data.kpis.topCoin.unitsSold} units
              </p>
              <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                {formatPkr(data.kpis.topCoin.revenue)}
              </p>
            </div>
          </div>

          {/* 6 Interactive Charts */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* 3. Engaging Dual-Axis Comparison Combo Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Coin Price Change % vs. Merch Sales Growth %
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Bars track SQLite merch sales growth %; smooth line tracks CoinGecko 24h price change %.
                  </p>
                </div>
                <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-900 whitespace-nowrap shrink-0">
                  Demo / Simulated Sales Data
                </span>
              </div>
              <div className="mt-4 h-72">
                <canvas ref={chart1Ref} />
              </div>
            </div>

            {/* Chart 2: Top Performing Coin Merch */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="font-display text-base font-bold text-slate-900">Top Performing Coin Merch</h2>
              <p className="mt-0.5 text-xs text-slate-500">Ranked by total PKR revenue and units sold.</p>
              <div className="mt-4 h-72">
                <canvas ref={chart2Ref} />
              </div>
            </div>

            {/* Chart 4: Revenue Per Day */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
              <h2 className="font-display text-base font-bold text-slate-900">Revenue Per Day (PKR)</h2>
              <p className="mt-0.5 text-xs text-slate-500">Daily sales trend over the selected date range.</p>
              <div className="mt-4 h-64">
                <canvas ref={chart4Ref} />
              </div>
            </div>

            {/* Chart 3: Product Category Wise Revenue */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
              <h2 className="font-display text-base font-bold text-slate-900">Category Wise Revenue</h2>
              <p className="mt-0.5 text-xs text-slate-500">Hoodies, T-Shirts, and Mugs share.</p>
              <div className="mt-4 h-64">
                <canvas ref={chart3Ref} />
              </div>
            </div>

            {/* Chart 5: Sales By Size */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <h2 className="font-display text-base font-bold text-slate-900">Sales By Size</h2>
              <p className="mt-0.5 text-xs text-slate-500">Units sold across XS, S, M, L, XL, and One Size.</p>
              <div className="mt-4 h-64">
                <canvas ref={chart5Ref} />
              </div>
            </div>

            {/* Chart 6: Order Status Breakdown */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="font-display text-base font-bold text-slate-900">Order Status Breakdown</h2>
              <p className="mt-0.5 text-xs text-slate-500">Pending, Shipped, Delivered, and Cancelled counts.</p>
              <div className="mt-4 h-64">
                <canvas ref={chart6Ref} />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
