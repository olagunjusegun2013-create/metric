import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { revalidateFlightOfferApi } from '../lib/apiClient';
import { formatMoney, formatTimestampDetailed } from '../lib/currency';
import type {
  CurrencyCode,
  FlightOffer,
  FlightSearchParams,
  RevalidatedOfferResponse,
} from '../types/flight';

interface BookingRedirectModalProps {
  offer: FlightOffer | null;
  searchParams: FlightSearchParams;
  onPriceUpdated: (
    offerId: string,
    latestFareAmount: number,
    retrievedAt: string,
    priceStatus?: 'verified' | 'unverified',
    updatedIgnavId?: string,
    breakdown?: {
      baseFareAmount?: number;
      taxesAndFeesAmount?: number;
      seatsAvailable?: number;
      lastTicketingDate?: string;
    }
  ) => void;
  onRefreshSearch: () => void;
  onClose: () => void;
}

export function BookingRedirectModal({
  offer,
  searchParams,
  onPriceUpdated,
  onRefreshSearch,
  onClose,
}: BookingRedirectModalProps) {
  const [revalidation, setRevalidation] = useState<RevalidatedOfferResponse | null>(null);
  const [revalidating, setRevalidating] = useState(false);
  const [revalidationError, setRevalidationError] = useState<string | null>(null);

  const runRevalidation = useCallback(async (targetOffer: FlightOffer) => {
    setRevalidating(true);
    setRevalidationError(null);
    try {
      const result = await revalidateFlightOfferApi({
        ignavId: targetOffer.ignavId,
        amadeusOfferKey: targetOffer.amadeusOfferKey,
        provider: targetOffer.provider,
        origin: targetOffer.origin,
        destination: targetOffer.destination,
        departureDate: targetOffer.departureDate,
        returnDate: targetOffer.returnDate || searchParams.returnDate,
        tripType: targetOffer.returnDate || searchParams.tripType === 'round-trip' ? 'round-trip' : 'one-way',
        passengers: searchParams.passengers,
        adults: searchParams.adults,
        children: searchParams.children,
        infants: searchParams.infants,
        nonStopOnly: searchParams.nonStopOnly,
        cabinClass: targetOffer.cabinClass,
        currency: targetOffer.currency,
        airlineCode: targetOffer.airlineCode,
        flightNumber: targetOffer.flightNumber,
        departureTime: targetOffer.departureTime,
        previousFareAmount: targetOffer.fareAmount,
      });
      setRevalidation(result);
      if (
        (result.status === 'confirmed' || result.status === 'price_changed') &&
        typeof result.latestFareAmount === 'number'
      ) {
        onPriceUpdated(
          targetOffer.id,
          result.latestFareAmount,
          result.retrievedAt,
          result.priceStatus,
          result.updatedIgnavId,
          {
            baseFareAmount: result.baseFareAmount,
            taxesAndFeesAmount: result.taxesAndFeesAmount,
            seatsAvailable: result.seatsAvailable,
            lastTicketingDate: result.lastTicketingDate,
          }
        );
      }
    } catch (err) {
      setRevalidation(null);
      setRevalidationError(
        err instanceof Error ? err.message : 'Unable to verify current airline price.'
      );
    } finally {
      setRevalidating(false);
    }
  }, [
    onPriceUpdated,
    searchParams.adults,
    searchParams.children,
    searchParams.infants,
    searchParams.nonStopOnly,
    searchParams.passengers,
    searchParams.returnDate,
    searchParams.tripType,
  ]);

  useEffect(() => {
    if (!offer) {
      setRevalidation(null);
      setRevalidationError(null);
      setRevalidating(false);
      return;
    }
    void runRevalidation(offer);
    // Only trigger when a different offer ID is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer?.id]);

  if (!offer) return null;

  const stopList = Array.isArray(offer.stopAirports) ? offer.stopAirports : [];
  const links = Array.isArray(revalidation?.links) ? revalidation.links : [];
  const primaryLiveLink = links[0];
  const isExpiredOrUnavailable =
    revalidation?.status === 'expired' || revalidation?.status === 'unavailable';

  const displayAmount =
    typeof revalidation?.latestFareAmount === 'number'
      ? revalidation.latestFareAmount
      : offer.fareAmount;
  const displayCurrency = revalidation?.currency || offer.currency;

  const hasProviderUrl = Boolean(offer.bookingUrl && offer.bookingUrl.startsWith('https://'));
  const destinationUrl =
    primaryLiveLink?.url || (hasProviderUrl ? offer.bookingUrl! : offer.airlineWebsiteUrl);
  const actionLabel = primaryLiveLink
    ? `Book via ${primaryLiveLink.providerName}`
    : hasProviderUrl
      ? 'Continue to Booking'
      : `Visit ${offer.airline} Official Website`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-handoff-title"
    >
      <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
              Live Price Verification & Booking Handoff
            </p>
            <h2
              id="booking-handoff-title"
              className="text-xl font-display font-bold text-slate-900 dark:text-white mt-0.5"
            >
              {offer.originCity} ({offer.origin}) to {offer.destinationCity} ({offer.destination})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking details"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selected itinerary summary */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {offer.airline} · <span className="font-mono">{offer.flightNumber}</span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {offer.departureDate} · {offer.departureTime} – {offer.arrivalTime} ·{' '}
                {offer.duration}
              </p>
              {offer.inbound && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Return: {offer.inbound.flightNumber} · {offer.inbound.departureTime} –{' '}
                  {offer.inbound.arrivalTime} · {offer.inbound.duration}
                </p>
              )}
            </div>
            <div className="text-right shrink-0">
              {revalidation?.status === 'price_changed' && (
                <p className="text-xs font-mono line-through text-slate-400 tabular-nums">
                  {formatMoney(revalidation.previousFareAmount, displayCurrency)}
                </p>
              )}
              <p className="text-lg font-mono font-bold tabular-nums text-[#0B192C] dark:text-white">
                {formatMoney(displayAmount, displayCurrency)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {offer.cabinClass} · {displayCurrency}
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>
              {offer.stops === 0
                ? 'Non-stop'
                : stopList.length > 0
                  ? `${offer.stops} stop (${stopList.join(', ')})`
                  : `${offer.stops} stop${offer.stops > 1 ? 's' : ''}`}
            </span>
            <span>Baggage: {offer.baggageAllowance}</span>
          </div>

          {((typeof (revalidation?.baseFareAmount ?? offer.baseFareAmount) === 'number' &&
            typeof (revalidation?.taxesAndFeesAmount ?? offer.taxesAndFeesAmount) === 'number') ||
            typeof (revalidation?.seatsAvailable ?? offer.seatsAvailable) === 'number' ||
            (revalidation?.lastTicketingDate ?? offer.lastTicketingDate)) && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
              {typeof (revalidation?.baseFareAmount ?? offer.baseFareAmount) === 'number' &&
                typeof (revalidation?.taxesAndFeesAmount ?? offer.taxesAndFeesAmount) === 'number' && (
                  <>
                    <div className="text-slate-500 dark:text-slate-400">
                      Base Fare:{' '}
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMoney(
                          (revalidation?.baseFareAmount ?? offer.baseFareAmount)!,
                          displayCurrency
                        )}
                      </span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 text-right">
                      Taxes & Fees:{' '}
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMoney(
                          (revalidation?.taxesAndFeesAmount ?? offer.taxesAndFeesAmount)!,
                          displayCurrency
                        )}
                      </span>
                    </div>
                  </>
                )}
              {typeof (revalidation?.seatsAvailable ?? offer.seatsAvailable) === 'number' && (
                <div className="text-slate-500 dark:text-slate-400">
                  Seats available:{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {revalidation?.seatsAvailable ?? offer.seatsAvailable}
                  </span>
                </div>
              )}
              {(revalidation?.lastTicketingDate ?? offer.lastTicketingDate) && (
                <div className="text-slate-500 dark:text-slate-400 text-right">
                  Ticketing deadline:{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {revalidation?.lastTicketingDate ?? offer.lastTicketingDate}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Revalidation Status Banner */}
        {revalidating ? (
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-xs text-sky-900 dark:text-sky-200">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0 text-sky-600" />
            <div>
              <p className="font-semibold">Revalidating live fare with airline provider...</p>
              <p className="text-sky-700 dark:text-sky-300 mt-0.5">
                Checking latest seat availability, taxes, and booking links.
              </p>
            </div>
          </div>
        ) : revalidationError ? (
          <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Could not verify live price</p>
                <p>{revalidationError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void runRevalidation(offer)}
              className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        ) : revalidation?.status === 'price_changed' ? (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                Price Updated:{' '}
                {revalidation.priceDelta && revalidation.priceDelta > 0
                  ? `+${formatMoney(revalidation.priceDelta, displayCurrency)}`
                  : revalidation.priceDelta
                    ? `-${formatMoney(Math.abs(revalidation.priceDelta), displayCurrency)}`
                    : ''}
              </p>
              <p>
                {revalidation.message} Updated live fare:{' '}
                <span className="font-mono font-bold">
                  {formatMoney(displayAmount, displayCurrency)}
                </span>{' '}
                (was{' '}
                <span className="font-mono">
                  {formatMoney(revalidation.previousFareAmount, displayCurrency)}
                </span>
                ).
              </p>
              <p className="text-[11px] opacity-80">
                Verified{' '}
                <span className="font-mono tabular-nums">
                  {formatTimestampDetailed(revalidation.retrievedAt)}
                </span>
              </p>
            </div>
          </div>
        ) : isExpiredOrUnavailable ? (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                {revalidation?.status === 'expired' ? 'Offer Expired' : 'Flight Unavailable'}
              </p>
              <p>{revalidation?.message}</p>
            </div>
          </div>
        ) : revalidation?.status === 'confirmed' ? (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">{revalidation.message}</p>
              <p className="text-[11px] opacity-85">
                Live price verified{' '}
                <span className="font-mono tabular-nums">
                  {formatTimestampDetailed(revalidation.retrievedAt)}
                </span>
              </p>
            </div>
          </div>
        ) : null}

        {!revalidating && links.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Verified Booking Providers
            </p>
            <div className="max-h-40 overflow-y-auto space-y-2">
              {links.slice(0, 4).map((link, idx) => (
                <a
                  key={`${link.providerName}-${idx}`}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-sky-500 transition-colors text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {link.providerName}
                    </p>
                    {link.fareName && (
                      <p className="text-slate-500 dark:text-slate-400 truncate">{link.fareName}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {typeof link.priceAmount === 'number' && link.priceCurrency && (
                      <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatMoney(
                          Math.round(link.priceAmount),
                          (link.priceCurrency as CurrencyCode) || displayCurrency
                        )}
                      </span>
                    )}
                    <ExternalLink className="w-3.5 h-3.5 text-sky-600" />
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
          {!isExpiredOrUnavailable && (
            <p>
              <span className="font-semibold text-slate-900 dark:text-white">Provider:</span>{' '}
              {primaryLiveLink
                ? primaryLiveLink.providerName
                : hasProviderUrl
                  ? offer.bookingProviderName
                  : `${offer.airline} Official Website`}
            </p>
          )}
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <p>
              MyTrip compares live fares and never processes payments. Final fare, taxes, and seat
              availability are confirmed directly with the airline or booking provider.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            Close
          </button>

          {isExpiredOrUnavailable ? (
            <button
              type="button"
              onClick={onRefreshSearch}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#0B192C] dark:bg-sky-600 text-white rounded-lg hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh Search Results</span>
            </button>
          ) : (
            <a
              href={destinationUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={revalidating}
              className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#0B192C] dark:bg-sky-600 text-white rounded-lg hover:opacity-95 transition-opacity whitespace-nowrap ${
                revalidating ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              <span>{actionLabel}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
