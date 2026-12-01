import { ArrowLeftRight, ChevronDown, Minus, Plus, Search, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CURRENCY_OPTIONS } from '../lib/currency';
import type {
  CabinClass,
  CurrencyCode,
  FlightSearchParams,
  FlightSegmentQuery,
  TripType,
} from '../types/flight';
import { AirportInput } from './AirportInput';

interface FlightSearchPanelProps {
  params: FlightSearchParams;
  onChange: (next: FlightSearchParams) => void;
  onSubmit: () => void;
  loading?: boolean;
  variant?: 'glass' | 'solid';
}

const CABIN_OPTIONS: CabinClass[] = ['Economy', 'Premium Economy', 'Business', 'First'];

function offsetDate(baseDate: string, addDays: number): string {
  const base = baseDate ? new Date(`${baseDate}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + addDays * 86400 * 1000).toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() + addDays);
  return base.toISOString().slice(0, 10);
}

export function FlightSearchPanel({
  params,
  onChange,
  onSubmit,
  loading = false,
  variant = 'solid',
}: FlightSearchPanelProps) {
  const isGlass = variant === 'glass';
  const [travellersOpen, setTravellersOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const adults = Math.max(1, params.adults ?? params.passengers ?? 1);
  const children = Math.max(0, params.children ?? 0);
  const infants = Math.max(0, Math.min(adults, params.infants ?? 0));
  const totalTravellers = adults + children + infants;

  const activeSegments: FlightSegmentQuery[] =
    params.segments && params.segments.length >= 2
      ? params.segments
      : [
          {
            origin: params.origin || 'LOS',
            destination: params.destination || 'LHR',
            departureDate: params.departureDate,
          },
          {
            origin: params.destination || 'LHR',
            destination: 'CDG',
            departureDate: params.returnDate || offsetDate(params.departureDate, 5),
          },
        ];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setTravellersOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const updatePassengers = (nextAdults: number, nextChildren: number, nextInfants: number) => {
    const clampedAdults = Math.max(1, Math.min(9, nextAdults));
    const maxChildren = Math.max(0, 9 - clampedAdults);
    const clampedChildren = Math.max(0, Math.min(maxChildren, nextChildren));
    const clampedInfants = Math.max(0, Math.min(clampedAdults, nextInfants));
    onChange({
      ...params,
      adults: clampedAdults,
      children: clampedChildren,
      infants: clampedInfants,
      passengers: clampedAdults + clampedChildren + clampedInfants,
    });
  };

  const handleTripTypeChange = (mode: TripType) => {
    if (mode === 'multi-city') {
      onChange({
        ...params,
        tripType: 'multi-city',
        segments: activeSegments,
      });
      return;
    }
    onChange({
      ...params,
      tripType: mode,
      returnDate:
        mode === 'round-trip'
          ? params.returnDate || offsetDate(params.departureDate, 7)
          : params.returnDate,
    });
  };

  const handleSegmentChange = (idx: number, patch: Partial<FlightSegmentQuery>) => {
    const nextSegments = activeSegments.map((seg, i) =>
      i === idx ? { ...seg, ...patch } : seg
    );
    onChange({
      ...params,
      origin: nextSegments[0]?.origin || params.origin,
      destination: nextSegments[0]?.destination || params.destination,
      departureDate: nextSegments[0]?.departureDate || params.departureDate,
      segments: nextSegments,
    });
  };

  const handleAddSegment = () => {
    if (activeSegments.length >= 4) return;
    const last = activeSegments[activeSegments.length - 1];
    const nextSeg: FlightSegmentQuery = {
      origin: last?.destination || 'CDG',
      destination: 'DXB',
      departureDate: offsetDate(last?.departureDate || params.departureDate, 4),
    };
    onChange({
      ...params,
      segments: [...activeSegments, nextSeg],
    });
  };

  const handleRemoveSegment = (idx: number) => {
    if (activeSegments.length <= 2) return;
    const nextSegments = activeSegments.filter((_, i) => i !== idx);
    onChange({
      ...params,
      origin: nextSegments[0]?.origin || params.origin,
      destination: nextSegments[0]?.destination || params.destination,
      departureDate: nextSegments[0]?.departureDate || params.departureDate,
      segments: nextSegments,
    });
  };

  const containerClasses = isGlass
    ? 'rounded-2xl backdrop-blur-md bg-white/15 border border-white/25 p-5 sm:p-6 shadow-2xl text-white'
    : 'rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 text-slate-900 dark:text-slate-100';

  const selectClasses = isGlass
    ? 'w-full px-3 py-2.5 rounded-lg bg-white/15 border border-white/25 text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-400 [&_option]:text-slate-900 [&_option]:bg-white'
    : 'w-full px-3 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-600';

  const dateInputClasses = isGlass ? `${selectClasses} [color-scheme:dark]` : selectClasses;

  const labelClasses = isGlass
    ? 'block text-xs font-medium text-white/80 mb-1.5'
    : 'block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5';

  const handleSwap = () => {
    onChange({
      ...params,
      origin: params.destination,
      destination: params.origin,
    });
  };

  const travellerSummary =
    children === 0 && infants === 0
      ? `${adults} ${adults === 1 ? 'Adult' : 'Adults'}`
      : `${totalTravellers} (${adults}A${children > 0 ? `·${children}C` : ''}${infants > 0 ? `·${infants}I` : ''})`;

  const TravellersControl = (
    <div className="relative" ref={popoverRef}>
      <label className={labelClasses}>Travellers</label>
      <button
        type="button"
        onClick={() => setTravellersOpen((prev) => !prev)}
        aria-expanded={travellersOpen}
        aria-label="Select adults, children, and infants"
        className={`${selectClasses} flex items-center justify-between gap-1 text-left`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          <Users
            className={`w-3.5 h-3.5 shrink-0 ${
              isGlass ? 'text-sky-300' : 'text-sky-600 dark:text-sky-400'
            }`}
          />
          <span className="truncate">{travellerSummary}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
      </button>

      {travellersOpen && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-4 z-50 space-y-3 text-slate-900 dark:text-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold">Adults</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Age 12+</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease adults"
                disabled={adults <= 1}
                onClick={() => updatePassengers(adults - 1, children, infants)}
                className="w-7 h-7 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                {adults}
              </span>
              <button
                type="button"
                aria-label="Increase adults"
                disabled={adults + children >= 9}
                onClick={() => updatePassengers(adults + 1, children, infants)}
                className="w-7 h-7 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold">Children</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Age 2–11</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease children"
                disabled={children <= 0}
                onClick={() => updatePassengers(adults, children - 1, infants)}
                className="w-7 h-7 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                {children}
              </span>
              <button
                type="button"
                aria-label="Increase children"
                disabled={adults + children >= 9}
                onClick={() => updatePassengers(adults, children + 1, infants)}
                className="w-7 h-7 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold">Infants</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Under 2 (on lap)</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease infants"
                disabled={infants <= 0}
                onClick={() => updatePassengers(adults, children, infants - 1)}
                className="w-7 h-7 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                {infants}
              </span>
              <button
                type="button"
                aria-label="Increase infants"
                disabled={infants >= adults}
                onClick={() => updatePassengers(adults, children, infants + 1)}
                className="w-7 h-7 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Max 9 seated · 1 infant/adult
            </span>
            <button
              type="button"
              onClick={() => setTravellersOpen(false)}
              className="px-3 py-1 rounded-md bg-[#0B192C] dark:bg-sky-600 text-white text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setTravellersOpen(false);
        onSubmit();
      }}
      className={containerClasses}
    >
      {/* Top row controls: Trip Type (Round-trip / One-way / Multi-city) + Currency */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div
          className={`inline-flex items-center p-1 rounded-lg ${
            isGlass ? 'bg-white/10 border border-white/15' : 'bg-slate-100 dark:bg-slate-800'
          }`}
        >
          {(
            [
              { id: 'round-trip', label: 'Round-trip' },
              { id: 'one-way', label: 'One-way' },
              { id: 'multi-city', label: 'Multi-city' },
            ] as Array<{ id: TripType; label: string }>
          ).map((mode) => {
            const active = params.tripType === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => handleTripTypeChange(mode.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? isGlass
                      ? 'bg-white text-[#0B192C] shadow-sm'
                      : 'bg-white dark:bg-slate-700 text-[#0B192C] dark:text-white shadow-sm'
                    : isGlass
                      ? 'text-white/80 hover:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0B192C] dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor={`currency-${variant}`}
            className={`text-xs font-medium whitespace-nowrap ${
              isGlass ? 'text-white/75' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Currency
          </label>
          <select
            id={`currency-${variant}`}
            value={params.currency}
            onChange={(e) => onChange({ ...params, currency: e.target.value as CurrencyCode })}
            className={
              isGlass
                ? 'px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium bg-white/15 border border-white/25 text-white focus:outline-none focus:ring-2 focus:ring-sky-400 [&_option]:text-slate-900 [&_option]:bg-white'
                : 'px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600'
            }
          >
            {CURRENCY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main search grid: Single/Round-trip OR Multi-city legs */}
      {params.tripType === 'multi-city' ? (
        <div className="space-y-3">
          {activeSegments.map((seg, idx) => (
            <div
              key={idx}
              className={`grid grid-cols-1 md:grid-cols-12 gap-3 items-end p-3 rounded-xl border ${
                isGlass
                  ? 'bg-white/10 border-white/20'
                  : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="md:col-span-4">
                <AirportInput
                  label={`Flight ${idx + 1} · From`}
                  value={seg.origin}
                  onChange={(iata) => handleSegmentChange(idx, { origin: iata })}
                  variant={isGlass ? 'glass' : 'solid'}
                  placeholder="e.g. Lagos or LOS"
                />
              </div>

              <div className="md:col-span-4">
                <AirportInput
                  label="To"
                  value={seg.destination}
                  onChange={(iata) => handleSegmentChange(idx, { destination: iata })}
                  variant={isGlass ? 'glass' : 'solid'}
                  placeholder="e.g. Paris or CDG"
                />
              </div>

              <div className={activeSegments.length > 2 ? 'md:col-span-3' : 'md:col-span-4'}>
                <label className={labelClasses}>Departure Date</label>
                <input
                  type="date"
                  value={seg.departureDate}
                  onChange={(e) => handleSegmentChange(idx, { departureDate: e.target.value })}
                  className={dateInputClasses}
                  required
                />
              </div>

              {activeSegments.length > 2 && (
                <div className="md:col-span-1 flex justify-end pb-1">
                  <button
                    type="button"
                    onClick={() => handleRemoveSegment(idx)}
                    aria-label={`Remove flight ${idx + 1}`}
                    className={`p-2.5 rounded-lg border transition-colors ${
                      isGlass
                        ? 'border-white/25 text-white/75 hover:text-rose-300 hover:border-rose-300/60'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {activeSegments.length < 4 ? (
              <button
                type="button"
                onClick={handleAddSegment}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold hover:underline ${
                  isGlass ? 'text-sky-300' : 'text-sky-700 dark:text-sky-400'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Another Flight (max 4)</span>
              </button>
            ) : (
              <span className={`text-xs ${isGlass ? 'text-white/65' : 'text-slate-500'}`}>
                Maximum 4 multi-city legs reached
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <AirportInput
              label="From"
              value={params.origin}
              onChange={(iata) => onChange({ ...params, origin: iata })}
              variant={isGlass ? 'glass' : 'solid'}
              placeholder="e.g. Lagos or LOS"
            />
          </div>

          <div className="md:col-span-1 flex justify-center pb-1">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap departure and arrival airports"
              className={`p-2.5 rounded-lg border transition-colors ${
                isGlass
                  ? 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-500'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-3">
            <AirportInput
              label="To"
              value={params.destination}
              onChange={(iata) => onChange({ ...params, destination: iata })}
              variant={isGlass ? 'glass' : 'solid'}
              placeholder="e.g. Paris or CDG"
            />
          </div>

          <div className={params.tripType === 'round-trip' ? 'md:col-span-2' : 'md:col-span-3'}>
            <label className={labelClasses}>Departure Date</label>
            <input
              type="date"
              value={params.departureDate}
              onChange={(e) => onChange({ ...params, departureDate: e.target.value })}
              className={dateInputClasses}
              required
            />
          </div>

          {params.tripType === 'round-trip' && (
            <div className="md:col-span-2">
              <label className={labelClasses}>Return Date</label>
              <input
                type="date"
                value={params.returnDate || ''}
                min={params.departureDate}
                onChange={(e) => onChange({ ...params, returnDate: e.target.value })}
                className={dateInputClasses}
              />
            </div>
          )}

          <div className={params.tripType === 'round-trip' ? 'md:col-span-1' : 'md:col-span-2'}>
            {TravellersControl}
          </div>
        </div>
      )}

      {/* Bottom row: Cabin Class + Nonstop Toggle + Primary Search CTA */}
      <div
        className={`mt-4 pt-4 border-t flex flex-col sm:flex-row sm:items-end justify-between gap-3 ${
          isGlass ? 'border-white/15' : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex flex-wrap items-end gap-4">
          {params.tripType === 'multi-city' && <div className="w-44">{TravellersControl}</div>}

          <div className="sm:w-48">
            <label className={labelClasses}>Cabin Class</label>
            <select
              value={params.cabinClass}
              onChange={(e) => onChange({ ...params, cabinClass: e.target.value as CabinClass })}
              className={selectClasses}
            >
              {CABIN_OPTIONS.map((cabin) => (
                <option key={cabin} value={cabin}>
                  {cabin}
                </option>
              ))}
            </select>
          </div>

          <label
            className={`inline-flex items-center gap-2 pb-2.5 text-xs font-medium cursor-pointer select-none ${
              isGlass ? 'text-white/85' : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            <input
              type="checkbox"
              checked={Boolean(params.nonStopOnly)}
              onChange={(e) => onChange({ ...params, nonStopOnly: e.target.checked })}
              className={
                isGlass
                  ? 'rounded border-white/30 bg-white/15 text-sky-400 focus:ring-sky-400'
                  : 'rounded border-slate-300 text-sky-600 focus:ring-sky-500'
              }
            />
            <span>Nonstop flights only</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={loading}
          className={
            isGlass
              ? 'inline-flex items-center justify-center gap-2 px-7 py-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-semibold text-sm transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 shadow-lg shadow-sky-950/30'
              : 'inline-flex items-center justify-center gap-2 px-7 py-3 rounded-lg bg-[#0B192C] hover:bg-[#132948] dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-semibold text-sm transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 shadow-sm'
          }
        >
          <Search className="w-4 h-4" />
          <span>{loading ? 'Searching Fares...' : 'Search Flights'}</span>
        </button>
      </div>
    </form>
  );
}
