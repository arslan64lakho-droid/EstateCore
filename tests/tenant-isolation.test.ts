import assert from 'node:assert/strict';
import {
  listActiveSessions,
  maskIp,
  revokeAllUserSessions,
  revokeToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  hashPassword,
} from '../server/auth';
import {
  db,
  findNearestTechnician,
  generateSyntheticAgencyAt,
  haversineDistanceKm,
  TOTAL_SYNTHETIC_AGENCIES,
  VALID_LEASE_TRANSITIONS,
} from '../server/data/store';
import { LeaseStatus, UserRole } from '../server/types';
import { maskCnic, maskNtn, normalizeAndMaskPkPhone, processBulkImport } from '../src/db/importer';

function runTests() {
  let passed = 0;
  const check = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  };

  check('CNIC/NTN masking removes sensitive middle digits', () => {
    assert.equal(maskCnic('42101-1234567-1'), '*****-*******-1');
    assert.equal(maskNtn('1234567-8'), 'NTN-****-78');
  });

  check('IP masking redacts host octet for attribution privacy', () => {
    assert.equal(maskIp('111.119.187.42'), '111.119.187.x');
    assert.equal(maskIp('::ffff:39.42.101.9'), '39.42.101.x');
    assert.equal(maskIp('::1'), '127.0.0.x');
  });

  check('Pakistan phone validator normalizes & masks valid mobiles', () => {
    const ok = normalizeAndMaskPkPhone('03001234567');
    assert.equal(ok.valid, true);
    assert.match(ok.masked, /^\+9230-XXXX-567$/);
    const bad = normalizeAndMaskPkPhone('12345');
    assert.equal(bad.valid, false);
  });

  check('Bulk CSV importer deduplicates rows and tags is_synthetic = false', () => {
    const csv = [
      'agency_code,brand_name,province,city,colony,property_title,category,listing_mode,price_pkr,cnic,ntn,phone',
      'AG-1,Test Realty,Sindh,Karachi,Clifton Block 4,Apt 1A,APARTMENT,RENT,150000,42101-1234567-1,1234567-8,03001234567',
      'AG-1,Test Realty,Sindh,Karachi,Clifton Block 4,Apt 1A,APARTMENT,RENT,150000,42101-1234567-1,1234567-8,03001234567',
      'AG-2,Lahore Desk,Punjab,Lahore,DHA Phase 5,Villa 9,HOUSE,SALE,55000000,35202-7654321-9,7654321-2,03219876543',
    ].join('\n');
    const result = processBulkImport(csv, 'csv');
    assert.equal(result.totalRows, 3);
    assert.equal(result.validCount, 2);
    assert.equal(result.duplicateCount, 1);
    assert.equal(result.accepted[0].is_synthetic, false);
    assert.equal(result.accepted[0].cnic_masked, '*****-*******-1');
  });

  check('10,250+ deterministic synthetic agencies carry DEMO_DATA attribution', () => {
    assert.ok(TOTAL_SYNTHETIC_AGENCIES >= 10000);
    const sample = generateSyntheticAgencyAt(9999);
    assert.equal(sample.isSynthetic, true);
    assert.equal(sample.sourceName, 'DEMO_DATA');
    assert.ok(sample.agencyCode.startsWith('DEMO-AG-'));
  });

  check('JWT sign, verify, tamper rejection, and logout revocation', () => {
    const token = signSessionToken({
      sub: 'usr-test-1',
      email: 'owner.khi@estateos.pk',
      fullName: 'Tariq Mahmood',
      role: UserRole.AGENCY_OWNER,
      agencyId: 'ag-khi-001',
    });
    const verified = verifySessionToken(token);
    assert.ok(verified);
    assert.equal(verified!.agencyId, 'ag-khi-001');

    // Tampered token must fail
    const tampered = token.slice(0, -3) + 'xyz';
    assert.equal(verifySessionToken(tampered), null);

    // Revoked token must fail
    revokeToken(verified!.jti);
    assert.equal(verifySessionToken(token), null);
  });

  check('Super Admin session governance revokes all active sessions for a user', () => {
    const t1 = signSessionToken(
      {
        sub: 'usr-revoke-test',
        email: 'buyer@estateos.pk',
        fullName: 'Test Buyer',
        role: UserRole.CUSTOMER,
        agencyId: null,
      },
      3600,
      { ip: '10.0.0.5', userAgent: 'UnitTestBrowser' }
    );
    const t2 = signSessionToken(
      {
        sub: 'usr-revoke-test',
        email: 'buyer@estateos.pk',
        fullName: 'Test Buyer',
        role: UserRole.CUSTOMER,
        agencyId: null,
      },
      3600,
      { ip: '10.0.0.8', userAgent: 'MobileBrowser' }
    );
    assert.ok(verifySessionToken(t1));
    assert.ok(verifySessionToken(t2));
    assert.ok(listActiveSessions().some((s) => s.userId === 'usr-revoke-test' && s.ipMasked === '10.0.0.x'));

    const revokedCount = revokeAllUserSessions('usr-revoke-test');
    assert.equal(revokedCount, 2);
    assert.equal(verifySessionToken(t1), null);
    assert.equal(verifySessionToken(t2), null);
  });

  check('Seeded Buyers & Immutable Purchase Ledger include attribution and audit history', () => {
    assert.ok(db.buyers.length >= 4);
    assert.ok(db.propertyTransactions.length >= 4);
    for (const tx of db.propertyTransactions) {
      assert.ok(tx.sourcePlatform.length > 0);
      assert.ok(tx.originRegion.length > 0);
      assert.ok(tx.statusHistory.length >= 1);
      assert.ok(Number.isFinite(tx.lat) && Number.isFinite(tx.lng));
      assert.ok(tx.ipMasked.endsWith('.x') || tx.ipMasked === 'masked');
    }
    const hamzaBuyer = db.buyers.find((b) => b.userId === 'usr-customer-demo');
    assert.ok(hamzaBuyer);
  });

  check('Bcrypt password hash verification', () => {
    const samplePw = 'UnitTestPass-2026!';
    const hash = hashPassword(samplePw);
    assert.equal(verifyPassword(samplePw, hash), true);
    assert.equal(verifyPassword('wrong-password', hash), false);
  });

  check('Lease state machine enforces valid transitions only', () => {
    assert.ok(VALID_LEASE_TRANSITIONS[LeaseStatus.DRAFT].includes(LeaseStatus.ACTIVE));
    assert.equal(VALID_LEASE_TRANSITIONS[LeaseStatus.TERMINATED].length, 0);
  });

  check('Haversine distance routes nearest Karachi maintenance technician', () => {
    const dist = haversineDistanceKm(24.8285, 67.0412, 24.8138, 67.0299);
    assert.ok(dist > 0 && dist < 5);
    const nearest = findNearestTechnician('ag-khi-001', 24.8138, 67.0299);
    assert.ok(nearest);
    assert.equal(nearest!.user.fullName, 'Bilal Ahmed');
  });

  console.log(`\nAll ${passed} EstateOS isolation & integrity tests passed.`);
}

runTests();
