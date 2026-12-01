import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CURATED_DESTINATIONS, type CuratedDestination } from '../data/destinations';
import { fetchDestinationHighlights } from '../lib/apiClient';
import { formatMoney } from '../lib/currency';
import type { CurrencyCode, DestinationDeal, FlightSearchParams } from '../types/flight';

interface ExplorePageProps {
  currency: CurrencyCode;
  defaultParams: FlightSearchParams;
  onLaunchSearch: (params: FlightSearchParams) => void;
  onOpenDestinationDetail?: (dest: CuratedDestination) => void;
}

const HUBS = [
  { iata: 'LOS', label: 'Lagos (LOS)' },
  { iata: 'ABV', label: 'Abuja (ABV)' },
  { iata: 'ACC', label: 'Accra (ACC)' },
  { iata: 'NBO', label: 'Nairobi (NBO)' },
  { iata: 'JNB', label: 'Johannesburg (JNB)' },
  { iata: 'LHR', label: 'London (LHR)' },
];

export function ExplorePage({
  currency,
  defaultParams,
  onLaunchSearch,
  onOpenDestinationDetail,
}: ExplorePageProps) {
  const [origin, setOrigin] = useState(defaultParams.origin || 'LOS');
  const [category, setCategory] = useState<string>('All');
  const [deals, setDeals] = useState<DestinationDeal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchDestinationHighlights(origin, currency)
      .then((res) => {
        if (active) setDeals(res.deals);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [origin, currency]);

  const filtered =
    category === 'All' ? deals : deals.filter((d) => d.category === category);

  const handleOpenRoute = (deal: DestinationDeal) => {
    const nextDate = new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10);
    onLaunchSearch({
      ...defaultParams,
      origin: deal.originIata,
      destination: deal.iata,
      departureDate: nextDate,
      tripType: defaultParams.tripType === 'multi-city' ? 'round-trip' : defaultParams.tripType,
      currency,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-1">
            Global &amp; African Corridors
          </p>
          <h1 className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            Explore Global Corridors
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Discover African hubs, Mediterranean getaways, Asian gateways, and direct widebody connections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Departure Hub
          </label>
          <select
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white"
          >
            {HUBS.map((hub) => (
              <option key={hub.iata} value={hub.iata}>
                {hub.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {['All', 'Cheapest', 'Domestic Africa', 'Regional Africa', 'International'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              category === cat
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((deal) => {
            const matchedCatalog = CURATED_DESTINATIONS.find((c) => c.iata === deal.iata);
            return (
              <article
                key={deal.id}
                className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 rounded-xl overflow-hidden transition-colors flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() =>
                    matchedCatalog && onOpenDestinationDetail
                      ? onOpenDestinationDetail(matchedCatalog)
                      : handleOpenRoute(deal)
                  }
                  className="text-left"
                >
                  {deal.imageUrl ? (
                    <div className="aspect-[4/3] w-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={deal.imageUrl}
                        alt={`${deal.city}, ${deal.country}`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                  ) : (
                    <div className="px-5 pt-5 pb-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between">
                      <span className="font-mono text-lg font-bold text-[#0B192C] dark:text-sky-400">
                        {deal.originIata} → {deal.iata}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {deal.duration}
                      </span>
                    </div>
                  )}

                  <div className="p-5 pb-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{deal.continent || deal.category}</span>
                      <span>{deal.stops === 0 ? 'Non-stop' : `${deal.stops} stop`}</span>
                    </div>
                    <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                      {deal.city}, {deal.country}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {deal.tagline}
                    </p>
                  </div>
                </button>

                <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    {typeof deal.lowestFare === 'number' ? (
                      <>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Verified observed fare
                        </p>
                        <p className="text-base font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatMoney(deal.lowestFare, deal.currency)}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {deal.originIata} → {deal.iata} · {deal.duration}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenRoute(deal)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
                  >
                    <span>Compare live fares</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
