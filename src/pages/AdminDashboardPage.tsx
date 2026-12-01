import { collection, getDocs, limit, query } from 'firebase/firestore';
import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth, type UserProfileDoc } from '../context/AuthContext';
import {
  fetchAdminOverview,
  runAdminMonitorSweep,
  updateAdminSettingsApi,
} from '../lib/apiClient';
import { CURRENCY_OPTIONS, formatTimestampShort } from '../lib/currency';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import type {
  ApiLogEntry,
  CurrencyCode,
  PlatformSettingsState,
  ProviderStatus,
} from '../types/flight';

export function AdminDashboardPage() {
  const { isAdmin, getIdToken } = useAuth();
  const [settings, setSettings] = useState<PlatformSettingsState | null>(null);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [totalSearches, setTotalSearches] = useState(0);
  const [monitor, setMonitor] = useState<{
    totalObservations: number;
    totalAlertsTriggered: number;
    lastMonitorRunAt: string | null;
  } | null>(null);
  const [apiLogs, setApiLogs] = useState<ApiLogEntry[]>([]);
  const [usersList, setUsersList] = useState<UserProfileDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Authentication token unavailable');
      const data = await fetchAdminOverview(token);
      setSettings(data.settings);
      setProviders(data.providers);
      setTotalSearches(data.totalSearches);
      setMonitor(data.monitor);
      setApiLogs(data.apiLogs);

      try {
        const usersSnap = await getDocs(query(collection(db, 'users'), limit(50)));
        setUsersList(usersSnap.docs.map((d) => d.data() as UserProfileDoc));
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.LIST, 'users');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadOverview();
    }
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-2">
        <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
          Administrator Access Required
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This area is restricted to verified MyTrip administrators.
        </p>
      </div>
    );
  }

  const handleToggleSetting = async (patch: Partial<PlatformSettingsState>) => {
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await updateAdminSettingsApi(token, patch);
      setSettings(res.settings);
      setActionMessage('Platform settings updated.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings');
    }
  };

  const handleRunSweep = async () => {
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await runAdminMonitorSweep(token);
      setActionMessage(`Observation sweep completed: ${res.recorded} route(s) sampled.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Monitor sweep failed');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            MyTrip Administration Console
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Server-verified platform operations, provider connections, user accounts, and API logs.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRunSweep}
            className="px-3.5 py-2 rounded-lg bg-[#0B192C] dark:bg-sky-600 text-white text-xs font-semibold hover:opacity-95"
          >
            Run Price Observation Sweep
          </button>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {actionMessage && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {actionMessage}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Registered Users</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {usersList.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Flight Searches (Session)</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {totalSearches}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Stored Observations</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {monitor?.totalObservations ?? 0}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Alerts Triggered</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {monitor?.totalAlertsTriggered ?? 0}
          </p>
        </div>
      </div>

      {/* Providers & Platform Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Fare Provider Connections
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Provider</th>
                  <th className="py-2 px-3 font-medium">Credentials</th>
                  <th className="py-2 px-3 font-medium">State</th>
                  <th className="py-2 px-3 font-medium text-right">Requests / Errors</th>
                  <th className="py-2 pl-3 font-medium text-right">Toggle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {providers.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{p.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.role}
                        {p.environment ? ` · ${p.environment.toUpperCase()}` : ''}
                      </p>
                      {p.baseUrl && (
                        <p className="text-[10px] font-mono text-slate-400">{p.baseUrl}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono">
                      {p.configured ? 'Configured' : 'Not set'}
                    </td>
                    <td className="py-3 px-3 font-mono">{p.status}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {p.requestCount} / {p.errorCount}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleSetting(
                            p.id === 'ignav'
                              ? { ignavEnabled: !p.enabled }
                              : { amadeusEnabled: !p.enabled }
                          )
                        }
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {p.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Platform Settings
          </h2>
          {settings && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <label className="text-slate-600 dark:text-slate-300">Default Currency</label>
                <select
                  value={settings.defaultCurrency}
                  onChange={(e) =>
                    handleToggleSetting({ defaultCurrency: e.target.value as CurrencyCode })
                  }
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between">
                <label className="text-slate-600 dark:text-slate-300">
                  Sample Discovery Fallback
                </label>
                <button
                  type="button"
                  onClick={() =>
                    handleToggleSetting({ demoFallbackEnabled: !settings.demoFallbackEnabled })
                  }
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium"
                >
                  {settings.demoFallbackEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">Cache TTL</span>
                <span className="font-mono tabular-nums">{settings.cacheTtlSeconds}s</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Registered Users Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Registered Travellers ({usersList.length})
          </h2>
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2.5 px-4 font-medium">Name</th>
              <th className="py-2.5 px-4 font-medium">Email</th>
              <th className="py-2.5 px-4 font-medium">Currency</th>
              <th className="py-2.5 px-4 font-medium">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {usersList.map((u) => (
              <tr key={u.uid}>
                <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                  {u.fullName}
                </td>
                <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{u.email}</td>
                <td className="py-2.5 px-4 font-mono">{u.preferredCurrency}</td>
                <td className="py-2.5 px-4 font-mono">{u.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* API Logs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Upstream API Activity Log
          </h2>
        </div>
        {apiLogs.length === 0 ? (
          <p className="p-5 text-xs text-slate-500">
            No live upstream API requests recorded in this server session yet.
          </p>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 px-4 font-medium">Time</th>
                <th className="py-2.5 px-4 font-medium">Provider</th>
                <th className="py-2.5 px-4 font-medium">Endpoint</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Latency</th>
                <th className="py-2.5 px-4 font-medium">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {apiLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 font-mono text-slate-500">
                    {formatTimestampShort(log.timestamp)}
                  </td>
                  <td className="py-2.5 px-4 font-mono">{log.provider}</td>
                  <td className="py-2.5 px-4 font-mono">{log.endpoint}</td>
                  <td className="py-2.5 px-4 font-mono">{log.statusCode}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right">
                    {log.latencyMs}ms
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                    {log.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
