-- ============================================================================
-- UratexHub — Cloudflare D1 (SQLite) Database Schema
-- Compatible with Cloudflare D1 (`wrangler d1 execute`) and local SQLite.
--
-- How to apply on Cloudflare D1:
--   npx wrangler d1 execute uratex-hub-db --remote --file=schema.sql
-- Or paste this entire file into Cloudflare Dashboard -> D1 -> uratex-hub-db -> Console.
-- ============================================================================

-- 1. Authentication, User Levels, Google Authenticator (TOTP) & Sessions
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('super_admin', 'admin', 'manager', 'employee')),
  totp_enabled INTEGER NOT NULL DEFAULT 0 CHECK (totp_enabled IN (0, 1)),
  totp_secret TEXT NOT NULL DEFAULT '',
  totp_pending_secret TEXT NOT NULL DEFAULT '',
  totp_last_used_step INTEGER NOT NULL DEFAULT -1,
  totp_backup_codes_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_login_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users (username COLLATE NOCASE);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (email COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);

-- Short-lived 2FA login challenge tokens before issuing a full session
CREATE TABLE IF NOT EXISTS totp_challenges (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_totp_challenges_user_id ON totp_challenges (user_id);
CREATE INDEX IF NOT EXISTS idx_totp_challenges_expires_at ON totp_challenges (expires_at);

-- Admin-configurable workspace & security settings
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 2. Employee Digital Business Card Profiles & Public `/#/card/<slug>` Pages
CREATE TABLE IF NOT EXISTS employee_profiles (
  user_id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT 'MULTIFLEX RNC PHILS., INC.',
  office_location TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  mobile_phone TEXT NOT NULL DEFAULT '',
  work_phone TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT 'https://www.uratex.com.ph',
  bio TEXT NOT NULL DEFAULT '',
  linkedin_url TEXT NOT NULL DEFAULT '',
  facebook_url TEXT NOT NULL DEFAULT '',
  viber_number TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  banner_url TEXT NOT NULL DEFAULT '/assets/default-card-banner.jpg',
  banner_position TEXT NOT NULL DEFAULT '50% 50%',
  banner_animation TEXT NOT NULL DEFAULT 'slice-kenburns',
  card_slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
  card_theme TEXT NOT NULL DEFAULT 'classic-blue',
  accent_color TEXT NOT NULL DEFAULT '#0054A6',
  card_published INTEGER NOT NULL DEFAULT 1 CHECK (card_published IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_profiles_card_slug
  ON employee_profiles (card_slug COLLATE NOCASE);

-- 3. Saved Email Signature Generator Profiles & Generation Analytics
CREATE TABLE IF NOT EXISTS signature_profiles (
  user_id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  contact_number TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT 'MULTIFLEX RNC PHILS., INC.',
  address TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS signature_generations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  contact_number TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT 'MULTIFLEX RNC PHILS., INC.',
  office_location TEXT NOT NULL DEFAULT '',
  branch_label TEXT NOT NULL DEFAULT '',
  geo_location TEXT NOT NULL DEFAULT '',
  source_action TEXT NOT NULL DEFAULT 'copy_signature',
  generated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_signature_generations_user_time
  ON signature_generations (user_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_signature_generations_time
  ON signature_generations (generated_at DESC);

-- 4. Original Self-Hosted URL Shortener (`/s/<slug>`) & Click Geo/Device Analytics
CREATE TABLE IF NOT EXISTS short_links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  original_url TEXT NOT NULL,
  short_url TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
  provider TEXT NOT NULL DEFAULT 'yourls' CHECK (provider IN ('yourls', 'native', 'portable')),
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_short_links_slug
  ON short_links (slug COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_short_links_user_created
  ON short_links (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS short_link_clicks (
  id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Unknown Region',
  country_code TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT '',
  referrer TEXT NOT NULL DEFAULT 'Direct',
  source TEXT NOT NULL DEFAULT 'Direct / Workspace',
  device TEXT NOT NULL DEFAULT 'Desktop' CHECK (device IN ('Desktop', 'Mobile', 'Tablet', 'Other')),
  clicked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (link_id) REFERENCES short_links (id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_short_link_clicks_link_time
  ON short_link_clicks (link_id, clicked_at DESC);

-- 5. Saved Branded QR Presets & Scan Telemetry
CREATE TABLE IF NOT EXISTS qr_presets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('url', 'text', 'wifi', 'vcard', 'email')),
  payload TEXT NOT NULL,
  fg_color TEXT NOT NULL DEFAULT '#0054A6',
  bg_color TEXT NOT NULL DEFAULT '#FFFFFF',
  include_logo INTEGER NOT NULL DEFAULT 1 CHECK (include_logo IN (0, 1)),
  scans INTEGER NOT NULL DEFAULT 0,
  short_url TEXT,
  short_link_id TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  FOREIGN KEY (short_link_id) REFERENCES short_links (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_qr_presets_user_created
  ON qr_presets (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS qr_scan_events (
  id TEXT PRIMARY KEY,
  preset_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Unknown Region',
  country_code TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT 'Other' CHECK (os IN ('iOS', 'Android', 'Windows', 'macOS', 'Linux', 'Other')),
  browser TEXT NOT NULL DEFAULT 'Other',
  device TEXT NOT NULL DEFAULT 'Desktop' CHECK (device IN ('Desktop', 'Mobile', 'Tablet', 'Other')),
  channel TEXT NOT NULL DEFAULT 'Direct QR Test Scan',
  scanned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (preset_id) REFERENCES qr_presets (id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_qr_scan_events_preset_time
  ON qr_scan_events (preset_id, scanned_at DESC);

-- 6. Per-User Productivity Counters & Workspace Activity Feed
CREATE TABLE IF NOT EXISTS suite_metrics (
  user_id TEXT PRIMARY KEY,
  qr_generated INTEGER NOT NULL DEFAULT 0,
  links_shortened INTEGER NOT NULL DEFAULT 0,
  signatures_created INTEGER NOT NULL DEFAULT 0,
  logos_downloaded INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tool TEXT NOT NULL CHECK (tool IN ('profile', 'card', 'qr', 'shortener', 'signature', 'logos')),
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user_created
  ON activity_logs (user_id, created_at DESC);

-- 7. Organization-Wide Audit, Security, Auth & Tool Event Logs (Admin Settings)
CREATE TABLE IF NOT EXISTS system_event_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT '',
  actor_email TEXT NOT NULL DEFAULT '',
  actor_username TEXT NOT NULL DEFAULT '',
  actor_display_name TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('auth', 'security', 'admin', 'profile', 'card', 'qr', 'shortener', 'signature', 'logos', 'system')),
  event_type TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'warning', 'failure')),
  ip_or_geo TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_system_event_logs_created
  ON system_event_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_event_logs_category_created
  ON system_event_logs (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_event_logs_user_created
  ON system_event_logs (user_id, created_at DESC);
