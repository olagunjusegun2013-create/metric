import { useEffect, useMemo, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { BookingRedirectModal } from './components/BookingRedirectModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar, type PageView } from './components/Navbar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useTravelData } from './hooks/useTravelData';
import { searchFlexibleDatesApi, searchFlightsApi } from './lib/apiClient';
import { CURATED_DESTINATIONS, type CuratedDestination } from './data/destinations';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { DashboardPage } from './pages/DashboardPage';
import { DestinationDetailPage } from './pages/DestinationDetailPage';
import { ExplorePage } from './pages/ExplorePage';
import { HomePage } from './pages/HomePage';
import { PriceAlertsPage } from './pages/PriceAlertsPage';
import { PriceIntelligencePage } from './pages/PriceIntelligencePage';
import { SearchResultsPage } from './pages/SearchResultsPage';
import type {
  FlexibleDateFare,
  FlightOffer,
  FlightSearchParams,
  MultiCityLegResult,
} from './types/flight';

function defaultDateOffset(days: number): string {
  return new Date(Date.now() + days * 86400 * 1000).toISOString().slice(0, 10);
}

function resolvePathRoute(pathname: string): {
  page: PageView;
  authMode: 'signin' | 'register' | null;
} {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (normalized === '/login' || normalized === '/signin') {
    return { page: 'home', authMode: 'signin' };
  }
  if (normalized === '/register' || normalized === '/signup') {
    return { page: 'home', authMode: 'register' };
  }
  if (normalized === '/dashboard') return { page: 'dashboard', authMode: null };
  if (normalized === '/alerts') return { page: 'alerts', authMode: null };
  if (normalized === '/explore') return { page: 'explore', authMode: null };
  if (normalized === '/search') return { page: 'search', authMode: null };
  if (normalized === '/intelligence') return { page: 'intelligence', authMode: null };
  if (normalized === '/admin') return { page: 'admin', authMode: null };
  return { page: 'home', authMode: null };
}

function MyTripShell() {
  const { preferredCurrency } = useAuth();
  const {
    savedFlights,
    priceAlerts,
    notifications,
    searchHistory,
    userObservations,
    unreadCount,
    saveFlight,
    removeSavedFlight,
    createPriceAlert,
    updatePriceAlert,
    deletePriceAlert,
    recordSearchAndObservation,
    markNotificationRead,
    evaluateAlertsNow,
  } = useTravelData();

  const initialRoute =
    typeof window !== 'undefined'
      ? resolvePathRoute(window.location.pathname)
      : { page: 'home' as PageView, authMode: null };

  const [currentPage, setCurrentPage] = useState<PageView>(initialRoute.page);
  const [darkMode, setDarkMode] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(initialRoute.authMode !== null);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'register'>(
    initialRoute.authMode ?? 'signin'
  );
  const [selectedBookingOffer, setSelectedBookingOffer] = useState<FlightOffer | null>(null);
  const [selectedDestination, setSelectedDestination] = useState<CuratedDestination | null>(null);

  const [alertPrefill, setAlertPrefill] = useState<{
    origin: string;
    destination: string;
    targetPrice?: number;
  }>({ origin: 'LOS', destination: 'LHR' });

  const [searchParams, setSearchParams] = useState<FlightSearchParams>({
    origin: 'LOS',
    destination: 'LHR',
    departureDate: defaultDateOffset(21),
    returnDate: defaultDateOffset(28),
    tripType: 'round-trip',
    passengers: 1,
    adults: 1,
    children: 0,
    infants: 0,
    nonStopOnly: false,
    cabinClass: 'Economy',
    currency: preferredCurrency,
  });

  const [offers, setOffers] = useState<FlightOffer[]>([]);
  const [multiCityLegs, setMultiCityLegs] = useState<MultiCityLegResult[]>([]);
  const [activeMultiCityLegIndex, setActiveMultiCityLegIndex] = useState(0);
  const [flexibleDates, setFlexibleDates] = useState<FlexibleDateFare[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [flexLoading, setFlexLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchNotices, setSearchNotices] = useState<string[]>([]);
  const [isSampleData, setIsSampleData] = useState(false);
  const [priceSource, setPriceSource] = useState<'live' | 'cached'>('live');
  const [isCached, setIsCached] = useState(false);
  const [lastRetrievedAt, setLastRetrievedAt] = useState<string | null>(null);

  useEffect(() => {
    setSearchParams((prev) => ({ ...prev, currency: preferredCurrency }));
  }, [preferredCurrency]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    const handlePopState = () => {
      const next = resolvePathRoute(window.location.pathname);
      setCurrentPage(next.page);
      if (next.authMode) {
        setAuthModalMode(next.authMode);
        setAuthModalOpen(true);
      } else {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const savedFlightKeys = useMemo(() => {
    return new Set(
      savedFlights.map((f) => `${f.flightNumber}-${f.departureDate}-${f.fareAmount}`)
    );
  }, [savedFlights]);

  const applyMultiCityLegToView = (leg: MultiCityLegResult, legIdx: number, baseParams: FlightSearchParams) => {
    setActiveMultiCityLegIndex(legIdx);
    setOffers(leg.offers);
    setPriceSource(leg.priceSource);
    setIsCached(leg.isCached);
    setLastRetrievedAt(leg.retrievedAt);
    setSearchNotices(leg.notices);
    setSearchError(leg.error);
    setSearchParams({
      ...baseParams,
      origin: leg.origin,
      destination: leg.destination,
      departureDate: leg.departureDate,
    });
  };

  const executeSearch = async (
    override?: FlightSearchParams,
    options?: { forceRefresh?: boolean }
  ) => {
    const activeParams = override ?? searchParams;
    const isRefresh = Boolean(options?.forceRefresh);
    setSearchParams(activeParams);
    setCurrentPage('search');
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setSearchLoading(true);
      setFlexLoading(activeParams.tripType !== 'multi-city');
      setIsSampleData(false);
      setIsCached(false);
      setPriceSource('live');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setSearchError(null);
    setSearchNotices([]);

    if (
      activeParams.tripType === 'multi-city' &&
      Array.isArray(activeParams.segments) &&
      activeParams.segments.length >= 2
    ) {
      setFlexibleDates([]);
      setFlexLoading(false);

      const legResults: MultiCityLegResult[] = await Promise.all(
        activeParams.segments.map(async (seg, idx) => {
          try {
            const res = await searchFlightsApi(
              {
                ...activeParams,
                origin: seg.origin,
                destination: seg.destination,
                departureDate: seg.departureDate,
                returnDate: undefined,
                tripType: 'one-way',
              },
              { forceRefresh: isRefresh }
            );
            return {
              legIndex: idx,
              origin: seg.origin,
              destination: seg.destination,
              departureDate: seg.departureDate,
              offers: Array.isArray(res.offers) ? res.offers : [],
              priceSource: res.priceSource,
              isCached: res.isCached,
              retrievedAt: res.retrievedAt,
              notices: Array.isArray(res.notices) ? res.notices : [],
              error: null,
            };
          } catch (err) {
            return {
              legIndex: idx,
              origin: seg.origin,
              destination: seg.destination,
              departureDate: seg.departureDate,
              offers: [],
              priceSource: 'live',
              isCached: false,
              retrievedAt: null,
              notices: [],
              error: err instanceof Error ? err.message : 'Unable to fetch leg flights.',
            };
          }
        })
      );

      setMultiCityLegs(legResults);
      const targetIdx = isRefresh ? Math.min(activeMultiCityLegIndex, legResults.length - 1) : 0;
      applyMultiCityLegToView(legResults[targetIdx], targetIdx, activeParams);
      setSearchLoading(false);
      setRefreshing(false);
      return;
    }

    setMultiCityLegs([]);
    setActiveMultiCityLegIndex(0);

    const flightPromise = searchFlightsApi(activeParams, { forceRefresh: isRefresh })
      .then(async (res) => {
        const nextOffers = Array.isArray(res?.offers) ? res.offers : [];
        const nextNotices = Array.isArray(res?.notices) ? res.notices : [];
        setOffers(nextOffers);
        setIsSampleData(Boolean(res?.isSampleData));
        setPriceSource(res?.priceSource === 'cached' ? 'cached' : 'live');
        setIsCached(Boolean(res?.isCached || res?.priceSource === 'cached'));
        setLastRetrievedAt(res?.retrievedAt || new Date().toISOString());
        setSearchNotices(nextNotices);
        if (nextOffers.length > 0) {
          await recordSearchAndObservation(activeParams, nextOffers[0]).catch(() => {
            // ignore if unauthenticated
          });
        }
      })
      .catch((err) => {
        if (!isRefresh) {
          setOffers([]);
          setIsSampleData(false);
          setIsCached(false);
          setLastRetrievedAt(null);
        }
        setSearchNotices([]);
        setSearchError(err instanceof Error ? err.message : 'Unable to fetch flights.');
      })
      .finally(() => {
        setSearchLoading(false);
        setRefreshing(false);
      });

    if (isRefresh) {
      await flightPromise;
      return;
    }

    const flexPromise = searchFlexibleDatesApi({
      origin: activeParams.origin,
      destination: activeParams.destination,
      centerDate: activeParams.departureDate,
      cabinClass: activeParams.cabinClass,
      currency: activeParams.currency,
    })
      .then((res) => {
        setFlexibleDates(Array.isArray(res?.dates) ? res.dates : []);
      })
      .catch(() => {
        setFlexibleDates([]);
      })
      .finally(() => {
        setFlexLoading(false);
      });

    await Promise.allSettled([flightPromise, flexPromise]);
  };

  const handleOfferPriceRevalidated = (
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
  ) => {
    setOffers((prev) =>
      prev.map((item) =>
        item.id === offerId
          ? {
              ...item,
              fareAmount: latestFareAmount,
              retrievedAt,
              priceSource: 'live',
              isCached: false,
              priceStatus: priceStatus ?? item.priceStatus,
              ignavId: updatedIgnavId ?? item.ignavId,
              baseFareAmount: breakdown?.baseFareAmount ?? item.baseFareAmount,
              taxesAndFeesAmount: breakdown?.taxesAndFeesAmount ?? item.taxesAndFeesAmount,
              seatsAvailable: breakdown?.seatsAvailable ?? item.seatsAvailable,
              lastTicketingDate: breakdown?.lastTicketingDate ?? item.lastTicketingDate,
            }
          : item
      )
    );
    setSelectedBookingOffer((prev) =>
      prev && prev.id === offerId
        ? {
            ...prev,
            fareAmount: latestFareAmount,
            retrievedAt,
            priceSource: 'live',
            isCached: false,
            priceStatus: priceStatus ?? prev.priceStatus,
            ignavId: updatedIgnavId ?? prev.ignavId,
            baseFareAmount: breakdown?.baseFareAmount ?? prev.baseFareAmount,
            taxesAndFeesAmount: breakdown?.taxesAndFeesAmount ?? prev.taxesAndFeesAmount,
            seatsAvailable: breakdown?.seatsAvailable ?? prev.seatsAvailable,
            lastTicketingDate: breakdown?.lastTicketingDate ?? prev.lastTicketingDate,
          }
        : prev
    );
  };

  const handleCreateAlertFromOffer = (offer: FlightOffer) => {
    setAlertPrefill({
      origin: offer.origin,
      destination: offer.destination,
      targetPrice: Math.round(offer.fareAmount * 0.9),
    });
    setCurrentPage('alerts');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (page: PageView) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDestinationDetail = (dest: CuratedDestination) => {
    setSelectedDestination(dest);
    setCurrentPage('destination');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#07101E] dark:text-slate-100">
      <Navbar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        onOpenAuth={(mode = 'signin') => {
          setAuthModalMode(mode);
          setAuthModalOpen(true);
        }}
        unreadCount={unreadCount}
      />

      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            searchParams={searchParams}
            onChangeParams={setSearchParams}
            onRunSearch={executeSearch}
            onNavigateExplore={() => handleNavigate('explore')}
            onNavigateIntelligence={() => handleNavigate('intelligence')}
            onOpenDestinationDetail={handleOpenDestinationDetail}
          />
        )}

        {currentPage === 'search' && (
          <SearchResultsPage
            params={searchParams}
            onChangeParams={setSearchParams}
            onSubmitSearch={(override) => executeSearch(override, { forceRefresh: false })}
            onRefreshPrices={() => executeSearch(searchParams, { forceRefresh: true })}
            offers={offers}
            flexibleDates={flexibleDates}
            multiCityLegs={multiCityLegs}
            activeMultiCityLegIndex={activeMultiCityLegIndex}
            onSelectMultiCityLeg={(idx) => {
              const target = multiCityLegs[idx];
              if (target) applyMultiCityLegToView(target, idx, searchParams);
            }}
            loading={searchLoading}
            refreshing={refreshing}
            flexLoading={flexLoading}
            error={searchError}
            notices={searchNotices}
            isSampleData={isSampleData}
            priceSource={priceSource}
            isCached={isCached}
            lastRetrievedAt={lastRetrievedAt}
            onSelectBooking={(offer) => setSelectedBookingOffer(offer)}
            onSaveFlight={saveFlight}
            onCreateAlertForRoute={handleCreateAlertFromOffer}
            savedFlightKeys={savedFlightKeys}
          />
        )}

        {currentPage === 'explore' && (
          <ExplorePage
            currency={searchParams.currency}
            defaultParams={searchParams}
            onLaunchSearch={executeSearch}
            onOpenDestinationDetail={handleOpenDestinationDetail}
          />
        )}

        {currentPage === 'destination' && selectedDestination && (
          <DestinationDetailPage
            destination={selectedDestination}
            originIata={searchParams.origin}
            currency={searchParams.currency}
            defaultParams={searchParams}
            onBack={() => handleNavigate('home')}
            onSearchDestination={(nextParams) => {
              setSearchParams(nextParams);
              executeSearch(nextParams);
            }}
            onSelectOtherDestination={handleOpenDestinationDetail}
            relatedDestinations={CURATED_DESTINATIONS.filter(
              (d) => d.id !== selectedDestination.id
            )
              .sort(
                (a, b) =>
                  Number(b.continent === selectedDestination.continent) -
                  Number(a.continent === selectedDestination.continent)
              )
              .slice(0, 4)}
          />
        )}

        {currentPage === 'intelligence' && (
          <PriceIntelligencePage
            currency={searchParams.currency}
            userObservations={userObservations}
            onRecordUserObservation={recordSearchAndObservation}
            onCreateAlertFromRoute={(origin, destination, suggestedPrice) => {
              setAlertPrefill({ origin, destination, targetPrice: suggestedPrice });
              handleNavigate('alerts');
            }}
          />
        )}

        {currentPage === 'alerts' && (
          <PriceAlertsPage
            defaultOrigin={alertPrefill.origin}
            defaultDestination={alertPrefill.destination}
            defaultTargetPrice={alertPrefill.targetPrice}
            currency={searchParams.currency}
            alerts={priceAlerts}
            notifications={notifications}
            onCreateAlert={createPriceAlert}
            onUpdateAlert={updatePriceAlert}
            onDeleteAlert={deletePriceAlert}
            onEvaluateNow={evaluateAlertsNow}
            onMarkNotificationRead={markNotificationRead}
            onOpenAuth={() => {
              setAuthModalMode('signin');
              setAuthModalOpen(true);
            }}
          />
        )}

        {currentPage === 'dashboard' && (
          <DashboardPage
            savedFlights={savedFlights}
            priceAlerts={priceAlerts}
            searchHistory={searchHistory}
            notifications={notifications}
            onRemoveSavedFlight={removeSavedFlight}
            onDeleteAlert={deletePriceAlert}
            onRunSavedSearch={executeSearch}
            onNavigateAlerts={() => handleNavigate('alerts')}
            onOpenAuth={() => {
              setAuthModalMode('signin');
              setAuthModalOpen(true);
            }}
          />
        )}

        {currentPage === 'admin' && <AdminDashboardPage />}
      </main>

      <Footer
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onNavigate={handleNavigate}
      />

      <BookingRedirectModal
        offer={selectedBookingOffer}
        searchParams={searchParams}
        onPriceUpdated={handleOfferPriceRevalidated}
        onRefreshSearch={() => {
          setSelectedBookingOffer(null);
          executeSearch(searchParams, { forceRefresh: true });
        }}
        onClose={() => setSelectedBookingOffer(null)}
      />

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => {
          setAuthModalOpen(false);
          if (typeof window !== 'undefined') {
            const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
            if (path === '/login' || path === '/signin' || path === '/register' || path === '/signup') {
              window.history.replaceState(null, '', '/');
            }
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <MyTripShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
