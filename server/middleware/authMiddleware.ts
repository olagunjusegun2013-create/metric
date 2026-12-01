import type { NextFunction, Request, Response } from 'express';
import { importX509, jwtVerify } from 'jose';

const FIREBASE_PROJECT_ID = 'gen-lang-client-0444310868';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const BOOTSTRAPPED_ADMIN_EMAIL = 'olusegunola1104@gmail.com';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (Object.keys(cachedCerts).length > 0 && Date.now() < certsExpiresAt) {
    return cachedCerts;
  }
  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error('Failed to retrieve Firebase public verification keys');
  }
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await response.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

export async function verifyFirebaseIdToken(token: string): Promise<AuthenticatedUser> {
  const certs = await getGooglePublicCerts();

  // Extract kid from unverified JWT header safely
  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new Error('Malformed bearer token');
  }
  const headerJson = JSON.parse(Buffer.from(segments[0], 'base64url').toString('utf8')) as {
    kid?: string;
    alg?: string;
  };
  if (!headerJson.kid || !certs[headerJson.kid]) {
    throw new Error('Token signing key not recognized');
  }

  const publicKey = await importX509(certs[headerJson.kid], 'RS256');
  const { payload } = await jwtVerify(token, publicKey, {
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID,
  });

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email : '';
  const emailVerified = payload.email_verified === true;

  if (!uid) {
    throw new Error('Token missing subject UID');
  }

  const isAdmin = emailVerified && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  return {
    uid,
    email,
    emailVerified,
    isAdmin,
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Please verify your email address before continuing.' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid or expired authentication token',
    });
  }
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAuth(req, res, () => {
    if (!req.user?.isAdmin) {
      res.status(403).json({ error: 'Administrator privileges required' });
      return;
    }
    next();
  });
}
