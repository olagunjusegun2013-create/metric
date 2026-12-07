import { useEffect, useState } from 'react';
import { evaluatePriceAlertsApi } from '../lib/apiClient';
import type {
  CabinClass,
  CurrencyCode,
  FlightOffer,
  FlightSearchParams,
  PriceObservationPoint,
} from '../types/flight';

export interface SavedFlightRecord {
  id: string;
  airline: string;
  airlineCode: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: number;
  cabinClass: CabinClass;
  fareAmount: number;
  currency: CurrencyCode;
  provider: string;
  bookingUrl?: string;
  createdAt: string;
}

export interface PriceAlertRecord {
  id: string;
  origin: string;
  destination: string;
  travelDate: string;
  returnDate?: string;
  cabinClass: CabinClass;
  targetPrice: number;
  lastObservedPrice?: number;
  currency: CurrencyCode;
  active: boolean;
  lastNotifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FlightNotificationRecord {
  id: string;
  flightIdentifier: string;
  notificationType: 'PRICE_DROP' | 'SAVED_SEARCH_UPDATE' | 'TARGET_REACHED' | 'SYSTEM';
  message: string;
  route?: string;
  read: boolean;
  createdAt: string;
}

export interface SearchHistoryRecord {
  id: string;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  tripType: 'one-way' | 'round-trip';
  passengers: number;
  cabinClass: CabinClass;
  lowestObservedFare?: number;
  currency: CurrencyCode;
  createdAt: string;
}

export interface TravellerPreferences {
  fullName: string;
  preferredCurrency: CurrencyCode;
  browserNotifications: boolean;
}

const STORAGE_KEYS = {
  savedFlights: 'mytrip:savedFlights',
  priceAlerts: 'mytrip:priceAlerts',
  notifications: 'mytrip:notifications',
  searchHistory: 'mytrip:searchHistory',
  observations: 'mytrip:priceObservations',
  preferences: 'mytrip:preferences',
} as const;

const DEFAULT_PREFERENCES: TravellerPreferences = {
  fullName: 'Traveller',
  preferredCurrency: 'NGN',
  browserNotifications: false,
};

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useTravelData() {
  const [savedFlights, setSavedFlights] = useState<SavedFlightRecord[]>(() =>
    readStorage<SavedFlightRecord[]>(STORAGE_KEYS.savedFlights, [])
  );
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertRecord[]>(() =>
    readStorage<PriceAlertRecord[]>(STORAGE_KEYS.priceAlerts, [])
  );
  const [notifications, setNotifications] = useState<FlightNotificationRecord[]>(() =>
    readStorage<FlightNotificationRecord[]>(STORAGE_KEYS.notifications, [])
  );
  const [searchHistory, setSearchHistory] = useState<SearchHistoryRecord[]>(() =>
    readStorage<SearchHistoryRecord[]>(STORAGE_KEYS.searchHistory, [])
  );
  const [userObservations, setUserObservations] = useState<PriceObservationPoint[]>(() =>
    readStorage<PriceObservationPoint[]>(STORAGE_KEYS.observations, [])
  );
  const [preferences, setPreferences] = useState<TravellerPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...readStorage<Partial<TravellerPreferences>>(STORAGE_KEYS.preferences, {}),
  }));

  useEffect(() => {
    writeStorage(STORAGE_KEYS.savedFlights, savedFlights);
  }, [savedFlights]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.priceAlerts, priceAlerts);
  }, [priceAlerts]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.notifications, notifications);
  }, [notifications]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.searchHistory, searchHistory);
  }, [searchHistory]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.observations, userObservations);
  }, [userObservations]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.preferences, preferences);
  }, [preferences]);

  const updatePreferences = async (patch: Partial<TravellerPreferences>) => {
    setPreferences((prev) => ({
      fullName:
        typeof patch.fullName === 'string' && patch.fullName.trim()
          ? patch.fullName.trim().slice(0, 120)
          : prev.fullName,
      preferredCurrency: patch.preferredCurrency ?? prev.preferredCurrency,
      browserNotifications:
        typeof patch.browserNotifications === 'boolean'
          ? patch.browserNotifications
          : prev.browserNotifications,
    }));
  };

  const saveFlight = async (offer: FlightOffer) => {
    const link = offer.bookingUrl || offer.airlineWebsiteUrl;
    const record: SavedFlightRecord = {
      id: makeId('flight'),
      airline: offer.airline.slice(0, 80),
      airlineCode: offer.airlineCode.slice(0, 10),
      flightNumber: offer.flightNumber.slice(0, 20),
      origin: offer.origin.slice(0, 3).toUpperCase(),
      destination: offer.destination.slice(0, 3).toUpperCase(),
      departureDate: offer.departureDate.slice(0, 10),
      returnDate:
        offer.returnDate && /^\d{4}-\d{2}-\d{2}$/.test(offer.returnDate)
          ? offer.returnDate
          : undefined,
      departureTime: offer.departureTime.slice(0, 40),
      arrivalTime: offer.arrivalTime.slice(0, 40),
      duration: offer.duration.slice(0, 30),
      stops: Math.max(0, Math.min(5, offer.stops)),
      cabinClass: offer.cabinClass,
      fareAmount: Math.max(1, offer.fareAmount),
      currency: offer.currency,
      provider: offer.provider.slice(0, 50),
      bookingUrl: link && link.length <= 500 ? link : undefined,
      createdAt: new Date().toISOString(),
    };
    setSavedFlights((prev) => [record, ...prev].slice(0, 40));
  };

  const removeSavedFlight = async (id: string) => {
    setSavedFlights((prev) => prev.filter((item) => item.id !== id));
  };

  const createPriceAlert = async (input: {
    origin: string;
    destination: string;
    travelDate: string;
    returnDate?: string;
    cabinClass: CabinClass;
    targetPrice: number;
    currency: CurrencyCode;
    lastObservedPrice?: number;
  }) => {
    const now = new Date().toISOString();
    const record: PriceAlertRecord = {
      id: makeId('alert'),
      origin: input.origin.slice(0, 3).toUpperCase(),
      destination: input.destination.slice(0, 3).toUpperCase(),
      travelDate: input.travelDate.slice(0, 10),
      returnDate:
        input.returnDate && /^\d{4}-\d{2}-\d{2}$/.test(input.returnDate)
          ? input.returnDate
          : undefined,
      cabinClass: input.cabinClass,
      targetPrice: Math.max(1, Math.round(input.targetPrice)),
      lastObservedPrice:
        typeof input.lastObservedPrice === 'number' && input.lastObservedPrice > 0
          ? Math.round(input.lastObservedPrice)
          : undefined,
      currency: input.currency,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    setPriceAlerts((prev) => [record, ...prev].slice(0, 30));
  };

  const updatePriceAlert = async (
    alertId: string,
    patch: Partial<{
      targetPrice: number;
      active: boolean;
      travelDate: string;
      cabinClass: CabinClass;
      currency: CurrencyCode;
    }>
  ) => {
    const now = new Date().toISOString();
    setPriceAlerts((prev) =>
      prev.map((item) => {
        if (item.id !== alertId) return item;
        return {
          ...item,
          ...(typeof patch.targetPrice === 'number' && patch.targetPrice > 0
            ? { targetPrice: Math.round(patch.targetPrice) }
            : {}),
          ...(typeof patch.active === 'boolean' ? { active: patch.active } : {}),
          ...(patch.travelDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.travelDate)
            ? { travelDate: patch.travelDate }
            : {}),
          ...(patch.cabinClass ? { cabinClass: patch.cabinClass } : {}),
          ...(patch.currency ? { currency: patch.currency } : {}),
          updatedAt: now,
        };
      })
    );
  };

  const deletePriceAlert = async (alertId: string) => {
    setPriceAlerts((prev) => prev.filter((item) => item.id !== alertId));
  };

  const recordSearchAndObservation = async (
    params: FlightSearchParams,
    cheapestOffer?: FlightOffer
  ) => {
    const now = new Date().toISOString();
    const historyItem: SearchHistoryRecord = {
      id: makeId('search'),
      origin: params.origin.slice(0, 3).toUpperCase(),
      destination: params.destination.slice(0, 3).toUpperCase(),
      departureDate: params.departureDate.slice(0, 10),
      returnDate:
        params.returnDate && /^\d{4}-\d{2}-\d{2}$/.test(params.returnDate)
          ? params.returnDate
          : undefined,
      tripType: params.tripType === 'round-trip' ? 'round-trip' : 'one-way',
      passengers: Math.max(1, Math.min(9, params.passengers)),
      cabinClass: params.cabinClass,
      lowestObservedFare: cheapestOffer ? cheapestOffer.fareAmount : undefined,
      currency: params.currency,
      createdAt: now,
    };
    setSearchHistory((prev) => [historyItem, ...prev].slice(0, 25));

    if (cheapestOffer) {
      const obs: PriceObservationPoint = {
        id: makeId('obs'),
        route: `${params.origin}-${params.destination}`,
        origin: params.origin,
        destination: params.destination,
        travelDate: params.departureDate,
        observedPrice: cheapestOffer.fareAmount,
        currency: cheapestOffer.currency,
        airline: cheapestOffer.airline.slice(0, 80),
        provider: cheapestOffer.provider.slice(0, 50),
        isSampleData: cheapestOffer.isSampleData,
        observedAt: now,
      };
      setUserObservations((prev) => [obs, ...prev].slice(0, 100));
    }
  };

  const markNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const evaluateAlertsNow = async () => {
    const activeAlerts = priceAlerts.filter((a) => a.active);
    if (activeAlerts.length === 0) return { checked: 0, triggered: 0 };

    const res = await evaluatePriceAlertsApi(
      activeAlerts.map((a) => ({
        id: a.id,
        origin: a.origin,
        destination: a.destination,
        travelDate: a.travelDate,
        cabinClass: a.cabinClass,
        targetPrice: a.targetPrice,
        currency: a.currency,
        lastNotifiedAt: a.lastNotifiedAt,
      }))
    );

    const now = new Date().toISOString();
    let triggeredCount = 0;
    const newNotifications: FlightNotificationRecord[] = [];
    const evalMap = new Map(res.evaluations.map((ev) => [ev.alertId, ev]));

    setPriceAlerts((prev) =>
      prev.map((alertObj) => {
        const ev = evalMap.get(alertObj.id);
        if (!ev) return alertObj;
        if (ev.triggered) {
          triggeredCount += 1;
          const msg = `${alertObj.origin}–${alertObj.destination} (${alertObj.travelDate}) reached ${ev.currency} ${ev.observedPrice.toLocaleString()} on ${ev.airline}.`;
          newNotifications.push({
            id: makeId('notif'),
            flightIdentifier: `${alertObj.origin}-${alertObj.destination}`,
            notificationType: 'TARGET_REACHED',
            message: msg.slice(0, 400),
            route: `${alertObj.origin}-${alertObj.destination}`,
            read: false,
            createdAt: now,
          });
          if (
            preferences.browserNotifications &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            new Notification('MyTrip Fare Alert', { body: msg });
          }
        }
        return {
          ...alertObj,
          lastObservedPrice: ev.observedPrice,
          ...(ev.triggered ? { lastNotifiedAt: now } : {}),
          updatedAt: now,
        };
      })
    );

    if (newNotifications.length > 0) {
      setNotifications((prev) => [...newNotifications, ...prev].slice(0, 40));
    }

    return { checked: res.evaluations.length, triggered: triggeredCount };
  };

  return {
    savedFlights,
    priceAlerts,
    notifications,
    searchHistory,
    userObservations,
    preferences,
    updatePreferences,
    unreadCount: notifications.filter((n) => !n.read).length,
    saveFlight,
    removeSavedFlight,
    createPriceAlert,
    updatePriceAlert,
    deletePriceAlert,
    recordSearchAndObservation,
    markNotificationRead,
    evaluateAlertsNow,
  };
}
