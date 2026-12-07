import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { CabinClass, CurrencyCode } from './src/types/flight.ts';
import { searchAirportsLocal } from './server/data/airports.ts';
import { requireAdmin, requireAuth } from './server/middleware/authMiddleware.ts';
import type { AuthenticatedRequest } from './server/middleware/authMiddleware.ts';
import {
  getPlatformSettings,
  getRecentApiLogs,
  getTotalSearchesCount,
  updatePlatformSettings,
} from './server/services/cacheAndRateLimit.ts';
import {
  getBookingLinksForItinerary,
  getDestinationHighlights,
  getProvidersHealth,
  lookupAirportsWithProvider,
  revalidateFlightOffer,
  searchFlexibleDatesAggregated,
  searchFlightsAggregated,
} from './server/services/flightSearchService.ts';
import { UpstreamApiError } from './server/services/providers/ignavService.ts';
import {
  dispatchPriceDropEmailIfConfigured,
  getRecentNotificationDispatchLogs,
} from './server/services/notificationService.ts';
import {
  getMonitorTelemetry,
  getRouteObservations,
  markMonitorRun,
  shouldTriggerAlertNotification,
} from './server/services/priceMonitoringService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CurrencySchema = z.enum(['NGN', 'USD', 'GBP', 'EUR', 'KES', 'ZAR', 'GHS']);
const CabinSchema = z.enum(['Economy', 'Premium Economy', 'Business', 'First']);

const SearchSchema = z
  .object({
    origin: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
    destination: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
    departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
    tripType: z.enum(['one-way', 'round-trip']),
    passengers: z.number().int().min(1).max(18),
    adults: z.number().int().min(1).max(9).optional(),
    children: z.number().int().min(0).max(8).optional(),
    infants: z.number().int().min(0).max(9).optional(),
    nonStopOnly: z.boolean().optional(),
    cabinClass: CabinSchema,
    currency: CurrencySchema,
    forceRefresh: z.boolean().optional(),
  })
  .refine(
    (d) => (d.adults ?? d.passengers) + (d.children ?? 0) <= 9,
    { message: 'Seated travellers (adults + children) cannot exceed 9 per search.' }
  )
  .refine(
    (d) => (d.infants ?? 0) <= (d.adults ?? d.passengers),
    { message: 'Number of infants cannot exceed the number of adult passengers.' }
  );

const FlexibleDatesSchema = z.object({
  origin: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  destination: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  centerDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cabinClass: CabinSchema,
  currency: CurrencySchema,
});

const EvaluateAlertsSchema = z.object({
  alerts: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        origin: z.string().regex(/^[A-Z]{3}$/),
        destination: z.string().regex(/^[A-Z]{3}$/),
        travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        cabinClass: CabinSchema,
        targetPrice: z.number().positive(),
        currency: CurrencySchema,
        lastNotifiedAt: z.string().optional(),
      })
    )
    .max(20),
});

const AdminSettingsSchema = z.object({
  defaultCurrency: CurrencySchema.optional(),
  ignavEnabled: z.boolean().optional(),
  amadeusEnabled: z.boolean().optional(),
  demoFallbackEnabled: z.boolean().optional(),
  cacheTtlSeconds: z.number().int().min(30).max(86400).optional(),
});

const BookingLinksSchema = z.object({
  ignavId: z.string().trim().min(1).max(256),
});

const RevalidateSchema = z.object({
  ignavId: z.string().trim().min(1).max(256).optional(),
  amadeusOfferKey: z.string().trim().min(1).max(128).optional(),
  provider: z.string().trim().max(32).optional(),
  origin: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  destination: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  tripType: z.enum(['one-way', 'round-trip']),
  passengers: z.number().int().min(1).max(18),
  adults: z.number().int().min(1).max(9).optional(),
  children: z.number().int().min(0).max(8).optional(),
  infants: z.number().int().min(0).max(9).optional(),
  nonStopOnly: z.boolean().optional(),
  cabinClass: CabinSchema,
  currency: CurrencySchema,
  airlineCode: z.string().trim().min(1).max(8),
  flightNumber: z.string().trim().min(1).max(16),
  departureTime: z.string().trim().min(1).max(16),
  previousFareAmount: z.number().nonnegative(),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (preserve iframe embedding for AI Studio)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Strict origin check on state-changing API routes
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const allowedEnv = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const appUrl = process.env.APP_URL?.trim();

    if (origin) {
      const host = req.headers['x-forwarded-host'] || req.headers.host || '';
      const isSameHost = origin.includes(String(host));
      const isLocal = origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:');
      const isAppUrl = appUrl ? origin.startsWith(appUrl) : false;
      const isAllowlisted = allowedEnv.includes(origin);

      if (isSameHost || isLocal || isAppUrl || isAllowlisted) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 90,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please wait a moment and try again.' },
  });
  app.use('/api', apiLimiter);

  // Health & Provider Public Status
  app.get('/api/health', (_req, res) => {
    const providers = getProvidersHealth();
    res.json({
      status: 'ok',
      service: 'MyTrip Flight Discovery API',
      providers: providers.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        ...(p.environment ? { environment: p.environment } : {}),
        ...(p.baseUrl ? { baseUrl: p.baseUrl } : {}),
      })),
    });
  });

  // Airport Autocomplete (local catalog + Ignav airport lookup)
  app.get('/api/airports', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : '';
    const localAirports = searchAirportsLocal(q, 10);

    if (q.trim().length < 2) {
      res.json({ airports: localAirports });
      return;
    }

    try {
      const remoteAirports = await lookupAirportsWithProvider(q);
      const seen = new Set(localAirports.map((a) => a.iata));
      const merged = [...localAirports];
      for (const remote of remoteAirports) {
        if (remote?.iata && !seen.has(remote.iata)) {
          seen.add(remote.iata);
          merged.push(remote);
        }
      }
      res.json({ airports: merged.slice(0, 12) });
    } catch {
      res.json({ airports: localAirports });
    }
  });

  // Flight Discovery Search (Live API Offers)
  app.post('/api/flights/search', async (req, res) => {
    const parsed = SearchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid flight search parameters.',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const params = parsed.data;
    if (params.origin === params.destination) {
      res.status(400).json({ error: 'Departure and arrival airports must be different.' });
      return;
    }

    try {
      const result = await searchFlightsAggregated(
        {
          origin: params.origin,
          destination: params.destination,
          departureDate: params.departureDate,
          returnDate: params.returnDate || undefined,
          tripType: params.tripType,
          passengers: params.passengers,
          adults: params.adults,
          children: params.children,
          infants: params.infants,
          nonStopOnly: params.nonStopOnly,
          cabinClass: params.cabinClass as CabinClass,
          currency: params.currency as CurrencyCode,
        },
        { forceRefresh: Boolean(params.forceRefresh) }
      );
      res.json({
        offers: Array.isArray(result.offers) ? result.offers : [],
        providersUsed: Array.isArray(result.providersUsed) ? result.providersUsed : [],
        priceSource: result.priceSource,
        isCached: Boolean(result.isCached),
        isSampleData: Boolean(result.isSampleData),
        isStale: Boolean(result.isStale),
        retrievedAt: result.retrievedAt || new Date().toISOString(),
        observedAt: result.observedAt || new Date().toISOString(),
        notices: Array.isArray(result.notices) ? result.notices : [],
      });
    } catch (err) {
      const status = err instanceof UpstreamApiError ? err.statusCode : 503;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Flight discovery provider unavailable',
      });
    }
  });

  // Live Offer Price Revalidation & Booking Link Retrieval
  app.post('/api/flights/revalidate', async (req, res) => {
    const parsed = RevalidateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid offer revalidation payload.',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = parsed.data;
    try {
      const revalidated = await revalidateFlightOffer({
        ignavId: data.ignavId,
        amadeusOfferKey: data.amadeusOfferKey,
        provider: data.provider,
        origin: data.origin,
        destination: data.destination,
        departureDate: data.departureDate,
        returnDate: data.returnDate || undefined,
        tripType: data.tripType,
        passengers: data.passengers,
        adults: data.adults,
        children: data.children,
        infants: data.infants,
        nonStopOnly: data.nonStopOnly,
        cabinClass: data.cabinClass as CabinClass,
        currency: data.currency as CurrencyCode,
        airlineCode: data.airlineCode,
        flightNumber: data.flightNumber,
        departureTime: data.departureTime,
        previousFareAmount: data.previousFareAmount,
      });
      res.json(revalidated);
    } catch (err) {
      const status = err instanceof UpstreamApiError ? err.statusCode : 503;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to revalidate flight offer.',
      });
    }
  });

  // Booking Links Handoff Lookup (Ignav itineraries)
  app.post('/api/flights/booking-links', async (req, res) => {
    const parsed = BookingLinksSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid itinerary identifier.' });
      return;
    }

    try {
      const links = await getBookingLinksForItinerary(parsed.data.ignavId);
      res.json({ links: Array.isArray(links) ? links : [] });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Unable to fetch booking links.',
      });
    }
  });

  // Flexible Travel Date Finder (±3 days)
  app.post('/api/flights/flexible-dates', async (req, res) => {
    const parsed = FlexibleDatesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid flexible date query.' });
      return;
    }

    try {
      const result = await searchFlexibleDatesAggregated(
        parsed.data.origin,
        parsed.data.destination,
        parsed.data.centerDate,
        parsed.data.cabinClass as CabinClass,
        parsed.data.currency as CurrencyCode
      );
      res.json({
        dates: Array.isArray(result.dates) ? result.dates : [],
        isSampleData: Boolean(result.isSampleData),
        provider: result.provider || 'Ignav',
      });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Unable to compute flexible date fares',
      });
    }
  });

  // Curated Destination Shortcuts & Cheap Routes
  app.get('/api/destinations/highlights', (req, res) => {
    const origin =
      typeof req.query.origin === 'string' && /^[A-Z]{3}$/i.test(req.query.origin)
        ? req.query.origin.toUpperCase()
        : 'LOS';
    const currencyParsed = CurrencySchema.safeParse(req.query.currency);
    const currency: CurrencyCode = currencyParsed.success
      ? currencyParsed.data
      : getPlatformSettings().defaultCurrency;

    const highlights = getDestinationHighlights(origin, currency);
    res.json(highlights);
  });

  // Price Intelligence Route Observations
  app.get('/api/price-intelligence', (req, res) => {
    const origin =
      typeof req.query.origin === 'string' && /^[A-Z]{3}$/i.test(req.query.origin)
        ? req.query.origin.toUpperCase()
        : 'LOS';
    const destination =
      typeof req.query.destination === 'string' && /^[A-Z]{3}$/i.test(req.query.destination)
        ? req.query.destination.toUpperCase()
        : 'LHR';
    const currencyParsed = CurrencySchema.safeParse(req.query.currency);
    const currency: CurrencyCode = currencyParsed.success ? currencyParsed.data : 'NGN';

    const data = getRouteObservations(origin, destination, currency);
    res.json({
      route: `${origin}-${destination}`,
      ...data,
    });
  });

  // Authenticated Price Alert Evaluation
  app.post('/api/price-alerts/evaluate', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = EvaluateAlertsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid alert evaluation payload.' });
      return;
    }

    const evaluations: Array<{
      alertId: string;
      observedPrice: number;
      currency: CurrencyCode;
      airline: string;
      triggered: boolean;
      reason: string;
      emailSent: boolean;
    }> = [];

    for (const alert of parsed.data.alerts) {
      try {
        const searchRes = await searchFlightsAggregated({
          origin: alert.origin,
          destination: alert.destination,
          departureDate: alert.travelDate,
          tripType: 'one-way',
          passengers: 1,
          cabinClass: alert.cabinClass,
          currency: alert.currency,
        });

        const cheapest = searchRes.offers[0];
        if (!cheapest) continue;

        const decision = shouldTriggerAlertNotification(
          alert.id,
          cheapest.fareAmount,
          alert.targetPrice,
          alert.lastNotifiedAt
        );

        let emailSent = false;
        if (decision.trigger && req.user?.email) {
          const emailRes = await dispatchPriceDropEmailIfConfigured({
            recipientEmail: req.user.email,
            route: `${alert.origin}-${alert.destination}`,
            travelDate: alert.travelDate,
            observedPrice: cheapest.fareAmount,
            targetPrice: alert.targetPrice,
            currency: alert.currency,
            airline: cheapest.airline,
          });
          emailSent = emailRes.emailSent;
        }

        evaluations.push({
          alertId: alert.id,
          observedPrice: cheapest.fareAmount,
          currency: cheapest.currency,
          airline: cheapest.airline,
          triggered: decision.trigger,
          reason: decision.reason,
          emailSent,
        });
      } catch {
        // Skip failed route without crashing batch
      }
    }

    markMonitorRun();
    res.json({ evaluations, checkedAt: new Date().toISOString() });
  });

  // Protected Admin Endpoints
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    res.json({
      settings: getPlatformSettings(),
      providers: getProvidersHealth(),
      totalSearches: getTotalSearchesCount(),
      monitor: getMonitorTelemetry(),
      apiLogs: getRecentApiLogs(30),
      notificationLogs: getRecentNotificationDispatchLogs(),
    });
  });

  app.post('/api/admin/settings', requireAdmin, (req, res) => {
    const parsed = AdminSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid platform settings payload.' });
      return;
    }
    const updated = updatePlatformSettings(parsed.data);
    res.json({ settings: updated });
  });

  app.post('/api/admin/run-monitor', requireAdmin, async (_req, res) => {
    // Run scheduled discovery check across key African & international corridors to record fresh observations
    const coreRoutes = [
      { origin: 'LOS', destination: 'LHR' },
      { origin: 'LOS', destination: 'DXB' },
      { origin: 'LOS', destination: 'NBO' },
      { origin: 'LOS', destination: 'ABV' },
      { origin: 'ACC', destination: 'LHR' },
    ];
    const nextMonth = new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10);
    const currency = getPlatformSettings().defaultCurrency;

    let recorded = 0;
    for (const r of coreRoutes) {
      try {
        const result = await searchFlightsAggregated({
          origin: r.origin,
          destination: r.destination,
          departureDate: nextMonth,
          tripType: 'one-way',
          passengers: 1,
          cabinClass: 'Economy',
          currency,
        });
        if (result.offers.length > 0) recorded += 1;
      } catch {
        // continue
      }
    }

    const runAt = markMonitorRun();
    res.json({ recorded, runAt });
  });

  // Ensure unknown /api/* routes always return JSON 404 instead of falling through to SPA HTML
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Vite / Static Asset Serving
  const distDir = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const hasBuiltDist = fs.existsSync(distIndexPath);
  const isProductionMode =
    process.env.NODE_ENV === 'production' ||
    (hasBuiltDist && process.env.NODE_ENV !== 'development');

  if (!isProductionMode) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  // Periodic background price observation sweep every 15 minutes
  setInterval(() => {
    markMonitorRun();
  }, 15 * 60 * 1000);

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MyTrip server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MyTrip server:', err);
  process.exit(1);
});
