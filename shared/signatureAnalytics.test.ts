import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { NodeSqliteD1Adapter } from './nodeSqliteAdapter';
import {
  aggregateSignatureAnalytics,
  buildGeoLocationLabel,
  deriveBranchLabel,
} from './signatureAnalytics';
import {
  getSignatureAnalyticsReport,
  recordSignatureGeneration,
  registerUserWithPassword,
} from './suiteRepository';

const SCHEMA_SQL = fs.readFileSync(path.join(process.cwd(), 'schema.sql'), 'utf8');

test('deriveBranchLabel and buildGeoLocationLabel map office addresses cleanly', () => {
  assert.equal(
    deriveBranchLabel(
      'Km. 23 East Service Rd. South Super Highway, Cupang, Muntinlupa City, 1771 Metro Manila'
    ),
    'Muntinlupa (Main)'
  );
  assert.equal(
    deriveBranchLabel('Plaridel Street, Barangay Umapad Mandaue City, Cebu, 6014'),
    'Cebu'
  );
  assert.equal(deriveBranchLabel('Custom Plant Site', 'Pasig'), 'Pasig');
  assert.equal(
    buildGeoLocationLabel({ city: 'Makati', region: 'Metro Manila', country: 'PH' }),
    'Makati, Metro Manila, PH'
  );
  assert.equal(
    buildGeoLocationLabel({ city: 'Unknown City', region: '', country: 'Unknown Region' }),
    ''
  );
});

test('aggregateSignatureAnalytics groups unique people, locations, departments, and totals', () => {
  const report = aggregateSignatureAnalytics(
    [
      {
        id: 'sig-1',
        userId: 'u-1',
        accountEmail: 'jenor.ricafort@uratex.com.ph',
        accountDisplayName: 'Jenor Ricafort',
        userRole: 'super_admin',
        fullName: 'Jenor Ricafort',
        jobTitle: 'IT Manager',
        department: 'Information Technology',
        contactNumber: '+63 917 000 0001',
        signatureEmail: 'jenor.ricafort@uratex.com.ph',
        company: 'MULTIFLEX RNC PHILS., INC.',
        officeLocation:
          'Km. 23 East Service Rd. South Super Highway, Cupang, Muntinlupa City, 1771 Metro Manila',
        branchLabel: 'Muntinlupa (Main)',
        geoLocation: 'Muntinlupa, PH',
        sourceAction: 'copy_signature',
        generatedAt: '2026-12-17T08:00:00.000Z',
      },
      {
        id: 'sig-2',
        userId: 'u-1',
        accountEmail: 'jenor.ricafort@uratex.com.ph',
        accountDisplayName: 'Jenor Ricafort',
        userRole: 'super_admin',
        fullName: 'Jenor Ricafort',
        jobTitle: 'IT Manager',
        department: 'Information Technology',
        contactNumber: '+63 917 000 0001',
        signatureEmail: 'jenor.ricafort@uratex.com.ph',
        company: 'MULTIFLEX RNC PHILS., INC.',
        officeLocation:
          'Km. 23 East Service Rd. South Super Highway, Cupang, Muntinlupa City, 1771 Metro Manila',
        branchLabel: 'Muntinlupa (Main)',
        geoLocation: 'Muntinlupa, PH',
        sourceAction: 'copy_signature',
        generatedAt: '2026-12-17T09:00:00.000Z',
      },
      {
        id: 'sig-3',
        userId: 'u-2',
        accountEmail: 'maria.santos@uratex.com.ph',
        accountDisplayName: 'Maria Santos',
        userRole: 'employee',
        fullName: 'Maria Santos',
        jobTitle: 'Sales Executive',
        department: 'Sales & Marketing',
        contactNumber: '+63 917 000 0002',
        signatureEmail: 'maria.santos@uratex.com.ph',
        company: 'POLYFOAM RGC-INTERNATIONAL CORPORATION',
        officeLocation: 'Plaridel Street, Barangay Umapad Mandaue City, Cebu, 6014',
        branchLabel: 'Cebu',
        geoLocation: 'Cebu City, PH',
        sourceAction: 'copy_signature',
        generatedAt: '2026-12-17T10:00:00.000Z',
      },
    ],
    { scope: 'organization' }
  );

  assert.equal(report.summary.uniquePeople, 2);
  assert.equal(report.summary.totalGenerations, 3);
  assert.equal(report.summary.uniqueBranches, 2);
  assert.equal(report.summary.uniqueDepartments, 2);
  assert.equal(report.people[0].fullName, 'Maria Santos');
  assert.equal(report.people[0].generationCount, 1);
  assert.equal(report.people[1].fullName, 'Jenor Ricafort');
  assert.equal(report.people[1].generationCount, 2);
});

test('SQLite repository persists signature generations and enforces organization vs personal analytics scope', async () => {
  const db = new NodeSqliteD1Adapter(':memory:', SCHEMA_SQL);
  try {
    const superAdmin = await registerUserWithPassword(db, {
      username: 'jenor.ricafort',
      email: 'jenor.ricafort@uratex.com.ph',
      displayName: 'Jenor Ricafort',
      password: 'Password!123',
    });

    const employee = await registerUserWithPassword(db, {
      username: 'ana.reyes',
      email: 'ana.reyes@uratex.com.ph',
      displayName: 'Ana Reyes',
      password: 'Password!123',
    });

    await recordSignatureGeneration(
      db,
      superAdmin,
      {
        fullName: 'Jenor Ricafort',
        jobTitle: 'IT Lead',
        department: 'IT Department',
        contactNumber: '+63 917 111 2222',
        email: 'jenor.ricafort@uratex.com.ph',
        company: 'MULTIFLEX RNC PHILS., INC.',
        address:
          'Km. 23 East Service Rd. South Super Highway, Cupang, Muntinlupa City, 1771 Metro Manila',
      },
      { city: 'Muntinlupa', region: 'Metro Manila', country: 'PH' }
    );

    await recordSignatureGeneration(db, employee, {
      fullName: 'Ana Reyes',
      jobTitle: 'HR Specialist',
      department: 'Human Resources',
      contactNumber: '+63 917 333 4444',
      email: 'ana.reyes@uratex.com.ph',
      company: 'MULTIFLEX RNC PHILS., INC.',
      address: 'Plaridel Street, Barangay Umapad Mandaue City, Cebu, 6014',
      branchLabel: 'Cebu',
    });

    const adminReport = await getSignatureAnalyticsReport(db, superAdmin);
    assert.equal(adminReport.scope, 'organization');
    assert.equal(adminReport.summary.orgUniquePeople, 2);
    assert.equal(adminReport.summary.orgTotalGenerations, 2);
    assert.equal(adminReport.people.length, 2);
    assert.ok(adminReport.byLocation.some((b) => b.label === 'Cebu'));

    const employeeReport = await getSignatureAnalyticsReport(db, employee);
    assert.equal(employeeReport.scope, 'personal');
    assert.equal(employeeReport.summary.orgUniquePeople, 2);
    assert.equal(employeeReport.summary.orgTotalGenerations, 2);
    assert.equal(employeeReport.people.length, 1);
    assert.equal(employeeReport.people[0].fullName, 'Ana Reyes');
    assert.equal(employeeReport.byLocation.length, 2);
  } finally {
    db.close();
  }
});
