import { ArrowLeft, ArrowRight, Calendar, Clock, Compass, MapPin, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { CuratedDestination } from '../data/destinations';
import { searchFlightsApi } from '../lib/apiClient';
import { formatMoney, formatTimestampDetailed } from '../lib/currency';
import type { CurrencyCode, FlightOffer, FlightSearchParams } from '../types/flight';

interface DestinationDetailPageProps {
  destination: CuratedDestination;
  originIata: string;
  currency: CurrencyCode;
  defaultParams: FlightSearchParams;
  onBack: () => void;
  onSearchDestination: (params: FlightSearchParams) => void;
  onSelectOtherDestination: (dest: CuratedDestination) => void;
  relatedDestinations: CuratedDestination[];
}

export function DestinationDetailPage({
  destination,
  originIata,
  currency,
  defaultParams,
  onBack,
  onSearchDestination,
  onSelectOtherDestination,
  relatedDestinations,
}: DestinationDetailPageProps) {
  const effectiveOrigin =
    originIata && originIata !== destination.iata
      ? originIata
      : destination.defaultOriginIata;

  const [imgFailed, setImgFailed] = useState(false);
  const [checkingFare, setCheckingFare] = useState(false);
  const [fareError, setFareError] = useState<string | null>(null);
  const [verifiedOffer, setVerifiedOffer] = useState<{
    offer: FlightOffer;
    retrievedAt: string;
    priceSource: 'live' | 'cached';
  } | null>(null);

  const launchFullSearch = () => {
    const depDate = new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10);
    const retDate = new Date(Date.now() + 28 * 86400 * 1000).toISOString().slice(0, 10);
    onSearchDestination({
      ...defaultParams,
      origin: effectiveOrigin,
      destination: destination.iata,
      departureDate: defaultParams.departureDate || depDate,
      returnDate:
        defaultParams.tripType === 'round-trip'
          ? defaultParams.returnDate || retDate
          : undefined,
      tripType: defaultParams.tripType === 'multi-city' ? 'round-trip' : defaultParams.tripType,
      currency,
    });
  };

  const handleCheckLiveFare = async () => {
    setCheckingFare(true);
    setFareError(null);
    try {
      const depDate =
        defaultParams.departureDate ||
        new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10);
      const res = await searchFlightsApi({
        origin: effectiveOrigin,
        destination: destination.iata,
        departureDate: depDate,
        tripType: 'one-way',
        passengers: defaultParams.passengers || 1,
        adults: defaultParams.adults || 1,
        children: defaultParams.children || 0,
        infants: defaultParams.infants || 0,
        cabinClass: defaultParams.cabinClass || 'Economy',
        currency,
      });
      if (!res.offers || res.offers.length === 0) {
        setVerifiedOffer(null);
        setFareError(
          `No live offers returned right now for ${effectiveOrigin} → ${destination.iata} on ${depDate}.`
        );
      } else {
        setVerifiedOffer({
          offer: res.offers[0],
          retrievedAt: res.retrievedAt,
          priceSource: res.priceSource,
        });
      }
    } catch (err) {
      setVerifiedOffer(null);
      setFareError(err instanceof Error ? err.message : 'Unable to retrieve live fares.');
    } finally {
      setCheckingFare(false);
    }
  };

  return (
    <div className="pb-16">
      {/* Editorial Hero Banner */}
      <section className="relative min-h-[380px] sm:min-h-[440px] flex items-end bg-[#07101E] text-white overflow-hidden">
        {!imgFailed && (
          <img
            src={destination.imageUrl}
            alt={`${destination.city}, ${destination.country}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#07101E] via-[#07101E]/55 to-[#07101E]/35"
          aria-hidden="true"
        />

        <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-white/85 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Discovery</span>
          </button>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-300 mb-2">
                {destination.continent} · {destination.country} ·{' '}
                <span className="font-mono">{destination.iata}</span>
              </p>
              <h1
                className="font-display font-extrabold tracking-tight text-white [text-wrap:balance]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08 }}
              >
                {destination.city}
              </h1>
              <p className="mt-2 text-base sm:text-lg text-slate-200 leading-relaxed">
                {destination.headline}
              </p>
            </div>

            <button
              type="button"
              onClick={launchFullSearch}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
            >
              <span>Search Flights to {destination.city}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Split */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Overview & Highlights */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                Destination Overview
              </h2>
              <p className="mt-3 text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                {destination.editorialOverview}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div>
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Primary Gateway</span>
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {destination.airportName} ({destination.iata})
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Ideal Season</span>
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {destination.bestSeason}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Clock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Typical Flight Time</span>
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {destination.typicalFlightTime}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Route Planning Notes
              </h3>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {destination.highlights.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 mt-0.5">
                      0{idx + 1}.
                    </span>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Live API Fare Verification Card (Zero Fabricated Prices) */}
          <aside className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  Live Carrier Availability
                </p>
                <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white mt-0.5">
                  {effectiveOrigin} → {destination.iata}
                </h3>
              </div>
              <Compass className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              MyTrip only displays flight prices verified directly through the connected flight
              search API. Query live airline inventory below or open full route results.
            </p>

            {verifiedOffer && (
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Lowest {verifiedOffer.priceSource === 'cached' ? 'Cached' : 'Live'} Fare (1-way)
                  </span>
                  <span className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(verifiedOffer.offer.fareAmount, verifiedOffer.offer.currency)}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {verifiedOffer.offer.airline} ·{' '}
                  <span className="font-mono">{verifiedOffer.offer.flightNumber}</span> ·{' '}
                  {verifiedOffer.offer.stops === 0
                    ? 'Non-stop'
                    : `${verifiedOffer.offer.stops} stop`}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Verified{' '}
                  <span className="font-mono tabular-nums">
                    {formatTimestampDetailed(verifiedOffer.retrievedAt)}
                  </span>
                </p>
              </div>
            )}

            {fareError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {fareError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={handleCheckLiveFare}
                disabled={checkingFare}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:border-sky-500 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingFare ? 'animate-spin' : ''}`} />
                <span>{checkingFare ? 'Querying Live API...' : 'Check Live Fare'}</span>
              </button>

              <button
                type="button"
                onClick={launchFullSearch}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap"
              >
                <span>Compare All Flights</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </aside>
        </div>

        {/* Related Destinations */}
        {relatedDestinations.length > 0 && (
          <section className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-5">
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
              Continue Exploring
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {relatedDestinations.slice(0, 4).map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectOtherDestination(rel)}
                  className="group text-left rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 transition-colors"
                >
                  <div className="aspect-[4/3] w-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <img
                      src={rel.imageUrl}
                      alt={`${rel.city}, ${rel.country}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {rel.continent} · {rel.country}
                      </span>
                      <span className="font-mono">{rel.iata}</span>
                    </div>
                    <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-1">
                      {rel.city}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                      {rel.tagline}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
