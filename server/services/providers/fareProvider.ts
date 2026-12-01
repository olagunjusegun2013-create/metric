import type {
  AirportOption,
  CabinClass,
  CurrencyCode,
  FlexibleDateFare,
  FlightOffer,
  FlightSearchParams,
} from '../../../src/types/flight.ts';

export interface FareSearchOptions {
  forceRefresh?: boolean;
}

export interface FareSearchResult {
  offers: FlightOffer[];
  provider: string;
  priceSource: 'live' | 'cached';
  isCached: boolean;
  isSampleData: boolean;
  isStale?: boolean;
  retrievedAt: string;
  observedAt: string;
  notice?: string;
}

export interface FareProviderAdapter {
  readonly id: 'ignav' | 'amadeus';
  readonly name: string;
  isConfigured(): boolean;
  searchFlights(params: FlightSearchParams, options?: FareSearchOptions): Promise<FareSearchResult>;
  searchFlexibleDates(
    origin: string,
    destination: string,
    centerDate: string,
    cabinClass: CabinClass,
    currency: CurrencyCode
  ): Promise<{ dates: FlexibleDateFare[]; isSampleData: boolean; provider: string }>;
  lookupAirports?(query: string): Promise<AirportOption[]>;
}
