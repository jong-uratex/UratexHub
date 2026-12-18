import type {
  SignatureAnalyticsReport,
  SignatureBreakdownItem,
  SignatureGenerationEvent,
  SignaturePersonSummary,
} from '../src/types/suite';

const BRANCH_ADDRESS_MAP: Array<{ label: string; value: string }> = [
  {
    label: 'Muntinlupa (Main)',
    value:
      'Km. 23 East Service Rd. South Super Highway, Cupang, Muntinlupa City, 1771 Metro Manila',
  },
  {
    label: 'Valenzuela',
    value: '1608 Sapang Bakaw Street, East Service Road, Lawang Bato, Valenzuela City',
  },
  {
    label: 'Cebu',
    value: 'Plaridel Street, Barangay Umapad Mandaue City, Cebu, 6014',
  },
  {
    label: 'Marikina',
    value: '#50 Marcos Highway, Tayug, Marikina City, 1800',
  },
  {
    label: 'Pasig',
    value: '442 Evangelista Ave, Pasig, 1610 Metro Manila',
  },
  {
    label: 'Laguna',
    value: 'RGC Compound, Canlubang Industrial Estate, Bo. Pittland, Cabuyao City, Laguna',
  },
  {
    label: 'Silay City',
    value: 'Hofelina Subv, Brgy Mambulac, Silay City 6116',
  },
  {
    label: 'Butuan',
    value: 'J.C. Aquino Ave., Libertad, Butuan City, Agusan Del Norte, 8600',
  },
  {
    label: 'Cagayan De Oro',
    value: 'Zone 5, Brgy. Cugman, Cagayan De Oro City, Misamis Oriental, 9000',
  },
  {
    label: 'Davao (Talomo)',
    value: 'Km. 11 Mac Arthur Highway, Barangay Bago Aplaya, Talomo District, Davao City 8000',
  },
  {
    label: 'Davao (Buhangin)',
    value:
      'Km. 8 Davao-Agusan National Highway corner Belen Road, Barangay Vicente Hizon Sr., Buhangin District, Davao City 8000',
  },
  {
    label: 'GenSan',
    value: 'Brgy. Apopong, National Highway, General Santos City',
  },
  {
    label: 'Iloilo',
    value: 'Brgy Cabugao Sur, Sta Barbara, Iloilo 5002',
  },
  {
    label: 'Bacoor',
    value: 'Km 17 Aguinaldo Hi-way Panapaan 6 Bacoor City Cavite',
  },
  {
    label: 'CamSur',
    value: '#904 National Road, San Agustin, Pili, Camarines Sur 4418',
  },
  {
    label: 'Pangasinan',
    value: 'Purok 6 Nancayasan Urdaneta, Pangasinan',
  },
  {
    label: 'QC (Miller)',
    value: '32 Miller St., Brgy. Bungad, San Francisco del Monte, Quezon City, 1105',
  },
  {
    label: 'Isabela',
    value: 'Km 334 Maharlika Highway, Brgy Quezon San Isidro Isabela',
  },
  {
    label: 'Bulacan',
    value: 'Plaridel, Pulilan Bypass Road, Brgy. Parulan, Plaridel Bulacan',
  },
  {
    label: 'San Juan',
    value: '424 Ortigas Avenue Brgy North Greenhills San Juan City',
  },
  {
    label: 'Makati',
    value: 'Lot 6 Blk 3 Phase 2 Paseo De Magallanes Brgy. Magallanes Makati',
  },
  {
    label: 'QC (Lagro)',
    value: 'B125 L6 Quirino Highway Greater Lagro, Quezon City',
  },
  {
    label: 'Mandaluyong',
    value: 'Lot 15 C Blk 318 Shaw Blvd, Mandaluyong City',
  },
  {
    label: 'Paranaque',
    value: 'Km 18 East Service Rd San Martin de Porres Sucat Paranaque',
  },
  {
    label: 'Tacloban',
    value: 'Brgy 88 Airport Road San Jose Tacloban City, Leyte 6500',
  },
];

export function deriveBranchLabel(officeLocation: string, explicitBranchLabel?: string): string {
  const explicit = (explicitBranchLabel || '').trim();
  if (explicit && explicit !== 'Custom') {
    return explicit.slice(0, 80);
  }

  const normalized = (officeLocation || '').trim();
  if (!normalized) return 'Unspecified Location';

  const exact = BRANCH_ADDRESS_MAP.find(
    (entry) => entry.value.toLowerCase() === normalized.toLowerCase()
  );
  if (exact) return exact.label;

  const fuzzy = BRANCH_ADDRESS_MAP.find(
    (entry) =>
      normalized.toLowerCase().includes(entry.label.toLowerCase()) ||
      normalized.toLowerCase().includes(entry.value.toLowerCase().slice(0, 20))
  );
  if (fuzzy) return fuzzy.label;

  return normalized.slice(0, 48);
}

export function buildGeoLocationLabel(parts: {
  city?: string;
  region?: string;
  country?: string;
}): string {
  const city = (parts.city || '').trim();
  const region = (parts.region || '').trim();
  const country = (parts.country || '').trim();
  const cleaned = [city, region, country].filter(
    (part) => part && !/^unknown/i.test(part)
  );
  const unique: string[] = [];
  for (const item of cleaned) {
    if (!unique.some((existing) => existing.toLowerCase() === item.toLowerCase())) {
      unique.push(item);
    }
  }
  return unique.join(', ').slice(0, 120);
}

function buildPersonKey(event: SignatureGenerationEvent): string {
  const emailKey = (event.signatureEmail || event.accountEmail || '').trim().toLowerCase();
  const nameKey = (event.fullName || event.accountDisplayName || '').trim().toLowerCase();
  return `${event.userId}::${emailKey || nameKey || event.id}`;
}

export interface AggregateAnalyticsOptions {
  scope: 'organization' | 'personal';
  orgTotalGenerations?: number;
  orgUniquePeople?: number;
  orgByLocation?: SignatureBreakdownItem[];
}

export function aggregateSignatureAnalytics(
  events: SignatureGenerationEvent[],
  options: AggregateAnalyticsOptions
): SignatureAnalyticsReport {
  const sorted = [...events].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));

  const personMap = new Map<string, SignaturePersonSummary>();
  const branchMap = new Map<
    string,
    { officeLocation: string; people: Set<string>; totalGenerations: number }
  >();
  const deptMap = new Map<string, { people: Set<string>; totalGenerations: number }>();
  const companyMap = new Map<string, { people: Set<string>; totalGenerations: number }>();

  for (const evt of sorted) {
    const personKey = buildPersonKey(evt);
    const branch = evt.branchLabel || deriveBranchLabel(evt.officeLocation);
    const dept = (evt.department || '').trim() || 'Unspecified Department';
    const company = (evt.company || '').trim() || 'MULTIFLEX RNC PHILS., INC.';

    const existingPerson = personMap.get(personKey);
    if (!existingPerson) {
      personMap.set(personKey, {
        key: personKey,
        userId: evt.userId,
        accountEmail: evt.accountEmail,
        accountDisplayName: evt.accountDisplayName,
        userRole: evt.userRole,
        fullName: evt.fullName || evt.accountDisplayName || evt.accountEmail,
        jobTitle: evt.jobTitle,
        department: evt.department,
        contactNumber: evt.contactNumber,
        signatureEmail: evt.signatureEmail || evt.accountEmail,
        company: evt.company,
        officeLocation: evt.officeLocation,
        branchLabel: branch,
        geoLocation: evt.geoLocation,
        generationCount: 1,
        firstGeneratedAt: evt.generatedAt,
        lastGeneratedAt: evt.generatedAt,
      });
    } else {
      existingPerson.generationCount += 1;
      if (evt.generatedAt < existingPerson.firstGeneratedAt) {
        existingPerson.firstGeneratedAt = evt.generatedAt;
      }
      if (evt.generatedAt > existingPerson.lastGeneratedAt) {
        existingPerson.lastGeneratedAt = evt.generatedAt;
      }
    }

    const branchBucket = branchMap.get(branch) || {
      officeLocation: evt.officeLocation,
      people: new Set<string>(),
      totalGenerations: 0,
    };
    branchBucket.people.add(personKey);
    branchBucket.totalGenerations += 1;
    if (!branchBucket.officeLocation && evt.officeLocation) {
      branchBucket.officeLocation = evt.officeLocation;
    }
    branchMap.set(branch, branchBucket);

    const deptBucket = deptMap.get(dept) || {
      people: new Set<string>(),
      totalGenerations: 0,
    };
    deptBucket.people.add(personKey);
    deptBucket.totalGenerations += 1;
    deptMap.set(dept, deptBucket);

    const companyBucket = companyMap.get(company) || {
      people: new Set<string>(),
      totalGenerations: 0,
    };
    companyBucket.people.add(personKey);
    companyBucket.totalGenerations += 1;
    companyMap.set(company, companyBucket);
  }

  const people = Array.from(personMap.values()).sort((a, b) =>
    b.lastGeneratedAt.localeCompare(a.lastGeneratedAt)
  );

  const byLocation: SignatureBreakdownItem[] =
    options.orgByLocation && options.scope === 'personal'
      ? options.orgByLocation
      : Array.from(branchMap.entries())
          .map(([label, item]) => ({
            label,
            officeLocation: item.officeLocation,
            uniquePeople: item.people.size,
            totalGenerations: item.totalGenerations,
          }))
          .sort(
            (a, b) =>
              b.uniquePeople - a.uniquePeople ||
              b.totalGenerations - a.totalGenerations ||
              a.label.localeCompare(b.label)
          );

  const byDepartment: SignatureBreakdownItem[] = Array.from(deptMap.entries())
    .map(([label, item]) => ({
      label,
      uniquePeople: item.people.size,
      totalGenerations: item.totalGenerations,
    }))
    .sort(
      (a, b) =>
        b.uniquePeople - a.uniquePeople ||
        b.totalGenerations - a.totalGenerations ||
        a.label.localeCompare(b.label)
    );

  const byCompany: SignatureBreakdownItem[] = Array.from(companyMap.entries())
    .map(([label, item]) => ({
      label,
      uniquePeople: item.people.size,
      totalGenerations: item.totalGenerations,
    }))
    .sort(
      (a, b) =>
        b.uniquePeople - a.uniquePeople ||
        b.totalGenerations - a.totalGenerations ||
        a.label.localeCompare(b.label)
    );

  const orgTotalGenerations =
    typeof options.orgTotalGenerations === 'number'
      ? options.orgTotalGenerations
      : sorted.length;
  const orgUniquePeople =
    typeof options.orgUniquePeople === 'number' ? options.orgUniquePeople : people.length;

  return {
    scope: options.scope,
    summary: {
      totalGenerations: sorted.length,
      uniquePeople: people.length,
      uniqueBranches: byLocation.length,
      uniqueDepartments: byDepartment.length,
      topBranch: byLocation[0]?.label || 'None yet',
      lastGeneratedAt: sorted[0]?.generatedAt || null,
      orgTotalGenerations,
      orgUniquePeople,
    },
    people,
    byLocation,
    byDepartment,
    byCompany,
    recentEvents: sorted.slice(0, 100),
  };
}
