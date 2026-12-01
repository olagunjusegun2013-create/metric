export type CurrencyCode = 'NGN' | 'USD' | 'GBP' | 'EUR' | 'KES' | 'ZAR' | 'GHS';

export type CabinClass = 'Economy' | 'Premium Economy' | 'Business' | 'First';

export type TripType = 'one-way' | 'round-trip' | 'multi-city';

export interface FlightSegmentQuery {
  origin: string;
  destination: string;
  departureDate: string;
}

export interface AirportOption {
  iata: string;
  name: string;
  city: string;
  country: string;
  region:
    | 'West Africa'
    | 'East Africa'
    | 'Southern Africa'
    | 'North Africa'
    | 'Europe'
    | 'Middle East'
    | 'North America'
    | 'Asia';
  timezone: string;
}

export interface FlightSearchParams {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  tripType: TripType;
  segments?: FlightSegmentQuery[];
  passengers: number;
  adults?: number;
  children?: number;
  infants?: number;
  nonStopOnly?: boolean;
  cabinClass: CabinClass;
  currency: CurrencyCode;
}

export interface BookingLinkOption {
  providerName: string;
  providerType?: 'airline' | 'third_party' | null;
  specificity?: 'exact_flight' | 'search_results' | null;
  fareName?: string | null;
  priceAmount?: number;
  priceCurrency?: string;
  priceStatus?: 'verified' | 'unverified';
  url: string;
}

export interface FlightLegSummary {
  airline: string;
  airlineCode: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureDate?: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  durationMinutes: number;
  stops: number;
  stopAirports: string[];
}

export interface FlightOffer {
  id: string;
  ignavId?: string;
  amadeusOfferKey?: string;
  airline: string;
  airlineCode: string;
  flightNumber: string;
  origin: string;
  originCity: string;
  destination: string;
  destinationCity: string;
  departureDate: string;
  returnDate?: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  durationMinutes: number;
  stops: number;
  stopAirports: string[];
  inbound?: FlightLegSummary | null;
  baggageAllowance: string;
  cabinClass: CabinClass;
  fareAmount: number;
  baseFareAmount?: number;
  taxesAndFeesAmount?: number;
  currency: CurrencyCode;
  seatsAvailable?: number;
  lastTicketingDate?: string;
  priceStatus?: 'verified' | 'unverified';
  priceSource: 'live' | 'cached';
  provider: string;
  bookingUrl?: string;
  bookingProviderName: string;
  airlineWebsiteUrl: string;
  isSampleData: boolean;
  isCached?: boolean;
  isStale?: boolean;
  retrievedAt: string;
  observedAt: string;
}

export interface RevalidatedOfferResponse {
  status: 'confirmed' | 'price_changed' | 'expired' | 'unavailable';
  previousFareAmount: number;
  latestFareAmount: number | null;
  baseFareAmount?: number;
  taxesAndFeesAmount?: number;
  seatsAvailable?: number;
  lastTicketingDate?: string;
  currency: CurrencyCode;
  priceDelta: number | null;
  priceStatus?: 'verified' | 'unverified';
  priceSource: 'live' | 'cached';
  provider?: string;
  retrievedAt: string;
  message: string;
  updatedIgnavId?: string;
  links: BookingLinkOption[];
}

export interface FlexibleDateFare {
  date: string;
  fareAmount: number;
  currency: CurrencyCode;
  airline: string;
  stops: number;
  isCheapest: boolean;
  isSampleData: boolean;
  provider: string;
}

export interface PriceObservationPoint {
  id: string;
  route: string;
  origin: string;
  destination: string;
  travelDate: string;
  observedPrice: number;
  currency: CurrencyCode;
  airline: string;
  provider: string;
  isSampleData: boolean;
  observedAt: string;
}

export interface DestinationDeal {
  id: string;
  city: string;
  country: string;
  continent?: string;
  iata: string;
  originIata: string;
  lowestFare: number | null;
  currency: CurrencyCode;
  airline: string;
  duration: string;
  stops: number;
  category: 'Domestic Africa' | 'Regional Africa' | 'International' | 'Cheapest';
  imageUrl?: string;
  tagline: string;
  isSampleData: boolean;
}

export interface MultiCityLegResult {
  legIndex: number;
  origin: string;
  destination: string;
  departureDate: string;
  offers: FlightOffer[];
  priceSource: 'live' | 'cached';
  isCached: boolean;
  retrievedAt: string | null;
  notices: string[];
  error: string | null;
}

export interface ProviderStatus {
  id: 'ignav' | 'amadeus';
  name: string;
  role: 'Primary Discovery' | 'Secondary Adapter';
  configured: boolean;
  enabled: boolean;
  environment?: 'test' | 'production';
  baseUrl?: string;
  status: 'live' | 'sample_mode' | 'disabled' | 'error';
  lastSuccessAt: string | null;
  requestCount: number;
  errorCount: number;
  lastError: string | null;
}

export interface ApiLogEntry {
  id: string;
  timestamp: string;
  provider: string;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  success: boolean;
  message: string;
}

export interface PlatformSettingsState {
  defaultCurrency: CurrencyCode;
  ignavEnabled: boolean;
  amadeusEnabled: boolean;
  demoFallbackEnabled: boolean;
  cacheTtlSeconds: number;
}
