export type DestinationContinent =
  | 'Europe'
  | 'Middle East'
  | 'Asia'
  | 'Africa'
  | 'North America';

export interface CuratedDestination {
  id: string;
  city: string;
  country: string;
  continent: DestinationContinent;
  iata: string;
  airportName: string;
  defaultOriginIata: string;
  headline: string;
  tagline: string;
  editorialOverview: string;
  bestSeason: string;
  typicalFlightTime: string;
  imageUrl: string;
  isHeroFeatured: boolean;
  isPopular: boolean;
  isTrending: boolean;
  highlights: string[];
}

export const CONTINENTS: Array<'All' | DestinationContinent> = [
  'All',
  'Europe',
  'Africa',
  'Middle East',
  'Asia',
  'North America',
];

export const CURATED_DESTINATIONS: CuratedDestination[] = [
  {
    id: 'paris',
    city: 'Paris',
    country: 'France',
    continent: 'Europe',
    iata: 'CDG',
    airportName: 'Paris Charles de Gaulle Airport',
    defaultOriginIata: 'LOS',
    headline: 'Golden Light Along the Seine.',
    tagline: 'Haussmann avenues, grand museums, and twilight riverfront dining.',
    editorialOverview:
      'Paris pairs classical architectural grandeur with quiet neighbourhood patisseries, galleries across the Left and Right Banks, and seamless nonstop European connections through Charles de Gaulle.',
    bestSeason: 'April – June & September – October',
    typicalFlightTime: '6h 40m direct from Lagos',
    imageUrl: '/src/assets/images/hero_paris_editorial_1796040099913.jpg',
    isHeroFeatured: true,
    isPopular: true,
    isTrending: true,
    highlights: [
      'Direct overnight widebody departures from West Africa to Terminal 2E',
      'High-speed rail onward links to Lyon, Nice, Geneva, and Brussels',
      'Shoulder-season spring and autumn windows often offer lower Business fares',
    ],
  },
  {
    id: 'dubai',
    city: 'Dubai',
    country: 'United Arab Emirates',
    continent: 'Middle East',
    iata: 'DXB',
    airportName: 'Dubai International Airport',
    defaultOriginIata: 'LOS',
    headline: 'Desert Horizons & Gulf Architecture.',
    tagline: 'Coastal promenades, contemporary skyline, and global transit reach.',
    editorialOverview:
      'Anchored at the crossroads of Africa, Europe, and Asia, Dubai blends architectural ambition with Arabian Gulf beaches, desert sanctuaries, and frequent daily widebody departures.',
    bestSeason: 'November – March',
    typicalFlightTime: '7h 45m from Lagos',
    imageUrl: '/src/assets/images/dest_dubai_dusk_1796035502637.jpg',
    isHeroFeatured: true,
    isPopular: true,
    isTrending: true,
    highlights: [
      'Major global hub connecting West & East Africa to Asia and Australasia',
      'Winter months deliver crisp 24°C–28°C evenings across Jumeirah and Downtown',
      'Multi-carrier competition creates regular fare windows across Economy and Business',
    ],
  },
  {
    id: 'santorini',
    city: 'Santorini',
    country: 'Greece',
    continent: 'Europe',
    iata: 'JTR',
    airportName: 'Santorini (Thira) International Airport',
    defaultOriginIata: 'LHR',
    headline: 'Suspended Above the Aegean Caldera.',
    tagline: 'Whitewashed cliffside terraces, volcanic coves, and Cycladic dusk.',
    editorialOverview:
      'Perched high above the deep-blue Aegean basin, Santorini rewards unhurried mornings in Oia and Imerovigli, cliffside dining, and swift seasonal hops from London, Athens, and central European hubs.',
    bestSeason: 'May – June & September – October',
    typicalFlightTime: '3h 55m from London · 1-stop from Lagos',
    imageUrl: '/src/assets/images/hero_santorini_caldera_1796040100818.jpg',
    isHeroFeatured: true,
    isPopular: true,
    isTrending: true,
    highlights: [
      'Ideal European summer or shoulder-season pairing via Athens, Rome, or Frankfurt',
      'Compact island footprint—Oia, Fira, and Akrotiri lie within 25 minutes of JTR',
      'Early-week departures typically avoid peak weekend island surcharge peaks',
    ],
  },
  {
    id: 'tokyo',
    city: 'Tokyo',
    country: 'Japan',
    continent: 'Asia',
    iata: 'HND',
    airportName: 'Tokyo Haneda Airport',
    defaultOriginIata: 'LHR',
    headline: 'Where Midnight Skylines Meet Quiet Sanctuaries.',
    tagline: 'Lantern-lit alleys, precision craftsmanship, and Mount Fuji vistas.',
    editorialOverview:
      'From tranquil cedar shrines in Meiji Jingu to crisp architectural horizons overlooking Tokyo Bay and Mount Fuji, Tokyo offers an unmatched rhythm of serenity and modern velocity.',
    bestSeason: 'March – April & October – November',
    typicalFlightTime: '13h 45m from London · 1-stop from Lagos via Doha/Dubai',
    imageUrl: '/src/assets/images/hero_tokyo_twilight_1796040102503.jpg',
    isHeroFeatured: true,
    isPopular: true,
    isTrending: true,
    highlights: [
      'Haneda (HND) sits just 20 minutes by monorail from central Tokyo neighbourhoods',
      'Autumn foliage (November) rivals cherry blossom season with clearer Fuji views',
      'Multi-city itineraries often pair Tokyo arrival (HND) with Kyoto/Osaka return',
    ],
  },
  {
    id: 'maldives',
    city: 'Maldives',
    country: 'Maldives',
    continent: 'Asia',
    iata: 'MLE',
    airportName: 'Velana International Airport',
    defaultOriginIata: 'DXB',
    headline: 'Turquoise Atolls Beyond the Horizon.',
    tagline: 'Coral-ringed lagoons, seaplane arrivals, and Indian Ocean stillness.',
    editorialOverview:
      'Scattered across 26 natural coral atolls in the Indian Ocean, the Maldives centres on barefoot sanctuary, thriving house reefs, and effortless onward transfers from Malé by speedboat or seaplane.',
    bestSeason: 'December – April',
    typicalFlightTime: '4h 15m from Dubai · 1-stop from Africa & Europe',
    imageUrl: '/src/assets/images/hero_maldives_atoll_1796040100724.jpg',
    isHeroFeatured: true,
    isPopular: true,
    isTrending: false,
    highlights: [
      'Seamless 1-stop itineraries via Dubai (DXB) or Doha (DOH) into Velana (MLE)',
      'Daytime arrival flights allow immediate same-day seaplane resort connections',
      'Dry northeast monsoon season brings calm turquoise visibility through April',
    ],
  },
  {
    id: 'cape-town',
    city: 'Cape Town',
    country: 'South Africa',
    continent: 'Africa',
    iata: 'CPT',
    airportName: 'Cape Town International Airport',
    defaultOriginIata: 'LOS',
    headline: 'Atlantic Cliffs & Table Mountain Light.',
    tagline: 'Coastal drives, Constantia vineyards, and dramatic peninsula peaks.',
    editorialOverview:
      'Framed between Table Mountain and two converging oceans, Cape Town blends design-forward coastal neighbourhoods, Cape Winelands estates, and vibrant culinary heritage.',
    bestSeason: 'November – March',
    typicalFlightTime: '6h 15m from Lagos · 2h 10m from Johannesburg',
    imageUrl: '/src/assets/images/dest_cape_town_coast_1796035502802.jpg',
    isHeroFeatured: true,
    isPopular: true,
    isTrending: true,
    highlights: [
      'High-frequency domestic shuttles from Johannesburg (JNB) and direct regional routes',
      'Southern hemisphere summer brings golden sunsets past 19:45 along Clifton & Camps Bay',
      'Booking 3–5 weeks ahead unlocks consistent savings across regional African carriers',
    ],
  },
  {
    id: 'london',
    city: 'London',
    country: 'United Kingdom',
    continent: 'Europe',
    iata: 'LHR',
    airportName: 'London Heathrow Airport',
    defaultOriginIata: 'LOS',
    headline: 'Timeless Bridges & Global Connectivity.',
    tagline: 'Historic squares, West End theatre, and direct African corridors.',
    editorialOverview:
      'One of the world’s premier aviation crossroads, London connects Lagos, Abuja, Accra, and Nairobi directly to Heathrow and Gatwick with overnight schedules tailored for business and leisure.',
    bestSeason: 'May – September',
    typicalFlightTime: '6h 35m direct from Lagos',
    imageUrl: '/src/assets/images/dest_london_morning_1796035501630.jpg',
    isHeroFeatured: false,
    isPopular: true,
    isTrending: true,
    highlights: [
      'Multiple overnight non-stop flights daily between West Africa and Heathrow/Gatwick',
      'Elizabeth Line delivers 30-minute express access straight into central London',
      'Mid-week Tuesday and Wednesday departures frequently track below weekend peaks',
    ],
  },
  {
    id: 'nairobi',
    city: 'Nairobi',
    country: 'Kenya',
    continent: 'Africa',
    iata: 'NBO',
    airportName: 'Jomo Kenyatta International Airport',
    defaultOriginIata: 'LOS',
    headline: 'Highland Skies & East African Horizons.',
    tagline: 'Cool highland mornings, thriving commerce, and safari gateways.',
    editorialOverview:
      'Elevated at 1,795 metres, Nairobi pairs dynamic East African business districts and artisan dining with immediate access to Kenya’s highland parks and coastal Swahili towns.',
    bestSeason: 'June – October & January – February',
    typicalFlightTime: '5h 15m from Lagos',
    imageUrl: '/src/assets/images/dest_nairobi_skyline_1796035501922.jpg',
    isHeroFeatured: false,
    isPopular: true,
    isTrending: false,
    highlights: [
      'Key East African hub offering single-carrier connections across the region',
      'Comfortable year-round highland climate with dry skies from June through October',
      'Fast onward domestic hops to Mombasa, Malindi, and Maasai Mara airstrips',
    ],
  },
  {
    id: 'new-york',
    city: 'New York',
    country: 'United States',
    continent: 'North America',
    iata: 'JFK',
    airportName: 'John F. Kennedy International Airport',
    defaultOriginIata: 'LOS',
    headline: 'Hudson Reflections & Transatlantic Energy.',
    tagline: 'Iconic skylines, world-class galleries, and nonstop coastal flights.',
    editorialOverview:
      'From Manhattan’s architectural avenues to Brooklyn’s waterfront promenades, New York remains a vital transatlantic link with direct overnight flights from West Africa and Europe.',
    bestSeason: 'April – June & September – November',
    typicalFlightTime: '11h 15m from Lagos · 7h 50m from London',
    imageUrl: '/src/assets/images/hero_newyork_editorial_1796040102290.jpg',
    isHeroFeatured: false,
    isPopular: false,
    isTrending: true,
    highlights: [
      'Direct transatlantic widebody options plus competitive European 1-stop routings',
      'Autumn and late spring bring crisp walking weather across Central Park and SoHo',
      'Compare Economy, Premium Economy, and Business cabins live before ticketing',
    ],
  },
  {
    id: 'lagos',
    city: 'Lagos',
    country: 'Nigeria',
    continent: 'Africa',
    iata: 'LOS',
    airportName: 'Murtala Muhammed International Airport',
    defaultOriginIata: 'ABV',
    headline: 'West Africa’s Atlantic Gateway.',
    tagline: 'Coastal lagoons, creative energy, and pan-African air links.',
    editorialOverview:
      'Nigeria’s commercial and cultural capital anchors West African aviation, linking domestic shuttles from Abuja and Port Harcourt to direct international widebody corridors across four continents.',
    bestSeason: 'November – March',
    typicalFlightTime: '1h 15m from Abuja · 1h 05m from Accra',
    imageUrl: '/src/assets/images/hero_lagos_aerial_1796035501745.jpg',
    isHeroFeatured: false,
    isPopular: false,
    isTrending: false,
    highlights: [
      'High-frequency domestic connections from Abuja, Port Harcourt, and Kano',
      'Direct international long-haul routes to London, Paris, Frankfurt, Doha, and New York',
      'Real-time fare monitoring helps travellers lock in peak holiday fares early',
    ],
  },
];
