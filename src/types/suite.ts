export type ToolId =
  | 'overview'
  | 'profile'
  | 'card'
  | 'qr'
  | 'shortener'
  | 'signature'
  | 'logos'
  | 'admin';

export type UserRole = 'super_admin' | 'admin' | 'manager' | 'employee';

export type TotpPolicy = 'optional' | 'admins_required' | 'all_required';

export interface AppSettings {
  portalName: string;
  portalSubtitle: string;
  maintenanceNotice: string;
  allowRegistration: boolean;
  enforceMxValidation: boolean;
  requirePreApprovedEmails: boolean;
  preApprovedEmails: string[];
  totpPolicy: TotpPolicy;
  defaultCompany: string;
  defaultWebsite: string;
  urlShortenerProviderDefault: 'yourls' | 'portable';
  updatedAt?: string;
  updatedBy?: string;
}

export interface PublicAppConfig {
  portalName: string;
  portalSubtitle: string;
  maintenanceNotice: string;
  allowRegistration: boolean;
  requirePreApprovedEmails: boolean;
  totpPolicy: TotpPolicy;
  requiredEmailDomain: string;
  defaultCompany: string;
  defaultWebsite: string;
  urlShortenerProviderDefault: 'yourls' | 'portable';
  yourlsConfigured?: boolean;
}

export interface AdminUserSummary {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  totpEnabled: boolean;
  createdAt: string;
  lastLoginAt: string;
  isSuperAdminProtected: boolean;
}

export interface EmailValidationResult {
  ok: boolean;
  email: string;
  validFormat: boolean;
  domainAllowed: boolean;
  mxChecked: boolean;
  mxValid: boolean;
  mxHosts: string[];
  alreadyRegistered: boolean;
  preApprovedAllowed: boolean;
  message: string;
}

export type QrPayloadType = 'url' | 'text' | 'wifi' | 'vcard' | 'email';

export type CardThemeCategory = 'corporate' | 'personal' | 'season' | 'event';

export type CardThemeId =
  | 'classic-blue'
  | 'deep-navy'
  | 'emerald-corporate'
  | 'slate-minimal'
  | 'coral-rose'
  | 'lavender-dusk'
  | 'sage-botanical'
  | 'terracotta-warm'
  | 'royal-plum'
  | 'ocean-mint'
  | 'champagne-bronze'
  | 'crimson-bold'
  | 'season-spring'
  | 'season-summer'
  | 'season-autumn'
  | 'season-winter'
  | 'event-christmas'
  | 'event-lunar'
  | 'event-valentine'
  | 'event-pride'
  | 'event-jubilee'
  | 'event-graduation'
  | 'event-fiesta';

export type BannerAnimationCategory = 'motion' | 'atmosphere' | 'celebration';

export type BannerAnimationId =
  | 'slice-kenburns'
  | 'zoom-pan'
  | 'wave-ripple'
  | 'curtain-split'
  | 'parallax-glow'
  | 'fireworks'
  | 'rain'
  | 'snow'
  | 'smoke'
  | 'matrix-code'
  | 'glowing-orb'
  | 'aurora'
  | 'confetti'
  | 'starfield'
  | 'fireflies';

export type QrOsType = 'iOS' | 'Android' | 'Windows' | 'macOS' | 'Linux' | 'Other';

export interface SavedQrItem {
  id: string;
  label: string;
  type: QrPayloadType;
  payload: string;
  fgColor: string;
  bgColor: string;
  includeLogo: boolean;
  scans?: number;
  shortUrl?: string;
  shortLinkId?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface QrScanEvent {
  id: string;
  presetId: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  timezone: string;
  os: QrOsType;
  browser: string;
  device: ClickDeviceType;
  channel: string;
  scannedAt: string;
}

export interface ShortenedLinkItem {
  id: string;
  title: string;
  originalUrl: string;
  shortUrl: string;
  slug: string;
  provider: 'yourls' | 'native' | 'portable';
  clicks: number;
  createdAt: string;
}

export type ClickDeviceType = 'Desktop' | 'Mobile' | 'Tablet' | 'Other';

export interface ShortLinkClickEvent {
  id: string;
  linkId: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  timezone: string;
  referrer: string;
  source: string;
  device: ClickDeviceType;
  clickedAt: string;
}

export interface SignatureProfile {
  fullName: string;
  jobTitle: string;
  department: string;
  contactNumber: string;
  email: string;
  company: string;
  address: string;
}

export interface EmployeeProfile {
  fullName: string;
  jobTitle: string;
  department: string;
  company: string;
  officeLocation: string;
  email: string;
  mobilePhone: string;
  workPhone: string;
  website: string;
  bio: string;
  linkedinUrl: string;
  facebookUrl: string;
  viberNumber: string;
  whatsappNumber: string;
  avatarUrl: string;
  bannerUrl: string;
  bannerPosition?: string;
  bannerAnimation?: BannerAnimationId;
  cardSlug: string;
  cardTheme: CardThemeId;
  accentColor: string;
  cardPublished: boolean;
  updatedAt?: string;
}

export interface PublicBusinessCard {
  id: string;
  ownerId: string;
  isPublished: boolean;
  fullName: string;
  jobTitle: string;
  department: string;
  company: string;
  officeLocation: string;
  email: string;
  mobilePhone: string;
  workPhone: string;
  website: string;
  bio: string;
  linkedinUrl: string;
  facebookUrl: string;
  viberNumber: string;
  whatsappNumber: string;
  avatarUrl: string;
  bannerUrl: string;
  bannerPosition?: string;
  bannerAnimation?: BannerAnimationId;
  cardTheme: CardThemeId;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
}

export interface SuiteMetrics {
  qrGenerated: number;
  linksShortened: number;
  signaturesCreated: number;
  logosDownloaded: number;
}

export interface ActivityEntry {
  id: string;
  tool: Exclude<ToolId, 'overview' | 'admin'>;
  action: string;
  detail: string;
  timestamp: string;
}

export interface SignatureGenerationEvent {
  id: string;
  userId: string;
  accountEmail: string;
  accountDisplayName: string;
  userRole: UserRole;
  fullName: string;
  jobTitle: string;
  department: string;
  contactNumber: string;
  signatureEmail: string;
  company: string;
  officeLocation: string;
  branchLabel: string;
  geoLocation: string;
  sourceAction: string;
  generatedAt: string;
}

export interface SignaturePersonSummary {
  key: string;
  userId: string;
  accountEmail: string;
  accountDisplayName: string;
  userRole: UserRole;
  fullName: string;
  jobTitle: string;
  department: string;
  contactNumber: string;
  signatureEmail: string;
  company: string;
  officeLocation: string;
  branchLabel: string;
  geoLocation: string;
  generationCount: number;
  firstGeneratedAt: string;
  lastGeneratedAt: string;
}

export interface SignatureBreakdownItem {
  label: string;
  officeLocation?: string;
  uniquePeople: number;
  totalGenerations: number;
}

export interface SignatureAnalyticsReport {
  scope: 'organization' | 'personal';
  summary: {
    totalGenerations: number;
    uniquePeople: number;
    uniqueBranches: number;
    uniqueDepartments: number;
    topBranch: string;
    lastGeneratedAt: string | null;
    orgTotalGenerations: number;
    orgUniquePeople: number;
  };
  people: SignaturePersonSummary[];
  byLocation: SignatureBreakdownItem[];
  byDepartment: SignatureBreakdownItem[];
  byCompany: SignatureBreakdownItem[];
  recentEvents: SignatureGenerationEvent[];
}

export type AuditLogCategory =
  | 'auth'
  | 'security'
  | 'admin'
  | 'profile'
  | 'card'
  | 'qr'
  | 'shortener'
  | 'signature'
  | 'logos'
  | 'system';

export type AuditLogStatus = 'success' | 'warning' | 'failure';

export interface AuditLogEntry {
  id: string;
  userId: string;
  actorEmail: string;
  actorUsername: string;
  actorDisplayName: string;
  actorRole: UserRole | '';
  category: AuditLogCategory;
  eventType: string;
  action: string;
  detail: string;
  status: AuditLogStatus;
  ipOrGeo: string;
  userAgent: string;
  createdAt: string;
}

export interface AuditLogsSummary {
  totalEvents: number;
  uniqueUsers: number;
  authSecurityEvents: number;
  adminEvents: number;
  toolEvents: number;
  alertOrFailureEvents: number;
  latestEventAt: string | null;
}

export interface AdminAuditLogsResponse {
  summary: AuditLogsSummary;
  logs: AuditLogEntry[];
  totalStored: number;
}
