/**
 * Firestore Security Rules Test Specification (Dirty Dozen Verification)
 * Run with Firebase Emulator Suite & @firebase/rules-unit-testing when emulators are active.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Unauthenticated read/write on readings',
    path: '/users/u1/readings/r1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user read on another user readings',
    path: '/users/u1/readings/r1',
    auth: { uid: 'u2', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email write rejected',
    path: '/users/u1/readings/r1',
    auth: { uid: 'u1', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing ownerId != auth.uid rejected',
    path: '/users/u1/readings/r1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u2', monthKey: '2026-11', year: 2026, month: 11, unitsKwh: 320, billAmount: 45, season: 'Autumn', notes: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field injection rejected by hasOnly',
    path: '/users/u1/readings/r1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', monthKey: '2026-11', year: 2026, month: 11, unitsKwh: 320, billAmount: 45, season: 'Autumn', notes: '', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned reading write without parent user doc rejected',
    path: '/users/u1/readings/r_orphan',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Oversized document ID poisoning rejected',
    path: `/users/u1/readings/${'a'.repeat(200)}`,
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Negative unitsKwh or wrong type rejected',
    path: '/users/u1/readings/r1',
    auth: { uid: 'u1', email_verified: true },
    payload: { unitsKwh: -50 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable createdAt tampering on update rejected',
    path: '/users/u1/readings/r1',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-forged createdAt timestamp rejected',
    path: '/users/u1/readings/r1',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded tariffSlabs array (>6) rejected',
    path: '/users/u1/settings/default',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket list scraping on /users rejected',
    path: '/users',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
