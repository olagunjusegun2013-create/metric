/**
 * Security Rules Specification & Verification Suite for MyTrip
 * Verifies the "Dirty Dozen" adversarial payloads against Firestore rules invariants.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Profile Read',
    collection: 'users',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Anonymous requester attempts to read /users/user_123 without auth.',
  },
  {
    id: 2,
    name: 'PII Cross-User Read',
    collection: 'users',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Authenticated User A attempts to read /users/user_B.',
  },
  {
    id: 3,
    name: 'Self-Admin Privilege Escalation on Create',
    collection: 'users',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User A attempts to create profile with role: "admin".',
  },
  {
    id: 4,
    name: 'Self-Admin Role Mutation',
    collection: 'users',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User A attempts to mutate role from "user" to "admin".',
  },
  {
    id: 5,
    name: 'Direct Admin Record Injection',
    collection: 'admins',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin User A attempts to write /admins/user_A.',
  },
  {
    id: 6,
    name: 'Unverified Admin Email Spoof',
    collection: 'platformSettings',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Requester with admin email but email_verified=false attempts settings write.',
  },
  {
    id: 7,
    name: 'Shadow Field Injection on SavedFlight',
    collection: 'savedFlights',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User A creates savedFlight with undocumented shadow key isPromoted=true.',
  },
  {
    id: 8,
    name: 'Cross-Owner SavedFlight Forgery',
    collection: 'savedFlights',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User A creates savedFlight with userId set to user_B.',
  },
  {
    id: 9,
    name: 'Unscoped PriceAlert List Query',
    collection: 'priceAlerts',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User A lists all priceAlerts without filtering by userId == auth.uid.',
  },
  {
    id: 10,
    name: 'Immutable Timestamp Backdating',
    collection: 'priceAlerts',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User A supplies client timestamp instead of server request.time.',
  },
  {
    id: 11,
    name: 'Value Poisoning on PriceAlert Update',
    collection: 'priceAlerts',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User A attempts to update targetPrice to negative value -500.',
  },
  {
    id: 12,
    name: 'Oversized Document ID Poisoning',
    collection: 'searchHistory',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User A creates searchHistory document with 2000-character document ID.',
  },
];
