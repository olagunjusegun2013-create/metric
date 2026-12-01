import {
  BellPlus,
  Bookmark,
  CalendarDays,
  Clock,
  Info,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FlightSearchPanel } from '../components/FlightSearchPanel';
import { formatMoney, formatTimestampDetailed, formatTimestampShort } from '../lib/currency';
import type {
  FlexibleDateFare,
  FlightOffer,
  FlightSearchParams,
  MultiCityLegResult,
} from '../types/flight';

interface SearchResultsPageProps {
  params: FlightSearchParams;
  onChangeParams: (next: FlightSearchParams) => void;
  onSubmitSearch: (override?: FlightSearchParams) => void;
  onRefreshPrices: () => void;
  offers: FlightOffer[];
  flexibleDates: FlexibleDateFare[];
  multiCityLegs?: MultiCityLegResult[];
  activeMultiCityLegIndex?: number;
  onSelectMultiCityLeg?: (idx: number) => void;
  loading: boolean;
  refreshing: boolean;
  flexLoading: boolean;
  error: string | null;
  notices: string[];
  isSampleData: boolean;
  priceSource: 'live' | 'cached';
  isCached: boolean;
  lastRetrievedAt: string | null;
  onSelectBooking: (offer: FlightOffer) => void;
  onSaveFlight: (offer: FlightOffer) => Promise<void>;
  onCreateAlertForRoute: (offer: FlightOffer) => void;
  savedFlightKeys: Set<string>;
}

type SortKey = 'cheapest' | 'fastest' | 'earliest' | 'latest';

export function SearchResultsPage({
  params,
  onChangeParams,
  onSubmitSearch,
  onRefreshPrices,
  offers,
  flexibleDates,
  multiCityLegs = [],
  activeMultiCityLegIndex = 0,
  onSelectMultiCityLeg,
  loading,
  refreshing,
  flexLoading,
  error,
  notices,
  isSampleData,
  priceSource,
  isCached,
  lastRetrievedAt,
  onSelectBooking,
  onSaveFlight,
  onCreateAlertForRoute,
  savedFlightKeys,
}: SearchResultsPageProps) {
  const [sortBy, setSortBy] = useState<SortKey>('cheapest');
  const [stopsFilter, setStopsFilter] = useState<'all' | '0' | '1'>('all');
  const [depWindow, setDepWindow] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  const [selectedAirlines, setSelectedAirlines] = useState<string[]>([]);
  const [maxPrice, setMaxPrice] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const safeOffers = useMemo(() => (Array.isArray(offers) ? offers : []), [offers]);
  const safeFlexibleDates = useMemo(
    () => (Array.isArray(flexibleDates) ? flexibleDates : []),
    [flexibleDates]
  );
  const safeNotices = useMemo(() => (Array.isArray(notices) ? notices : []), [notices]);

  const { lowestFare, highestFare } = useMemo(() => {
    if (safeOffers.length === 0) return { lowestFare: 0, highestFare: 0 };
    const fares = safeOffers.map((o) => o.fareAmount);
    return {
      lowestFare: Math.min(...fares),
      highestFare: Math.max(...fares),
    };
  }, [safeOffers]);

  useEffect(() => {
    setMaxPrice(highestFare);
    setSelectedAirlines([]);
  }, [highestFare]);

  const airlines = useMemo(() => {
    return Array.from(new Set(safeOffers.map((o) => o.airline))).sort();
  }, [safeOffers]);

  const filteredOffers = useMemo(() => {
    const list = safeOffers.filter((offer) => {
      if (stopsFilter === '0' && offer.stops !== 0) return false;
      if (stopsFilter === '1' && offer.stops > 1) return false;
      if (maxPrice > 0 && offer.fareAmount > maxPrice) return false;
      if (selectedAirlines.length > 0 && !selectedAirlines.includes(offer.airline)) return false;

      if (depWindow !== 'all') {
        const depTimeStr = typeof offer.departureTime === 'string' ? offer.departureTime : '';
        const hour = /^\d{2}/.test(depTimeStr) ? Number(depTimeStr.slice(0, 2)) : -1;
        if (hour < 0) return false;
        if (depWindow === 'morning' && (hour < 5 || hour >= 12)) return false;
        if (depWindow === 'afternoon' && (hour < 12 || hour >= 18)) return false;
        if (depWindow === 'evening' && hour >= 5 && hour < 18) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'cheapest') return a.fareAmount - b.fareAmount;
      if (sortBy === 'fastest') return a.durationMinutes - b.durationMinutes;
      if (sortBy === 'earliest') return (a.departureTime || '').localeCompare(b.departureTime || '');
      return (b.departureTime || '').localeCompare(a.departureTime || '');
    });
  }, [safeOffers, stopsFilter, maxPrice, selectedAirlines, depWindow, sortBy]);

  const toggleAirline = (name: string) => {
    setSelectedAirlines((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleSave = async (offer: FlightOffer) => {
    try {
      await onSaveFlight(offer);
      setActionMsg(`Saved ${offer.airline} ${offer.flightNumber} to your dashboard.`);
      setTimeout(() => setActionMsg(null), 3500);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Unable to save flight');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <FlightSearchPanel
        params={params}
        onChange={onChangeParams}
        onSubmit={() => onSubmitSearch()}
        loading={loading}
        variant="solid"
      />

      {/* Multi-City Leg Switcher */}
      {params.tripType === 'multi-city' && multiCityLegs.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Multi-City Itinerary Legs ({multiCityLegs.length} Flights)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a flight leg to compare and verify live carrier fares
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {multiCityLegs.map((leg, idx) => {
              const active = idx === activeMultiCityLegIndex;
              return (
                <button
                  key={`${leg.origin}-${leg.destination}-${idx}`}
                  type="button"
                  onClick={() => onSelectMultiCityLeg?.(idx)}
                  className={`px-3.5 py-2 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-[#0B192C] dark:bg-sky-600 border-[#0B192C] dark:border-sky-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-200 hover:border-sky-500'
                  }`}
                >
                  <p className="text-[11px] font-mono opacity-80">
                    Leg {idx + 1} · {leg.departureDate}
                  </p>
                  <p className="text-xs font-semibold mt-0.5">
                    {leg.origin} → {leg.destination} ({leg.offers.length})
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Cached Fallback Warning or API Notice */}
      {(isCached || priceSource === 'cached' || isSampleData || safeNotices.length > 0) && (
        <div
          className={`flex items-start gap-3 p-4 rounded-xl border text-xs ${
            isCached || priceSource === 'cached'
              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
              : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            {(isCached || priceSource === 'cached') && (
              <p className="font-semibold">
                Cached Fallback Pricing: Displaying previously cached fares — these are not
                real-time prices. Use Refresh Prices to query live offers.
              </p>
            )}
            {safeNotices.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
          </div>
        </div>
      )}

      {actionMsg && (
        <div className="p-3 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-xs font-medium text-sky-900 dark:text-sky-200">
          {actionMsg}
        </div>
      )}

      {/* Indicative Flexible-Date Calendar (±3 Days · Cached) */}
      {(flexLoading || safeFlexibleDates.length > 0) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-sky-600" />
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Nearby Dates Calendar (±3 Days)
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                · Cached indicative fares
              </span>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Select a date to fetch live offers
            </span>
          </div>

          {flexLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
              {Array.from({ length: 7 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {safeFlexibleDates.map((day) => {
                const isSelected = day.date === params.departureDate;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => {
                      const next = { ...params, departureDate: day.date };
                      onChangeParams(next);
                      onSubmitSearch(next);
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      isSelected
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{day.date.slice(5)}</span>
                      {day.isCheapest && (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Lowest
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                      {formatMoney(day.fareAmount, day.currency)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Results Layout: Filter Rail + Clean White Result Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Filters Sidebar */}
        <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Filters
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setStopsFilter('all');
                setDepWindow('all');
                setSelectedAirlines([]);
                setMaxPrice(highestFare);
              }}
              className="text-xs text-sky-700 dark:text-sky-400 hover:underline"
            >
              Reset
            </button>
          </div>

          {/* Stops */}
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Stops</p>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {[
                { id: 'all', label: 'Any' },
                { id: '0', label: 'Direct' },
                { id: '1', label: '≤1 Stop' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStopsFilter(opt.id as 'all' | '0' | '1')}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    stopsFilter === opt.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Max Fare */}
          {highestFare > 0 && (
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Max Fare</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatMoney(maxPrice || highestFare, params.currency)}
                </span>
              </div>
              <input
                type="range"
                min={lowestFare}
                max={highestFare}
                value={maxPrice || highestFare}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>
          )}

          {/* Departure Time */}
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Departure Time
            </p>
            <select
              value={depWindow}
              onChange={(e) =>
                setDepWindow(e.target.value as 'all' | 'morning' | 'afternoon' | 'evening')
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
            >
              <option value="all">Any departure time</option>
              <option value="morning">Morning (05:00 – 11:59)</option>
              <option value="afternoon">Afternoon (12:00 – 17:59)</option>
              <option value="evening">Evening / Night (18:00 – 04:59)</option>
            </select>
          </div>

          {/* Airlines */}
          {airlines.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Airlines
              </p>
              <div className="space-y-2">
                {airlines.map((name) => (
                  <label
                    key={name}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedAirlines.includes(name)}
                      onChange={() => toggleAirline(name)}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span className="truncate">{name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main Results Column */}
        <div className="lg:col-span-9 space-y-4">
          {/* Toolbar: Count, Retrieval Timestamp, Refresh Prices, View Mode, Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
            <div className="space-y-0.5">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {filteredOffers.length}
                </span>{' '}
                offers found for{' '}
                <span className="font-mono font-semibold">
                  {params.origin} → {params.destination}
                </span>
              </p>
              {lastRetrievedAt && (
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span
                    className={
                      isCached || priceSource === 'cached'
                        ? 'font-semibold text-amber-700 dark:text-amber-400'
                        : 'font-semibold text-emerald-700 dark:text-emerald-400'
                    }
                  >
                    {isCached || priceSource === 'cached' ? 'Cached Pricing' : 'Live API Pricing'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Retrieved{' '}
                    <span className="font-mono tabular-nums">
                      {formatTimestampDetailed(lastRetrievedAt)}
                    </span>
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onRefreshPrices}
                disabled={loading || refreshing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-sky-500 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>{refreshing ? 'Refreshing...' : 'Refresh Prices'}</span>
              </button>

              <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                    viewMode === 'cards'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Cards
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                    viewMode === 'table'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Comparison Table
                </button>
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="Sort flights"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-white"
              >
                <option value="cheapest">Sort: Cheapest</option>
                <option value="fastest">Sort: Fastest</option>
                <option value="earliest">Sort: Earliest departure</option>
                <option value="latest">Sort: Latest departure</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="p-6 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
                  Flight search could not be completed
                </p>
                <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => onSubmitSearch()}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold whitespace-nowrap self-start sm:self-center"
              >
                Retry Search
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-32 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : error && safeOffers.length === 0 ? null : safeOffers.length === 0 ? (
            <div className="p-10 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-base font-display font-bold text-slate-900 dark:text-white">
                No flights available for this route and date
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                No carrier itineraries were returned for {params.origin} to {params.destination} on{' '}
                {params.departureDate}. Try another travel date or nearby hub airport.
              </p>
            </div>
          ) : filteredOffers.length === 0 ? (
            <div className="p-10 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-base font-display font-bold text-slate-900 dark:text-white">
                No matching flights found
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Try adjusting your stop filters, expanding your fare slider, or choosing a nearby
                travel date from the flexible-date strip above.
              </p>
              <button
                type="button"
                onClick={() => {
                  setStopsFilter('all');
                  setDepWindow('all');
                  setSelectedAirlines([]);
                  setMaxPrice(highestFare);
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Reset All Filters
              </button>
            </div>
          ) : viewMode === 'table' ? (
            /* Structured Price Comparison Table */
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">Airline</th>
                    <th className="py-3 px-4 font-medium">Departure</th>
                    <th className="py-3 px-4 font-medium">Arrival</th>
                    <th className="py-3 px-4 font-medium">Duration</th>
                    <th className="py-3 px-4 font-medium">Stops</th>
                    <th className="py-3 px-4 font-medium text-right">Total Fare</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredOffers.map((offer) => {
                    const stopList = Array.isArray(offer.stopAirports) ? offer.stopAirports : [];
                    return (
                    <tr
                      key={offer.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {offer.airline}
                        </p>
                        <p className="text-xs font-mono text-slate-500">{offer.flightNumber}</p>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {offer.departureTime}{' '}
                        <span className="text-xs text-slate-500">{offer.origin}</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {offer.arrivalTime}{' '}
                        <span className="text-xs text-slate-500">{offer.destination}</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                        {offer.duration}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                        {offer.stops === 0
                          ? 'Direct'
                          : stopList.length > 0
                            ? `${offer.stops} (${stopList.join(', ')})`
                            : `${offer.stops} stop${offer.stops > 1 ? 's' : ''}`}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-[#0B192C] dark:text-white">
                        {formatMoney(offer.fareAmount, offer.currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectBooking(offer)}
                          className="px-3 py-1.5 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                        >
                          View Booking
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Clean Solid White Flight Result Cards */
            <div className="space-y-3">
              {filteredOffers.map((offer) => {
                const flightKey = `${offer.flightNumber}-${offer.departureDate}-${offer.fareAmount}`;
                const isSaved = savedFlightKeys.has(flightKey);
                const stopList = Array.isArray(offer.stopAirports) ? offer.stopAirports : [];

                return (
                  <article
                    key={offer.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                      {/* Carrier + Times */}
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                        <div className="sm:col-span-4 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-mono text-xs font-bold text-[#0B192C] dark:text-sky-300 shrink-0">
                            {offer.airlineCode}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white truncate">
                              {offer.airline}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono">{offer.flightNumber}</span> · {offer.cabinClass}
                            </p>
                          </div>
                        </div>

                        <div className="sm:col-span-8 flex items-center justify-between gap-4">
                          <div>
                            <p className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                              {offer.departureTime}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                              {offer.origin}
                            </p>
                          </div>

                          <div className="flex-1 text-center px-2">
                            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                              {offer.duration}
                            </p>
                            <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {offer.stops === 0
                                ? 'Direct flight'
                                : stopList.length > 0
                                  ? `${offer.stops} stop via ${stopList.join(', ')}`
                                  : `${offer.stops} stop${offer.stops > 1 ? 's' : ''}`}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                              {offer.arrivalTime}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                              {offer.destination}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Fare + Primary Actions */}
                      <div className="md:w-56 md:pl-5 md:border-l border-slate-100 dark:border-slate-800 flex flex-row md:flex-col items-center md:items-end justify-between gap-3">
                        <div className="md:text-right">
                          <p className="text-xl font-mono font-extrabold tabular-nums text-[#0B192C] dark:text-white">
                            {formatMoney(offer.fareAmount, offer.currency)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {offer.currency} · {params.passengers}{' '}
                            {params.passengers === 1 ? 'traveller' : 'travellers'} ·{' '}
                            {offer.priceStatus === 'unverified'
                              ? 'Verify taxes'
                              : 'Taxes & fees incl.'}
                          </p>
                          {typeof offer.baseFareAmount === 'number' &&
                            typeof offer.taxesAndFeesAmount === 'number' && (
                              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                                Base {formatMoney(offer.baseFareAmount, offer.currency)} + Taxes{' '}
                                {formatMoney(offer.taxesAndFeesAmount, offer.currency)}
                              </p>
                            )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectBooking(offer)}
                          className="px-4 py-2 rounded-lg bg-[#0B192C] dark:bg-sky-600 hover:opacity-95 text-white text-xs font-semibold transition-opacity whitespace-nowrap"
                        >
                          Select & Verify Price
                        </button>
                      </div>
                    </div>

                    {/* Return Leg Summary (Round-trip) */}
                    {offer.inbound && (
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <span>
                          Return: <span className="font-semibold text-slate-800 dark:text-slate-100">{offer.inbound.airline}</span>{' '}
                          <span className="font-mono">{offer.inbound.flightNumber}</span>
                        </span>
                        <span className="font-mono tabular-nums">
                          {offer.inbound.departureTime} {offer.inbound.origin} → {offer.inbound.arrivalTime} {offer.inbound.destination}
                        </span>
                        <span>
                          {offer.inbound.duration} ·{' '}
                          {offer.inbound.stops === 0
                            ? 'Direct'
                            : offer.inbound.stopAirports.length > 0
                              ? `${offer.inbound.stops} stop (${offer.inbound.stopAirports.join(', ')})`
                              : `${offer.inbound.stops} stop${offer.inbound.stops > 1 ? 's' : ''}`}
                        </span>
                      </div>
                    )}

                    {/* Clean unboxed metadata footer */}
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>Baggage: {offer.baggageAllowance}</span>
                        {typeof offer.seatsAvailable === 'number' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {offer.seatsAvailable} seat{offer.seatsAvailable === 1 ? '' : 's'} left
                            </span>
                          </>
                        )}
                        {offer.lastTicketingDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Ticket by {offer.lastTicketingDate}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            offer.priceSource === 'cached' || offer.isCached
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : 'text-emerald-700 dark:text-emerald-400 font-medium'
                          }
                        >
                          {offer.priceSource === 'cached' || offer.isCached ? 'Cached' : 'Live'} ({offer.provider})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Retrieved{' '}
                          <span className="font-mono tabular-nums">
                            {formatTimestampShort(offer.retrievedAt || offer.observedAt)}
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => handleSave(offer)}
                          disabled={isSaved}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 disabled:opacity-50"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>{isSaved ? 'Saved' : 'Save Flight'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCreateAlertForRoute(offer)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400"
                        >
                          <BellPlus className="w-3.5 h-3.5" />
                          <span>Set Price Alert</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
