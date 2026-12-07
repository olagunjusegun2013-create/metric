import { ExternalLink, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  FlightNotificationRecord,
  PriceAlertRecord,
  SavedFlightRecord,
  SearchHistoryRecord,
  TravellerPreferences,
} from '../hooks/useTravelData';
import { CURRENCY_OPTIONS, formatMoney } from '../lib/currency';
import type { CurrencyCode, FlightSearchParams } from '../types/flight';

interface DashboardPageProps {
  savedFlights: SavedFlightRecord[];
  priceAlerts: PriceAlertRecord[];
  searchHistory: SearchHistoryRecord[];
  notifications: FlightNotificationRecord[];
  preferences: TravellerPreferences;
  onUpdatePreferences: (patch: Partial<TravellerPreferences>) => Promise<void>;
  onRemoveSavedFlight: (id: string) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
  onRunSavedSearch: (params: FlightSearchParams) => void;
  onNavigateAlerts: () => void;
}

type DashTab = 'overview' | 'saved' | 'alerts' | 'history' | 'settings';

export function DashboardPage({
  savedFlights,
  priceAlerts,
  searchHistory,
  notifications,
  preferences,
  onUpdatePreferences,
  onRemoveSavedFlight,
  onDeleteAlert,
  onRunSavedSearch,
  onNavigateAlerts,
}: DashboardPageProps) {
  const [tab, setTab] = useState<DashTab>('overview');
  const [fullName, setFullName] = useState(preferences.fullName);
  const [currency, setCurrency] = useState<CurrencyCode>(preferences.preferredCurrency);
  const [browserNotifs, setBrowserNotifs] = useState(preferences.browserNotifications);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setFullName(preferences.fullName);
    setCurrency(preferences.preferredCurrency);
    setBrowserNotifs(preferences.browserNotifications);
  }, [preferences]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await onUpdatePreferences({
        fullName: fullName.trim() || 'Traveller',
        preferredCurrency: currency,
        browserNotifications: browserNotifs,
      });
      setStatusMsg('Traveller preferences updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save preferences.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            My Trips · {preferences.fullName || 'Traveller'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Saved itineraries, fare alerts, recent searches, and currency preferences stored on this device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'saved', label: 'Saved Flights' },
              { id: 'alerts', label: 'Price Alerts' },
              { id: 'history', label: 'Activity' },
              { id: 'settings', label: 'Settings' },
            ] as Array<{ id: DashTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Solid Cards & Data Views */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Saved Flights</p>
              <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {savedFlights.length}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Active Price Alerts</p>
              <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {priceAlerts.filter((a) => a.active).length}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Recent Searches</p>
              <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {searchHistory.length}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Unread Alerts</p>
              <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {notifications.filter((n) => !n.read).length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Recent Saved Flights
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('saved')}
                  className="text-xs text-sky-700 dark:text-sky-400 hover:underline"
                >
                  View all
                </button>
              </div>
              {savedFlights.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No flights saved yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {savedFlights.slice(0, 4).map((f) => (
                    <div key={f.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {f.origin} → {f.destination} · {f.airline}
                        </p>
                        <p className="text-xs text-slate-500">
                          {f.departureDate} · {f.departureTime}
                        </p>
                      </div>
                      <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(f.fareAmount, f.currency)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Recent Notifications
                </h2>
                <button
                  type="button"
                  onClick={onNavigateAlerts}
                  className="text-xs text-sky-700 dark:text-sky-400 hover:underline"
                >
                  Manage alerts
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No notifications received yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.slice(0, 4).map((n) => (
                    <div key={n.id} className="py-3">
                      <p className="text-xs font-mono text-sky-700 dark:text-sky-400">
                        {n.route || n.flightIdentifier}
                      </p>
                      <p className="text-sm text-slate-800 dark:text-slate-200 mt-0.5">
                        {n.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'saved' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {savedFlights.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No saved flights yet. Save any itinerary from Search Flights to compare later.
            </div>
          ) : (
            savedFlights.map((flight) => (
              <div
                key={flight.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    {flight.airline} · <span className="font-mono">{flight.flightNumber}</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    <span className="font-mono">{flight.origin} → {flight.destination}</span> ·{' '}
                    {flight.departureDate} · {flight.departureTime}–{flight.arrivalTime} ·{' '}
                    {flight.duration}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <p className="text-base font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(flight.fareAmount, flight.currency)}
                  </p>
                  {flight.bookingUrl && (
                    <a
                      href={flight.bookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span>Provider</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveSavedFlight(flight.id)}
                    aria-label="Remove saved flight"
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'alerts' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {priceAlerts.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-500">No price alerts configured.</p>
              <button
                type="button"
                onClick={onNavigateAlerts}
                className="px-4 py-2 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-xs font-semibold"
              >
                Create Price Alert
              </button>
            </div>
          ) : (
            priceAlerts.map((alert) => (
              <div
                key={alert.id}
                className="p-5 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-mono font-bold text-slate-900 dark:text-white">
                    {alert.origin} → {alert.destination}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {alert.travelDate} · {alert.cabinClass} · {alert.active ? 'Active' : 'Paused'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(alert.targetPrice, alert.currency)}
                  </p>
                  <button
                    type="button"
                    onClick={() => onDeleteAlert(alert.id)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    aria-label="Delete alert"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {searchHistory.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Your recent flight searches will appear here.
            </div>
          ) : (
            searchHistory.map((item) => (
              <div
                key={item.id}
                className="p-5 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-mono font-bold text-slate-900 dark:text-white">
                    {item.origin} → {item.destination}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {item.departureDate} · {item.tripType} · {item.passengers} passenger(s) ·{' '}
                    {item.cabinClass}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onRunSavedSearch({
                      origin: item.origin,
                      destination: item.destination,
                      departureDate: item.departureDate,
                      returnDate: item.returnDate,
                      tripType: item.tripType,
                      passengers: item.passengers,
                      cabinClass: item.cabinClass,
                      currency: item.currency,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Search Again</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Traveller &amp; Notification Settings
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Preferred Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={browserNotifs}
              onChange={(e) => setBrowserNotifs(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
            <span>Enable browser push notifications</span>
          </label>

          <div className="pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-sm font-semibold"
            >
              Save Preferences
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
