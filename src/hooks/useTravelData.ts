import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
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
  userId: string;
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
  createdAt?: Timestamp | null;
}

export interface PriceAlertRecord {
  id: string;
  userId: string;
  origin: string;
  destination: string;
  travelDate: string;
  returnDate?: string;
  cabinClass: CabinClass;
  targetPrice: number;
  lastObservedPrice?: number;
  currency: CurrencyCode;
  active: boolean;
  lastNotifiedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FlightNotificationRecord {
  id: string;
  userId: string;
  flightIdentifier: string;
  notificationType: 'PRICE_DROP' | 'SAVED_SEARCH_UPDATE' | 'TARGET_REACHED' | 'SYSTEM';
  message: string;
  route?: string;
  read: boolean;
  createdAt?: Timestamp | null;
}

export interface SearchHistoryRecord {
  id: string;
  userId: string;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  tripType: 'one-way' | 'round-trip';
  passengers: number;
  cabinClass: CabinClass;
  lowestObservedFare?: number;
  currency: CurrencyCode;
  createdAt?: Timestamp | null;
}

export function useTravelData() {
  const { user, profile, authReady, getIdToken } = useAuth();
  const [savedFlights, setSavedFlights] = useState<SavedFlightRecord[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertRecord[]>([]);
  const [notifications, setNotifications] = useState<FlightNotificationRecord[]>([]);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryRecord[]>([]);
  const [userObservations, setUserObservations] = useState<PriceObservationPoint[]>([]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setSavedFlights([]);
      setPriceAlerts([]);
      setNotifications([]);
      setSearchHistory([]);
      setUserObservations([]);
      return;
    }

    const qSaved = query(
      collection(db, 'savedFlights'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsubSaved = onSnapshot(
      qSaved,
      (snap) => {
        setSavedFlights(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedFlightRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'savedFlights')
    );

    const qAlerts = query(
      collection(db, 'priceAlerts'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsubAlerts = onSnapshot(
      qAlerts,
      (snap) => {
        setPriceAlerts(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PriceAlertRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'priceAlerts')
    );

    const qNotifs = query(
      collection(db, 'flightNotifications'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsubNotifs = onSnapshot(
      qNotifs,
      (snap) => {
        setNotifications(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FlightNotificationRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'flightNotifications')
    );

    const qHistory = query(
      collection(db, 'searchHistory'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const unsubHistory = onSnapshot(
      qHistory,
      (snap) => {
        setSearchHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SearchHistoryRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'searchHistory')
    );

    const qObs = query(
      collection(db, 'priceObservations'),
      where('userId', '==', user.uid),
      orderBy('observedAt', 'desc'),
      limit(100)
    );
    const unsubObs = onSnapshot(
      qObs,
      (snap) => {
        setUserObservations(
          snap.docs.map((d) => {
            const raw = d.data();
            const ts = raw.observedAt as Timestamp | undefined;
            return {
              id: d.id,
              route: String(raw.route || ''),
              origin: String(raw.origin || ''),
              destination: String(raw.destination || ''),
              travelDate: String(raw.travelDate || ''),
              observedPrice: Number(raw.observedPrice || 0),
              currency: raw.currency as CurrencyCode,
              airline: String(raw.airline || ''),
              provider: String(raw.provider || ''),
              isSampleData: Boolean(raw.isSampleData),
              observedAt: ts && typeof ts.toDate === 'function' ? ts.toDate().toISOString() : new Date().toISOString(),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'priceObservations')
    );

    return () => {
      unsubSaved();
      unsubAlerts();
      unsubNotifs();
      unsubHistory();
      unsubObs();
    };
  }, [authReady, user, user?.emailVerified]);

  const saveFlight = async (offer: FlightOffer) => {
    if (!user || !user.emailVerified) {
      throw new Error('Please sign in with a verified account to save flights.');
    }
    const payload: Record<string, unknown> = {
      userId: user.uid,
      airline: offer.airline.slice(0, 80),
      airlineCode: offer.airlineCode.slice(0, 10),
      flightNumber: offer.flightNumber.slice(0, 20),
      origin: offer.origin.slice(0, 3).toUpperCase(),
      destination: offer.destination.slice(0, 3).toUpperCase(),
      departureDate: offer.departureDate.slice(0, 10),
      departureTime: offer.departureTime.slice(0, 40),
      arrivalTime: offer.arrivalTime.slice(0, 40),
      duration: offer.duration.slice(0, 30),
      stops: Math.max(0, Math.min(5, offer.stops)),
      cabinClass: offer.cabinClass,
      fareAmount: Math.max(1, offer.fareAmount),
      currency: offer.currency,
      provider: offer.provider.slice(0, 50),
      createdAt: serverTimestamp(),
    };
    if (offer.returnDate && /^\d{4}-\d{2}-\d{2}$/.test(offer.returnDate)) {
      payload.returnDate = offer.returnDate;
    }
    const link = offer.bookingUrl || offer.airlineWebsiteUrl;
    if (link && link.length <= 500) {
      payload.bookingUrl = link;
    }

    try {
      await addDoc(collection(db, 'savedFlights'), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'savedFlights');
    }
  };

  const removeSavedFlight = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'savedFlights', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `savedFlights/${id}`);
    }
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
    if (!user || !user.emailVerified) {
      throw new Error('Please sign in with a verified account to create price alerts.');
    }
    const payload: Record<string, unknown> = {
      userId: user.uid,
      origin: input.origin.slice(0, 3).toUpperCase(),
      destination: input.destination.slice(0, 3).toUpperCase(),
      travelDate: input.travelDate.slice(0, 10),
      cabinClass: input.cabinClass,
      targetPrice: Math.max(1, Math.round(input.targetPrice)),
      currency: input.currency,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.returnDate && /^\d{4}-\d{2}-\d{2}$/.test(input.returnDate)) {
      payload.returnDate = input.returnDate;
    }
    if (typeof input.lastObservedPrice === 'number' && input.lastObservedPrice > 0) {
      payload.lastObservedPrice = Math.round(input.lastObservedPrice);
    }

    try {
      await addDoc(collection(db, 'priceAlerts'), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'priceAlerts');
    }
  };

  const updatePriceAlert = async (
    alertId: string,
    patch: Partial<{ targetPrice: number; active: boolean; travelDate: string; cabinClass: CabinClass; currency: CurrencyCode }>
  ) => {
    const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof patch.targetPrice === 'number' && patch.targetPrice > 0) {
      sanitized.targetPrice = Math.round(patch.targetPrice);
    }
    if (typeof patch.active === 'boolean') {
      sanitized.active = patch.active;
    }
    if (patch.travelDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.travelDate)) {
      sanitized.travelDate = patch.travelDate;
    }
    if (patch.cabinClass) {
      sanitized.cabinClass = patch.cabinClass;
    }
    if (patch.currency) {
      sanitized.currency = patch.currency;
    }

    try {
      await updateDoc(doc(db, 'priceAlerts', alertId), sanitized);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `priceAlerts/${alertId}`);
    }
  };

  const deletePriceAlert = async (alertId: string) => {
    try {
      await deleteDoc(doc(db, 'priceAlerts', alertId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `priceAlerts/${alertId}`);
    }
  };

  const recordSearchAndObservation = async (
    params: FlightSearchParams,
    cheapestOffer?: FlightOffer
  ) => {
    if (!user || !user.emailVerified) return;

    const searchPayload: Record<string, unknown> = {
      userId: user.uid,
      origin: params.origin.slice(0, 3).toUpperCase(),
      destination: params.destination.slice(0, 3).toUpperCase(),
      departureDate: params.departureDate.slice(0, 10),
      tripType: params.tripType,
      passengers: Math.max(1, Math.min(9, params.passengers)),
      cabinClass: params.cabinClass,
      currency: params.currency,
      createdAt: serverTimestamp(),
    };
    if (params.returnDate && /^\d{4}-\d{2}-\d{2}$/.test(params.returnDate)) {
      searchPayload.returnDate = params.returnDate;
    }
    if (cheapestOffer) {
      searchPayload.lowestObservedFare = cheapestOffer.fareAmount;
    }

    try {
      await addDoc(collection(db, 'searchHistory'), searchPayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'searchHistory');
    }

    if (cheapestOffer) {
      const obsPayload = {
        userId: user.uid,
        route: `${params.origin}-${params.destination}`,
        origin: params.origin,
        destination: params.destination,
        travelDate: params.departureDate,
        observedPrice: cheapestOffer.fareAmount,
        currency: cheapestOffer.currency,
        airline: cheapestOffer.airline.slice(0, 80),
        provider: cheapestOffer.provider.slice(0, 50),
        isSampleData: cheapestOffer.isSampleData,
        observedAt: serverTimestamp(),
      };
      try {
        await addDoc(collection(db, 'priceObservations'), obsPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'priceObservations');
      }
    }
  };

  const markNotificationRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'flightNotifications', id), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `flightNotifications/${id}`);
    }
  };

  const evaluateAlertsNow = async () => {
    if (!user || !user.emailVerified) return { checked: 0, triggered: 0 };
    const activeAlerts = priceAlerts.filter((a) => a.active);
    if (activeAlerts.length === 0) return { checked: 0, triggered: 0 };

    const token = await getIdToken();
    if (!token) return { checked: 0, triggered: 0 };

    const res = await evaluatePriceAlertsApi(
      token,
      activeAlerts.map((a) => ({
        id: a.id,
        origin: a.origin,
        destination: a.destination,
        travelDate: a.travelDate,
        cabinClass: a.cabinClass,
        targetPrice: a.targetPrice,
        currency: a.currency,
        lastNotifiedAt:
          a.lastNotifiedAt && typeof a.lastNotifiedAt.toDate === 'function'
            ? a.lastNotifiedAt.toDate().toISOString()
            : undefined,
      }))
    );

    let triggeredCount = 0;
    for (const ev of res.evaluations) {
      const alertObj = activeAlerts.find((a) => a.id === ev.alertId);
      if (!alertObj) continue;

      const updatePayload: Record<string, unknown> = {
        lastObservedPrice: ev.observedPrice,
        updatedAt: serverTimestamp(),
      };
      if (ev.triggered) {
        updatePayload.lastNotifiedAt = serverTimestamp();
        triggeredCount += 1;

        const msg = `${alertObj.origin}–${alertObj.destination} (${alertObj.travelDate}) reached ${ev.currency} ${ev.observedPrice.toLocaleString()} on ${ev.airline}.`;
        try {
          await addDoc(collection(db, 'flightNotifications'), {
            userId: user.uid,
            flightIdentifier: `${alertObj.origin}-${alertObj.destination}`,
            notificationType: 'TARGET_REACHED',
            message: msg.slice(0, 400),
            route: `${alertObj.origin}-${alertObj.destination}`,
            read: false,
            createdAt: serverTimestamp(),
          });

          if (profile?.browserNotifications && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('MyTrip Fare Alert', { body: msg });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'flightNotifications');
        }
      }

      try {
        await updateDoc(doc(db, 'priceAlerts', alertObj.id), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `priceAlerts/${alertObj.id}`);
      }
    }

    return { checked: res.evaluations.length, triggered: triggeredCount };
  };

  return {
    savedFlights,
    priceAlerts,
    notifications,
    searchHistory,
    userObservations,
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
