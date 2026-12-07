import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { searchAirportsLocal } from '../data/airports';
import { fetchAirports } from '../lib/apiClient';
import type { AirportOption } from '../types/flight';

interface AirportInputProps {
  label: string;
  value: string;
  onChange: (iata: string, airport?: AirportOption) => void;
  variant?: 'glass' | 'solid';
  placeholder?: string;
}

export function AirportInput({
  label,
  value,
  onChange,
  variant = 'solid',
  placeholder = 'City or IATA code',
}: AirportInputProps) {
  const [query, setQuery] = useState(value);
  const [hasTyped, setHasTyped] = useState(false);
  const [options, setOptions] = useState<AirportOption[]>(() => searchAirportsLocal('', 12));
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value);
    setHasTyped(false);
  }, [value]);

  useEffect(() => {
    const handleOutside = (e: Event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const searchTerm = hasTyped ? query : '';
    const immediateLocal = searchAirportsLocal(searchTerm, 12);
    setOptions(immediateLocal);

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const list = await fetchAirports(searchTerm);
        if (active && list.length > 0) {
          setOptions(list);
        }
      } catch {
        // Keep immediate local matches if remote lookup fails
      }
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open, hasTyped]);

  const inputClasses =
    variant === 'glass'
      ? 'w-full pl-9 pr-3 py-2.5 rounded-lg bg-white/15 border border-white/25 text-white placeholder:text-white/60 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-400'
      : 'w-full pl-9 pr-3 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-600';

  const labelClasses =
    variant === 'glass'
      ? 'block text-xs font-medium text-white/80 mb-1.5'
      : 'block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5';

  return (
    <div ref={wrapperRef} className={`relative ${open ? 'z-40' : 'z-10'}`}>
      <label className={labelClasses}>{label}</label>
      <div className="relative">
        <MapPin
          className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
            variant === 'glass' ? 'text-sky-300' : 'text-slate-400'
          }`}
        />
        <input
          type="text"
          value={query}
          autoComplete="off"
          aria-expanded={open}
          aria-autocomplete="list"
          onFocus={() => {
            setHasTyped(false);
            setOptions(searchAirportsLocal('', 12));
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          onChange={(e) => {
            const val = e.target.value;
            setHasTyped(true);
            setQuery(val);
            setOptions(searchAirportsLocal(val, 12));
            setOpen(true);
            if (/^[A-Za-z]{3}$/.test(val.trim())) {
              onChange(val.trim().toUpperCase());
            }
          }}
          placeholder={placeholder}
          aria-label={label}
          className={inputClasses}
        />
      </div>

      {open && options.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 max-h-64 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 divide-y divide-slate-100 dark:divide-slate-800"
        >
          {options.map((airport) => (
            <li key={airport.iata}>
              <button
                type="button"
                onClick={() => {
                  setHasTyped(false);
                  setQuery(`${airport.city} (${airport.iata})`);
                  onChange(airport.iata, airport);
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {airport.city}, {airport.country}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {airport.name}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                  {airport.iata}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
