import {
  ArrowRight,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  TrendingDown,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FlightSearchPanel } from '../components/FlightSearchPanel';
import {
  CONTINENTS,
  CURATED_DESTINATIONS,
  type CuratedDestination,
  type DestinationContinent,
} from '../data/destinations';
import { fetchDestinationHighlights } from '../lib/apiClient';
import { formatMoney } from '../lib/currency';
import type { DestinationDeal, FlightSearchParams } from '../types/flight';

interface HomePageProps {
  searchParams: FlightSearchParams;
  onChangeParams: (next: FlightSearchParams) => void;
  onRunSearch: (override?: FlightSearchParams) => void;
  onNavigateExplore: () => void;
  onNavigateIntelligence: () => void;
  onOpenDestinationDetail: (destination: CuratedDestination) => void;
}

const HUB_OPTIONS = [
  { iata: 'LOS', label: 'Lagos (LOS)' },
  { iata: 'ABV', label: 'Abuja (ABV)' },
  { iata: 'ACC', label: 'Accra (ACC)' },
  { iata: 'NBO', label: 'Nairobi (NBO)' },
  { iata: 'JNB', label: 'Johannesburg (JNB)' },
  { iata: 'LHR', label: 'London (LHR)' },
];

export function HomePage({
  searchParams,
  onChangeParams,
  onRunSearch,
  onNavigateExplore,
  onNavigateIntelligence,
  onOpenDestinationDetail,
}: HomePageProps) {
  const heroSlides = useMemo(
    () => CURATED_DESTINATIONS.filter((d) => d.isHeroFeatured),
    []
  );
  const popularDestinations = useMemo(
    () => CURATED_DESTINATIONS.filter((d) => d.isPopular),
    []
  );
  const trendingDestinations = useMemo(
    () => CURATED_DESTINATIONS.filter((d) => d.isTrending),
    []
  );

  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());

  const [deals, setDeals] = useState<DestinationDeal[]>([]);
  const [activeContinent, setActiveContinent] = useState<'All' | DestinationContinent>('All');
  const [trendingHub, setTrendingHub] = useState<string>(searchParams.origin || 'LOS');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion || isPaused || heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, isPaused, heroSlides.length]);

  useEffect(() => {
    let mounted = true;
    fetchDestinationHighlights(trendingHub || 'LOS', searchParams.currency)
      .then((res) => {
        if (mounted) setDeals(res.deals);
      })
      .catch(() => {
        // leave empty gracefully
      });
    return () => {
      mounted = false;
    };
  }, [trendingHub, searchParams.currency]);

  const verifiedDealByIata = useMemo(() => {
    const map = new Map<string, DestinationDeal>();
    for (const d of deals) {
      map.set(d.iata, d);
    }
    return map;
  }, [deals]);

  const continentDestinations = useMemo(() => {
    if (activeContinent === 'All') return CURATED_DESTINATIONS;
    return CURATED_DESTINATIONS.filter((d) => d.continent === activeContinent);
  }, [activeContinent]);

  const activeSlide = heroSlides[activeSlideIdx] ?? heroSlides[0];

  const handlePrevSlide = () => {
    setActiveSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  const handleNextSlide = () => {
    setActiveSlideIdx((prev) => (prev + 1) % heroSlides.length);
  };

  const handleImageError = (id: string) => {
    setFailedImages((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const launchDestinationSearch = (dest: CuratedDestination, originOverride?: string) => {
    const origin =
      originOverride && originOverride !== dest.iata
        ? originOverride
        : searchParams.origin && searchParams.origin !== dest.iata
          ? searchParams.origin
          : dest.defaultOriginIata;
    const nextDate =
      searchParams.departureDate ||
      new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10);
    const returnDate =
      searchParams.returnDate ||
      new Date(Date.now() + 28 * 86400 * 1000).toISOString().slice(0, 10);
    const nextParams: FlightSearchParams = {
      ...searchParams,
      origin,
      destination: dest.iata,
      departureDate: nextDate,
      returnDate: searchParams.tripType === 'round-trip' ? returnDate : undefined,
      tripType: searchParams.tripType === 'multi-city' ? 'round-trip' : searchParams.tripType,
    };
    onChangeParams(nextParams);
    onRunSearch(nextParams);
  };

  return (
    <div>
      {/* A. Destination Carousel Hero with Integrated Glassmorphism Flight Search */}
      <section
        aria-roledescription="carousel"
        aria-label="Featured international destinations"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative z-20 bg-[#07101E] text-white min-h-[620px] lg:min-h-[680px] flex flex-col justify-between"
      >
        {/* Crossfading Destination Backdrop Images */}
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
          {heroSlides.map((slide, idx) => {
            const isCurrent = idx === activeSlideIdx;
            const isAdjacent =
              idx === (activeSlideIdx + 1) % heroSlides.length ||
              idx === (activeSlideIdx - 1 + heroSlides.length) % heroSlides.length;
            const imgBroken = failedImages.has(slide.id);

            return (
              <div
                key={slide.id}
                className={`absolute inset-0 ${
                  prefersReducedMotion ? '' : 'transition-opacity duration-700 ease-out'
                } ${isCurrent ? 'opacity-100 z-0' : 'opacity-0 pointer-events-none'}`}
              >
                {!imgBroken ? (
                  <img
                    src={slide.imageUrl}
                    alt={`${slide.city}, ${slide.country}`}
                    loading={isCurrent || isAdjacent ? 'eager' : 'lazy'}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => handleImageError(slide.id)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0B192C] via-[#132948] to-[#07101E]" />
                )}
              </div>
            );
          })}
          {/* Subtle dark overlay to maintain text readability */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#07101E]/60 via-[#07101E]/35 to-[#07101E]/85" />
        </div>

        {/* Hero Composition: Upper Headlines/Controls + Lower Glassmorphism Search Bar */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8 sm:pt-16 sm:pb-10 lg:pt-20 lg:pb-12 flex-1 flex flex-col justify-between gap-8 lg:gap-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl" aria-live="polite">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-300 mb-3">
                {activeSlide.continent} · {activeSlide.country} ·{' '}
                <span className="font-mono">{activeSlide.iata}</span>
              </p>

              <h1
                className="font-display font-extrabold tracking-tight text-white [text-wrap:balance]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', lineHeight: 1.08 }}
              >
                {activeSlide.city}. {activeSlide.headline}
              </h1>

              <p className="mt-3 text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
                {activeSlide.tagline}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onOpenDestinationDetail(activeSlide)}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-sky-300 hover:text-white transition-colors whitespace-nowrap"
                >
                  <span>Explore {activeSlide.city} Guide</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-white/35" aria-hidden="true">
                  |
                </span>
                <button
                  type="button"
                  onClick={() => launchDestinationSearch(activeSlide)}
                  className="text-sm font-medium text-white/90 hover:text-white underline underline-offset-4 transition-colors whitespace-nowrap"
                >
                  Find flights to {activeSlide.iata}
                </button>
              </div>
            </div>

            {/* Carousel Controls: Prev / Pagination / Next / Pause */}
            <div className="flex items-center gap-3 self-start lg:self-end">
              <button
                type="button"
                onClick={handlePrevSlide}
                aria-label="Previous destination"
                className="w-11 h-11 rounded-full bg-[#07101E]/60 hover:bg-[#07101E]/85 border border-white/25 flex items-center justify-center text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div
                role="tablist"
                aria-label="Destination slides"
                className="flex items-center gap-1.5 px-2"
              >
                {heroSlides.map((slide, idx) => {
                  const selected = idx === activeSlideIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-label={`View ${slide.city}, ${slide.country}`}
                      onClick={() => setActiveSlideIdx(idx)}
                      className="py-3 px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                    >
                      <span
                        className={`block h-1 rounded-full transition-all ${
                          selected
                            ? 'w-7 bg-sky-400'
                            : 'w-2.5 bg-white/40 hover:bg-white/75'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleNextSlide}
                aria-label="Next destination"
                className="w-11 h-11 rounded-full bg-[#07101E]/60 hover:bg-[#07101E]/85 border border-white/25 flex items-center justify-center text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setIsPaused((prev) => !prev)}
                aria-label={isPaused ? 'Resume destination rotation' : 'Pause destination rotation'}
                className="w-11 h-11 rounded-full bg-[#07101E]/60 hover:bg-[#07101E]/85 border border-white/25 flex items-center justify-center text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="w-full">
            <FlightSearchPanel
              params={searchParams}
              onChange={onChangeParams}
              onSubmit={() => onRunSearch()}
              variant="glass"
            />
          </div>
        </div>
      </section>

      {/* B. Popular Destinations Gallery */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-1">
              Curated Global Gateways
            </p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
              Popular Destinations
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Select any destination to read the travel brief or query live airline fares.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateExplore}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
          >
            <span>Explore all corridors</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {popularDestinations.map((dest) => {
            const verifiedDeal = verifiedDealByIata.get(dest.iata);
            const verifiedFare =
              verifiedDeal && typeof verifiedDeal.lowestFare === 'number'
                ? verifiedDeal.lowestFare
                : null;
            const imgBroken = failedImages.has(`pop-${dest.id}`);

            return (
              <article
                key={dest.id}
                className="group rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 transition-colors flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => onOpenDestinationDetail(dest)}
                  className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  <div className="aspect-[4/3] w-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    {!imgBroken ? (
                      <img
                        src={dest.imageUrl}
                        alt={`${dest.city}, ${dest.country}`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => handleImageError(`pop-${dest.id}`)}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#0B192C] text-white font-display font-bold text-lg">
                        {dest.city}
                      </div>
                    )}
                  </div>

                  <div className="p-4 pb-3">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {dest.continent} · {dest.country}
                      </span>
                      <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                        {dest.iata}
                      </span>
                    </div>
                    <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white mt-1">
                      {dest.city}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                      {dest.tagline}
                    </p>
                  </div>
                </button>

                <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    {verifiedFare !== null ? (
                      <>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Verified fare
                        </p>
                        <p className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatMoney(verifiedFare, verifiedDeal!.currency)}
                        </p>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => launchDestinationSearch(dest)}
                        className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
                      >
                        Search flights →
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenDestinationDetail(dest)}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                  >
                    Guide
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* C. Explore by Continent */}
      <section className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-1">
                Regional &amp; Long-Haul Routes
              </p>
              <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                Explore by Continent
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {CONTINENTS.map((cont) => (
                <button
                  key={cont}
                  type="button"
                  onClick={() => setActiveContinent(cont)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeContinent === cont
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cont}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {continentDestinations.map((dest) => {
              const imgBroken = failedImages.has(`cont-${dest.id}`);
              return (
                <div
                  key={dest.id}
                  className="group rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 transition-colors p-4 flex items-center gap-4"
                >
                  <button
                    type="button"
                    onClick={() => onOpenDestinationDetail(dest)}
                    className="w-24 h-24 rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0"
                  >
                    {!imgBroken ? (
                      <img
                        src={dest.imageUrl}
                        alt={`${dest.city}, ${dest.country}`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => handleImageError(`cont-${dest.id}`)}
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#0B192C] text-white font-mono text-xs">
                        {dest.iata}
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{dest.country}</span>
                      <span className="font-mono font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                        {dest.iata}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenDestinationDetail(dest)}
                      className="text-left block w-full"
                    >
                      <h3 className="text-base font-display font-bold text-slate-900 dark:text-white truncate hover:underline">
                        {dest.city}
                      </h3>
                    </button>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {dest.typicalFlightTime}
                    </p>
                    <div className="pt-1 flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => launchDestinationSearch(dest)}
                        className="font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
                      >
                        Search flights
                      </button>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenDestinationDetail(dest)}
                        className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                      >
                        Destination details
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* D. Trending Destinations (Grid + Departure Hub Selector) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-1">
              Seasonal Demand &amp; Direct Links
            </p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
              Trending Destinations
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Choose your departure hub and click any trending route to fetch live fares.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <label
              htmlFor="trending-hub-select"
              className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              Departing from
            </label>
            <select
              id="trending-hub-select"
              value={trendingHub}
              onChange={(e) => setTrendingHub(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white"
            >
              {HUB_OPTIONS.map((hub) => (
                <option key={hub.iata} value={hub.iata}>
                  {hub.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {trendingDestinations.slice(0, 5).map((dest, idx) => {
            const isLead = idx === 0;
            const spanClass = isLead
              ? 'md:col-span-6 md:row-span-2 min-h-[340px]'
              : 'md:col-span-3 min-h-[180px]';
            const effectiveOrigin = trendingHub === dest.iata ? dest.defaultOriginIata : trendingHub;
            const verifiedDeal = verifiedDealByIata.get(dest.iata);
            const verifiedFare =
              verifiedDeal && typeof verifiedDeal.lowestFare === 'number'
                ? verifiedDeal.lowestFare
                : null;
            const imgBroken = failedImages.has(`trend-${dest.id}`);

            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => launchDestinationSearch(dest, effectiveOrigin)}
                className={`group relative rounded-xl overflow-hidden text-left bg-[#0B192C] text-white ${spanClass} flex items-end p-5 border border-slate-200 dark:border-slate-800 hover:border-sky-500 transition-colors`}
              >
                {!imgBroken && (
                  <img
                    src={dest.imageUrl}
                    alt={`${dest.city}, ${dest.country}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => handleImageError(`trend-${dest.id}`)}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#07101E]/90 via-[#07101E]/40 to-transparent"
                  aria-hidden="true"
                />
                <div className="relative z-10 w-full flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono text-sky-300">
                      {effectiveOrigin} → {dest.iata} · {dest.bestSeason}
                    </p>
                    <h3
                      className={`font-display font-bold text-white mt-0.5 ${
                        isLead ? 'text-2xl' : 'text-lg'
                      }`}
                    >
                      {dest.city}, {dest.country}
                    </h3>
                    {isLead && (
                      <p className="text-xs text-slate-200 mt-1 line-clamp-2 max-w-md">
                        {dest.tagline}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    {verifiedFare !== null ? (
                      <p className="text-sm font-mono font-bold tabular-nums text-white">
                        {formatMoney(verifiedFare, verifiedDeal!.currency)}
                      </p>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300">
                        <span>Live fares</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* E. Flight Price Intelligence Section */}
      <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-1">
                Verified Carrier Intelligence
              </p>
              <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                Smarter Fare Decisions, Built on Real Observations.
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                MyTrip pairs live Amadeus and Ignav flight offers with flexible travel-date
                calendars and transparent route observations without hidden markups.
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateIntelligence}
              className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Open Price Intelligence</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
              <TrendingDown className="w-5 h-5 text-sky-600 dark:text-sky-400 mb-3" />
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Observed Price Intelligence
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                Every route search logs genuine observed fares over time so you can separate true
                price drops from seasonal noise.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
              <Calendar className="w-5 h-5 text-sky-600 dark:text-sky-400 mb-3" />
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Flexible Travel Date Finder
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                Compare ±3 days around your planned departure to uncover lower fares on neighboring
                mid-week departures.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
              <Bell className="w-5 h-5 text-sky-600 dark:text-sky-400 mb-3" />
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Target-Fare Drop Alerts
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                Set a target budget for Lagos, London, Paris, Dubai, or Cape Town routes and receive
                cooldown-protected email and browser alerts.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
