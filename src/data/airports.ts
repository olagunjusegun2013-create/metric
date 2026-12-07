import type { AirportOption, CurrencyCode } from '../types/flight';

export const AIRPORTS: AirportOption[] = [
  { iata: 'LOS', name: 'Murtala Muhammed International Airport', city: 'Lagos', country: 'Nigeria', region: 'West Africa', timezone: 'Africa/Lagos' },
  { iata: 'ABV', name: 'Nnamdi Azikiwe International Airport', city: 'Abuja', country: 'Nigeria', region: 'West Africa', timezone: 'Africa/Lagos' },
  { iata: 'PHC', name: 'Port Harcourt International Airport', city: 'Port Harcourt', country: 'Nigeria', region: 'West Africa', timezone: 'Africa/Lagos' },
  { iata: 'KAN', name: 'Mallam Aminu Kano International Airport', city: 'Kano', country: 'Nigeria', region: 'West Africa', timezone: 'Africa/Lagos' },
  { iata: 'ACC', name: 'Kotoka International Airport', city: 'Accra', country: 'Ghana', region: 'West Africa', timezone: 'Africa/Accra' },
  { iata: 'DSS', name: 'Blaise Diagne International Airport', city: 'Dakar', country: 'Senegal', region: 'West Africa', timezone: 'Africa/Dakar' },
  { iata: 'ABJ', name: 'Félix-Houphouët-Boigny International Airport', city: 'Abidjan', country: 'Côte d’Ivoire', region: 'West Africa', timezone: 'Africa/Abidjan' },
  { iata: 'NBO', name: 'Jomo Kenyatta International Airport', city: 'Nairobi', country: 'Kenya', region: 'East Africa', timezone: 'Africa/Nairobi' },
  { iata: 'ADD', name: 'Bole International Airport', city: 'Addis Ababa', country: 'Ethiopia', region: 'East Africa', timezone: 'Africa/Addis_Ababa' },
  { iata: 'KGL', name: 'Kigali International Airport', city: 'Kigali', country: 'Rwanda', region: 'East Africa', timezone: 'Africa/Kigali' },
  { iata: 'EBB', name: 'Entebbe International Airport', city: 'Entebbe', country: 'Uganda', region: 'East Africa', timezone: 'Africa/Kampala' },
  { iata: 'DAR', name: 'Julius Nyerere International Airport', city: 'Dar es Salaam', country: 'Tanzania', region: 'East Africa', timezone: 'Africa/Dar_es_Salaam' },
  { iata: 'JNB', name: 'O. R. Tambo International Airport', city: 'Johannesburg', country: 'South Africa', region: 'Southern Africa', timezone: 'Africa/Johannesburg' },
  { iata: 'CPT', name: 'Cape Town International Airport', city: 'Cape Town', country: 'South Africa', region: 'Southern Africa', timezone: 'Africa/Johannesburg' },
  { iata: 'CAI', name: 'Cairo International Airport', city: 'Cairo', country: 'Egypt', region: 'North Africa', timezone: 'Africa/Cairo' },
  { iata: 'CMN', name: 'Mohammed V International Airport', city: 'Casablanca', country: 'Morocco', region: 'North Africa', timezone: 'Africa/Casablanca' },
  { iata: 'LHR', name: 'London Heathrow Airport', city: 'London', country: 'United Kingdom', region: 'Europe', timezone: 'Europe/London' },
  { iata: 'LGW', name: 'London Gatwick Airport', city: 'London', country: 'United Kingdom', region: 'Europe', timezone: 'Europe/London' },
  { iata: 'MAN', name: 'Manchester Airport', city: 'Manchester', country: 'United Kingdom', region: 'Europe', timezone: 'Europe/London' },
  { iata: 'CDG', name: 'Paris Charles de Gaulle Airport', city: 'Paris', country: 'France', region: 'Europe', timezone: 'Europe/Paris' },
  { iata: 'JTR', name: 'Santorini (Thira) International Airport', city: 'Santorini', country: 'Greece', region: 'Europe', timezone: 'Europe/Athens' },
  { iata: 'AMS', name: 'Amsterdam Airport Schiphol', city: 'Amsterdam', country: 'Netherlands', region: 'Europe', timezone: 'Europe/Amsterdam' },
  { iata: 'FRA', name: 'Frankfurt Airport', city: 'Frankfurt', country: 'Germany', region: 'Europe', timezone: 'Europe/Berlin' },
  { iata: 'IST', name: 'Istanbul Airport', city: 'Istanbul', country: 'Turkey', region: 'Europe', timezone: 'Europe/Istanbul' },
  { iata: 'DXB', name: 'Dubai International Airport', city: 'Dubai', country: 'United Arab Emirates', region: 'Middle East', timezone: 'Asia/Dubai' },
  { iata: 'DOH', name: 'Hamad International Airport', city: 'Doha', country: 'Qatar', region: 'Middle East', timezone: 'Asia/Qatar' },
  { iata: 'AUH', name: 'Zayed International Airport', city: 'Abu Dhabi', country: 'United Arab Emirates', region: 'Middle East', timezone: 'Asia/Dubai' },
  { iata: 'JFK', name: 'John F. Kennedy International Airport', city: 'New York', country: 'United States', region: 'North America', timezone: 'America/New_York' },
  { iata: 'IAD', name: 'Washington Dulles International Airport', city: 'Washington, D.C.', country: 'United States', region: 'North America', timezone: 'America/New_York' },
  { iata: 'ATL', name: 'Hartsfield-Jackson Atlanta International Airport', city: 'Atlanta', country: 'United States', region: 'North America', timezone: 'America/New_York' },
  { iata: 'YYZ', name: 'Toronto Pearson International Airport', city: 'Toronto', country: 'Canada', region: 'North America', timezone: 'America/Toronto' },
  { iata: 'HND', name: 'Tokyo Haneda Airport', city: 'Tokyo', country: 'Japan', region: 'Asia', timezone: 'Asia/Tokyo' },
  { iata: 'NRT', name: 'Narita International Airport', city: 'Tokyo', country: 'Japan', region: 'Asia', timezone: 'Asia/Tokyo' },
  { iata: 'MLE', name: 'Velana International Airport', city: 'Malé (Maldives)', country: 'Maldives', region: 'Asia', timezone: 'Indian/Maldives' },
  { iata: 'SIN', name: 'Singapore Changi Airport', city: 'Singapore', country: 'Singapore', region: 'Asia', timezone: 'Asia/Singapore' },
];

export const AIRPORT_MAP = new Map<string, AirportOption>(
  AIRPORTS.map((airport) => [airport.iata, airport])
);

export const AIRLINE_WEBSITES: Record<string, { name: string; url: string }> = {
  BA: { name: 'British Airways', url: 'https://www.britishairways.com' },
  VS: { name: 'Virgin Atlantic', url: 'https://www.virginatlantic.com' },
  P4: { name: 'Air Peace', url: 'https://www.flyairpeace.com' },
  ET: { name: 'Ethiopian Airlines', url: 'https://www.ethiopianairlines.com' },
  KQ: { name: 'Kenya Airways', url: 'https://www.kenya-airways.com' },
  EK: { name: 'Emirates', url: 'https://www.emirates.com' },
  QR: { name: 'Qatar Airways', url: 'https://www.qatarairways.com' },
  TK: { name: 'Turkish Airlines', url: 'https://www.turkishairlines.com' },
  AF: { name: 'Air France', url: 'https://www.airfrance.com' },
  KL: { name: 'KLM Royal Dutch Airlines', url: 'https://www.klm.com' },
  LH: { name: 'Lufthansa', url: 'https://www.lufthansa.com' },
  AT: { name: 'Royal Air Maroc', url: 'https://www.royalairmaroc.com' },
  WB: { name: 'RwandAir', url: 'https://www.rwandair.com' },
  SA: { name: 'South African Airways', url: 'https://www.flysaa.com' },
  MS: { name: 'EgyptAir', url: 'https://www.egyptair.com' },
  DL: { name: 'Delta Air Lines', url: 'https://www.delta.com' },
  UA: { name: 'United Airlines', url: 'https://www.united.com' },
  IK: { name: 'Ibom Air', url: 'https://www.ibomair.com' },
  Q9: { name: 'Green Africa', url: 'https://www.greenafrica.com' },
  AW: { name: 'Africa World Airlines', url: 'https://www.flyafricaworld.com' },
};

export const CURRENCY_RATES_FROM_USD: Record<CurrencyCode, number> = {
  USD: 1,
  NGN: 1580,
  GBP: 0.79,
  EUR: 0.92,
  KES: 129,
  ZAR: 18.1,
  GHS: 15.6,
};

export function convertFromUsd(usdAmount: number, currency: CurrencyCode): number {
  const rate = CURRENCY_RATES_FROM_USD[currency] ?? 1;
  const converted = usdAmount * rate;
  if (currency === 'NGN' || currency === 'KES') {
    return Math.round(converted / 100) * 100;
  }
  return Math.round(converted);
}

export function searchAirportsLocal(query: string, limit = 12): AirportOption[] {
  const raw = query.trim();
  if (!raw) {
    return AIRPORTS.slice(0, limit);
  }

  // Handle formatted selections like "Lagos (LOS)" by matching either the IATA code or city
  const parenCodeMatch = raw.match(/\(([A-Za-z]{3})\)\s*$/);
  const q = (parenCodeMatch ? parenCodeMatch[1] : raw).toLowerCase();

  const scored = AIRPORTS.map((airport) => {
    const iataLower = airport.iata.toLowerCase();
    const cityLower = airport.city.toLowerCase();
    const nameLower = airport.name.toLowerCase();
    const countryLower = airport.country.toLowerCase();

    const iataMatch = iataLower === q ? 100 : iataLower.startsWith(q) ? 80 : 0;
    const cityMatch = cityLower.startsWith(q) ? 60 : cityLower.includes(q) ? 40 : 0;
    const nameMatch = nameLower.includes(q) ? 25 : 0;
    const countryMatch = countryLower.includes(q) ? 20 : 0;
    return { airport, score: Math.max(iataMatch, cityMatch, nameMatch, countryMatch) };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((item) => item.airport);
}
