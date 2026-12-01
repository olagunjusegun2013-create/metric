import { Bell, Check, Pause, Play, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AirportInput } from '../components/AirportInput';
import { useAuth } from '../context/AuthContext';
import type { FlightNotificationRecord, PriceAlertRecord } from '../hooks/useTravelData';
import { CURRENCY_OPTIONS, formatMoney } from '../lib/currency';
import type { CabinClass, CurrencyCode } from '../types/flight';

interface PriceAlertsPageProps {
  defaultOrigin?: string;
  defaultDestination?: string;
  defaultTargetPrice?: number;
  currency: CurrencyCode;
  alerts: PriceAlertRecord[];
  notifications: FlightNotificationRecord[];
  onCreateAlert: (input: {
    origin: string;
    destination: string;
    travelDate: string;
    cabinClass: CabinClass;
    targetPrice: number;
    currency: CurrencyCode;
  }) => Promise<void>;
  onUpdateAlert: (
    id: string,
    patch: Partial<{ targetPrice: number; active: boolean }>
  ) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
  onEvaluateNow: () => Promise<{ checked: number; triggered: number }>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onOpenAuth: () => void;
}

export function PriceAlertsPage({
  defaultOrigin = 'LOS',
  defaultDestination = 'LHR',
  defaultTargetPrice,
  currency,
  alerts,
  notifications,
  onCreateAlert,
  onUpdateAlert,
  onDeleteAlert,
  onEvaluateNow,
  onMarkNotificationRead,
  onOpenAuth,
}: PriceAlertsPageProps) {
  const { user, profile, updateUserPreferences } = useAuth();
  const [origin, setOrigin] = useState(defaultOrigin);
  const [destination, setDestination] = useState(defaultDestination);
  const [travelDate, setTravelDate] = useState(
    new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10)
  );
  const [cabinClass, setCabinClass] = useState<CabinClass>('Economy');
  const [alertCurrency, setAlertCurrency] = useState<CurrencyCode>(currency);
  const [targetPrice, setTargetPrice] = useState<string>(
    defaultTargetPrice ? String(defaultTargetPrice) : currency === 'NGN' ? '950000' : '650'
  );
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState<string>('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const priceNum = Number(targetPrice);
    if (!priceNum || priceNum <= 0 || origin === destination) {
      setFeedback('Enter distinct airports and a positive target fare.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onCreateAlert({
        origin,
        destination,
        travelDate,
        cabinClass,
        targetPrice: priceNum,
        currency: alertCurrency,
      });
      setFeedback(`Price alert created for ${origin}–${destination}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to create alert.');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckNow = async () => {
    setChecking(true);
    setFeedback(null);
    try {
      const res = await onEvaluateNow();
      setFeedback(
        `Evaluated ${res.checked} active alert(s). ${res.triggered} new fare-drop notification(s) triggered.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to evaluate alerts.');
    } finally {
      setChecking(false);
    }
  };

  const enableBrowserPush = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      await updateUserPreferences({ browserNotifications: true });
      setFeedback('Browser notifications enabled for price drops.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            Fare Drop Price Alerts
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Set target fares on your preferred routes and receive cooldown-protected notifications
            when prices meet your budget.
          </p>
        </div>

        {user && (
          <div className="flex flex-wrap items-center gap-3">
            {!profile?.browserNotifications && typeof Notification !== 'undefined' && (
              <button
                type="button"
                onClick={enableBrowserPush}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Enable Browser Notifications
              </button>
            )}
            <button
              type="button"
              onClick={handleCheckNow}
              disabled={checking || alerts.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Checking Fares...' : 'Check Active Alerts Now'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Create Alert Form (Translucent Glass Card with Soft Border per Aesthetic Direction) */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl backdrop-blur-md bg-white/80 dark:bg-slate-900/75 border border-slate-200/90 dark:border-slate-700/70 p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Create New Price Alert
          </h2>
          {!user && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="text-xs font-semibold text-sky-700 dark:text-sky-400 underline"
            >
              Sign in required to save alerts
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <AirportInput label="From" value={origin} onChange={setOrigin} />
          </div>
          <div>
            <AirportInput label="To" value={destination} onChange={setDestination} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Travel Date
            </label>
            <input
              type="date"
              value={travelDate}
              onChange={(e) => setTravelDate(e.target.value)}
              required
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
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
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Target Fare ({alertCurrency})
            </label>
            <div className="flex gap-1.5">
              <select
                value={alertCurrency}
                onChange={(e) => setAlertCurrency(e.target.value as CurrencyCode)}
                className="w-20 px-2 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                required
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Create Alert'}
            </button>
          </div>
        </div>

        {feedback && (
          <p className="text-xs font-medium text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 rounded-lg px-3 py-2">
            {feedback}
          </p>
        )}
      </form>

      {/* Active Alerts List + Notifications */}
      {!user ? (
        <div className="p-10 text-center rounded-2xl backdrop-blur-md bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-3">
          <Bell className="w-6 h-6 text-sky-600 mx-auto" />
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Sign in to manage personal fare alerts
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Your saved alerts and fare-drop notifications sync securely to your MyTrip profile.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-sm font-semibold"
          >
            Sign In or Create Account
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Alerts Column */}
          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Your Price Alerts ({alerts.length})
            </h2>

            {alerts.length === 0 ? (
              <div className="p-8 text-center rounded-2xl backdrop-blur-md bg-white/75 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
                No price alerts configured yet. Create your first alert above.
              </div>
            ) : (
              alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-2xl backdrop-blur-md bg-white/80 dark:bg-slate-900/80 border border-slate-200/90 dark:border-slate-700/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-[#0B192C] dark:text-white">
                        {alert.origin} → {alert.destination}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{alert.travelDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>{alert.cabinClass}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          alert.active
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-slate-500'
                        }
                      >
                        {alert.active ? 'Active' : 'Paused'}
                      </span>
                    </div>

                    {editingId === alert.id ? (
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="number"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          className="w-36 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await onUpdateAlert(alert.id, { targetPrice: Number(editPrice) });
                            setEditingId(null);
                          }}
                          className="px-2.5 py-1 rounded bg-sky-600 text-white text-xs font-medium"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-xs text-slate-500"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <p className="text-base font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                        Target: {formatMoney(alert.targetPrice, alert.currency)}
                        {alert.lastObservedPrice ? (
                          <span className="ml-3 text-xs font-normal text-slate-500 dark:text-slate-400">
                            Last checked: {formatMoney(alert.lastObservedPrice, alert.currency)}
                          </span>
                        ) : null}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(alert.id);
                        setEditPrice(String(alert.targetPrice));
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateAlert(alert.id, { active: !alert.active })}
                      aria-label={alert.active ? 'Pause alert' : 'Resume alert'}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {alert.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAlert(alert.id)}
                      aria-label="Delete alert"
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Notifications Column */}
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Alert Notifications ({notifications.length})
            </h2>

            {notifications.length === 0 ? (
              <div className="p-8 text-center rounded-2xl backdrop-blur-md bg-white/75 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
                No triggered notifications yet. When a monitored route hits your target fare, it
                appears here.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-2xl backdrop-blur-md border p-4 flex items-start justify-between gap-3 ${
                    n.read
                      ? 'bg-white/60 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800'
                      : 'bg-sky-50/85 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-xs font-mono font-semibold text-sky-700 dark:text-sky-400">
                      {n.route || n.flightIdentifier} · {n.notificationType}
                    </p>
                    <p className="text-sm text-slate-800 dark:text-slate-200">{n.message}</p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(n.id)}
                      aria-label="Mark notification as read"
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-sky-600 shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
