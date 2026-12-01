import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AirportInput } from '../components/AirportInput';
import { useAuth } from '../context/AuthContext';
import { fetchPriceIntelligence, searchFlightsApi } from '../lib/apiClient';
import { formatMoney, formatTimestampShort } from '../lib/currency';
import type {
  CabinClass,
  CurrencyCode,
  FlightOffer,
  FlightSearchParams,
  PriceObservationPoint,
} from '../types/flight';

interface PriceIntelligencePageProps {
  currency: CurrencyCode;
  userObservations: PriceObservationPoint[];
  onRecordUserObservation: (params: FlightSearchParams, cheapest?: FlightOffer) => Promise<void>;
  onCreateAlertFromRoute: (origin: string, destination: string, suggestedPrice?: number) => void;
}

export function PriceIntelligencePage({
  currency,
  userObservations,
  onRecordUserObservation,
  onCreateAlertFromRoute,
}: PriceIntelligencePageProps) {
  const { user } = useAuth();
  const [origin, setOrigin] = useState('LOS');
  const [destination, setDestination] = useState('LHR');
  const [travelDate, setTravelDate] = useState(
    new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10)
  );
  const [cabinClass, setCabinClass] = useState<CabinClass>('Economy');
  const [serverObs, setServerObs] = useState<PriceObservationPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPriceIntelligence(origin, destination, currency);
      setServerObs(res.observations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load observations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [origin, destination, currency]);

  const combinedObservations = useMemo(() => {
    const routeKey = `${origin}-${destination}`;
    const matchingUser = userObservations.filter((o) => o.route === routeKey);
    const merged = [...serverObs, ...matchingUser];

    // Deduplicate by close timestamp + price
    const unique: PriceObservationPoint[] = [];
    const seen = new Set<string>();
    for (const item of merged) {
      const key = `${item.observedAt.slice(0, 16)}-${item.observedPrice}-${item.airline}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(item);
      }
    }
    return unique.sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  }, [serverObs, userObservations, origin, destination]);

  const summary = useMemo(() => {
    if (combinedObservations.length === 0) {
      return {
        count: 0,
        lowest: null as number | null,
        highest: null as number | null,
        latest: null as number | null,
        trend: 'insufficient_data' as 'down' | 'up' | 'stable' | 'insufficient_data',
      };
    }
    const prices = combinedObservations.map((o) => o.observedPrice);
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const latest = prices[prices.length - 1];
    let trend: 'down' | 'up' | 'stable' | 'insufficient_data' = 'insufficient_data';
    if (prices.length >= 2) {
      const prev = prices[prices.length - 2];
      if (latest < prev * 0.98) trend = 'down';
      else if (latest > prev * 1.02) trend = 'up';
      else trend = 'stable';
    }
    return { count: combinedObservations.length, lowest, highest, latest, trend };
  }, [combinedObservations]);

  const handleCollectObservation = async () => {
    if (origin === destination) {
      setError('Origin and destination must be different.');
      return;
    }
    setCollecting(true);
    setError(null);
    try {
      const searchParams: FlightSearchParams = {
        origin,
        destination,
        departureDate: travelDate,
        tripType: 'one-way',
        passengers: 1,
        cabinClass,
        currency,
      };
      const result = await searchFlightsApi(searchParams);
      if (result.offers.length > 0 && user && user.emailVerified) {
        await onRecordUserObservation(searchParams, result.offers[0]);
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record fare observation');
    } finally {
      setCollecting(false);
    }
  };

  const chartData = combinedObservations.map((item) => ({
    label: formatTimestampShort(item.observedAt),
    fare: item.observedPrice,
    airline: item.airline,
    provider: item.provider,
    travelDate: item.travelDate,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            Flight Price Intelligence
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Monitor legitimately collected fare observations over time. MyTrip never fabricates
            historical pricing curves or synthetic trend predictions.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onCreateAlertFromRoute(
              origin,
              destination,
              summary.latest ? Math.round(summary.latest * 0.9) : undefined
            )
          }
          className="px-4 py-2.5 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-sm font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
        >
          Set Price Alert for {origin}–{destination}
        </button>
      </div>

      {/* Route Observation Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-3">
          <AirportInput label="Origin" value={origin} onChange={(iata) => setOrigin(iata)} />
        </div>
        <div className="md:col-span-3">
          <AirportInput
            label="Destination"
            value={destination}
            onChange={(iata) => setDestination(iata)}
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Target Travel Date
          </label>
          <input
            type="date"
            value={travelDate}
            onChange={(e) => setTravelDate(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Cabin
          </label>
          <select
            value={cabinClass}
            onChange={(e) => setCabinClass(e.target.value as CabinClass)}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
          >
            <option value="Economy">Economy</option>
            <option value="Premium Economy">Premium Economy</option>
            <option value="Business">Business</option>
            <option value="First">First</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <button
            type="button"
            onClick={handleCollectObservation}
            disabled={collecting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${collecting ? 'animate-spin' : ''}`} />
            <span>{collecting ? 'Checking...' : 'Log Observation'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lowest Recorded Fare</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {summary.lowest !== null ? formatMoney(summary.lowest, currency) : '—'}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Highest Recorded Fare</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {summary.highest !== null ? formatMoney(summary.highest, currency) : '—'}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Most Recent Observation</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {summary.latest !== null ? formatMoney(summary.latest, currency) : '—'}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Observed Price Trend</p>
          <div className="flex items-center gap-2 mt-1">
            {summary.trend === 'down' && <TrendingDown className="w-5 h-5 text-emerald-600" />}
            {summary.trend === 'up' && <TrendingUp className="w-5 h-5 text-amber-600" />}
            <p className="text-lg font-display font-bold text-slate-900 dark:text-white capitalize">
              {summary.trend === 'insufficient_data'
                ? `${summary.count} logged`
                : summary.trend}
            </p>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Based strictly on {summary.count} stored observation{summary.count === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Observed Fare Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Recorded Fare History — {origin} to {destination}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Observed fares only (not predictive forecasts). Each point represents a recorded query.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="h-72 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
        ) : chartData.length === 0 ? (
          <div className="h-72 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-center p-6 space-y-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No fare observations recorded yet for {origin}–{destination}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
              MyTrip does not invent historical price data. Click &ldquo;Log Observation&rdquo;
              above or search this route to record the first real observation.
            </p>
            <button
              type="button"
              onClick={handleCollectObservation}
              className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500"
            >
              Record First Observation
            </button>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                <defs>
                  <linearGradient id="fareGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284C7" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0284C7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(val) => `${Number(val).toLocaleString()}`}
                />
                <Tooltip
                  formatter={(value: unknown) => [
                    formatMoney(Number(value), currency),
                    'Observed Fare',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="fare"
                  stroke="#0284C7"
                  strokeWidth={2}
                  fill="url(#fareGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Observation Ledger Table */}
      {combinedObservations.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Collected Fare Observation Log
            </h3>
          </div>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-medium">Observed At</th>
                <th className="py-3 px-4 font-medium">Travel Date</th>
                <th className="py-3 px-4 font-medium">Airline</th>
                <th className="py-3 px-4 font-medium">Provider</th>
                <th className="py-3 px-4 font-medium text-right">Observed Fare</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {[...combinedObservations].reverse().map((obs) => (
                <tr key={obs.id}>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {formatTimestampShort(obs.observedAt)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {obs.travelDate}
                  </td>
                  <td className="py-3 px-4 text-slate-900 dark:text-white">{obs.airline}</td>
                  <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                    {obs.provider}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#0B192C] dark:text-white">
                    {formatMoney(obs.observedPrice, obs.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
