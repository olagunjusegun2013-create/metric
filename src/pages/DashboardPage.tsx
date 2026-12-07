import { ExternalLink, MailWarning, RefreshCw, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import type {
  FlightNotificationRecord,
  PriceAlertRecord,
  SavedFlightRecord,
  SearchHistoryRecord,
} from '../hooks/useTravelData';
import { CURRENCY_OPTIONS, formatMoney } from '../lib/currency';
import type { CurrencyCode, FlightSearchParams } from '../types/flight';

interface DashboardPageProps {
  savedFlights: SavedFlightRecord[];
  priceAlerts: PriceAlertRecord[];
  searchHistory: SearchHistoryRecord[];
  notifications: FlightNotificationRecord[];
  onRemoveSavedFlight: (id: string) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
  onRunSavedSearch: (params: FlightSearchParams) => void;
  onNavigateAlerts: () => void;
  onOpenAuth?: () => void;
}

type DashTab = 'overview' | 'saved' | 'alerts' | 'history' | 'settings';

export function DashboardPage({
  savedFlights,
  priceAlerts,
  searchHistory,
  notifications,
  onRemoveSavedFlight,
  onDeleteAlert,
  onRunSavedSearch,
  onNavigateAlerts,
  onOpenAuth,
}: DashboardPageProps) {
  const {
    user,
    profile,
    resendVerificationEmail,
    reloadUser,
    updateUserPreferences,
    resetPassword,
  } = useAuth();

  const [tab, setTab] = useState<DashTab>('overview');
  const [fullName, setFullName] = useState(profile?.fullName || user?.displayName || '');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.preferredCurrency || 'NGN');
  const [emailNotifs, setEmailNotifs] = useState(profile?.emailNotifications ?? true);
  const [browserNotifs, setBrowserNotifs] = useState(profile?.browserNotifications ?? false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkingVerification, setCheckingVerification] = useState(false);

  useEffect(() => {
    setFullName(profile?.fullName || user?.displayName || '');
    if (profile?.preferredCurrency) {
      setCurrency(profile.preferredCurrency);
    }
    if (typeof profile?.emailNotifications === 'boolean') {
      setEmailNotifs(profile.emailNotifications);
    }
    if (typeof profile?.browserNotifications === 'boolean') {
      setBrowserNotifs(profile.browserNotifications);
    }
  }, [profile, user?.displayName]);

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-base text-slate-600 dark:text-slate-400">
          Please sign in to access your personal Traveller Dashboard.
        </p>
        {onOpenAuth && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-sm font-semibold hover:opacity-95 transition-opacity"
          >
            Sign In / Create Account
          </button>
        )}
      </div>
    );
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await updateUserPreferences({
        fullName: fullName.trim() || 'Traveller',
        preferredCurrency: currency,
        emailNotifications: emailNotifs,
        browserNotifications: browserNotifs,
      });
      setStatusMsg('Account preferences updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save preferences.');
    }
  };

  const handleCheckVerification = async () => {
    setCheckingVerification(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const verified = await reloadUser();
      if (verified) {
        setStatusMsg('Email verified! Your dashboard and alerts are now synced.');
      } else {
        setErrorMsg('Your email is still unverified. Click the link in your inbox, then check again.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify status right now.');
    } finally {
      setCheckingVerification(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {/* Unverified email notice */}
      {!user.emailVerified && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900 dark:text-amber-200">
            <MailWarning className="w-4 h-4 shrink-0" />
            <span>
              Verify your email address ({user.email}) to sync saved flights and price alerts to
              Firestore.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCheckVerification}
              disabled={checkingVerification}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-700/40 text-amber-900 dark:text-amber-100 text-xs font-semibold hover:bg-amber-100/70 dark:hover:bg-amber-900/40 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingVerification ? 'animate-spin' : ''}`} />
              <span>I&apos;ve Verified</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                setStatusMsg(null);
                setErrorMsg(null);
                try {
                  await resendVerificationEmail();
                  setStatusMsg('Verification email resent.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to resend verification email.');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-600"
            >
              Resend Verification Email
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            Welcome, {profile?.fullName || user.displayName || 'Traveller'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{user.email}</p>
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
            Account &amp; Notification Settings
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Full Name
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
              checked={emailNotifs}
              onChange={(e) => setEmailNotifs(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
            <span>Receive price-drop email alerts</span>
          </label>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={browserNotifs}
              onChange={(e) => setBrowserNotifs(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
            <span>Enable browser push notifications</span>
          </label>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-sm font-semibold"
            >
              Save Preferences
            </button>

            {user.email && (
              <button
                type="button"
                onClick={async () => {
                  setStatusMsg(null);
                  setErrorMsg(null);
                  try {
                    await resetPassword(user.email!);
                    setStatusMsg('Password reset link sent to your email.');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Unable to send password reset email.');
                  }
                }}
                className="text-xs text-slate-600 dark:text-slate-400 underline"
              >
                Send password reset email
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
