import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Copy,
  Check,
  FileSignature,
  RotateCcw,
  Save,
} from 'lucide-react';
import { COMPANY_ENTITIES, OFFICE_ADDRESSES } from '../constants/uratexDirectory';
import {
  fetchSignatureAnalyticsReport,
  recordSignatureGenerationDoc,
} from '../services/suiteApiService';
import type { SignatureAnalyticsReport, SignatureProfile } from '../types/suite';
import { DEFAULT_SIGNATURE_PROFILE } from '../utils/storage';
import { SignatureAnalyticsPanel } from '../components/SignatureAnalyticsPanel';

interface EmailSignatureViewProps {
  profile: SignatureProfile;
  canViewAnalytics?: boolean;
  onSaveProfile: (profile: SignatureProfile) => void;
  onExported: (action: string, detail: string) => void;
}

const PREVIEW_DEFAULTS = {
  name: 'Suzanne Collins',
  job: 'IT Specialist',
  dept: 'IT Department',
  contact: '+63 987 654 3210',
  email: 'suzanne.collins@uratex.com.ph',
};

const ASSETS = {
  logo: 'https://cdn.shopify.com/s/files/1/0505/8897/5259/files/Uratex-Logo-no-foam-150px-padded.png',
  locationIcon:
    'https://cdn.shopify.com/s/files/1/0505/8897/5259/files/location-dot-solid.png',
  phoneIcon: 'https://cdn.shopify.com/s/files/1/0505/8897/5259/files/phone-solid.png',
  emailIcon: 'https://cdn.shopify.com/s/files/1/0505/8897/5259/files/envelope-solid.png',
  globeIcon: 'https://cdn.shopify.com/s/files/1/0505/8897/5259/files/global.png',
  npcSeal: 'https://cdn.shopify.com/s/files/1/0505/8897/5259/files/mux.png',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildOfficialSignatureHtml(resolved: {
  name: string;
  job: string;
  dept: string;
  contact: string;
  email: string;
  company: string;
  address: string;
}): string {
  const name = escapeHtml(resolved.name);
  const job = escapeHtml(resolved.job);
  const dept = escapeHtml(resolved.dept);
  const contact = escapeHtml(resolved.contact);
  const email = escapeHtml(resolved.email);
  const company = escapeHtml(resolved.company);
  const address = escapeHtml(resolved.address);

  return `<!-- ========== SIGNATURE (Gmail-friendly) ========== -->
<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="font-family: Arial, Helvetica, sans-serif; color: #333333; width: 700px; max-width: 700px; border-collapse: collapse; mso-table-lspace:0pt; mso-table-rspace:0pt;">
  <tr>
    <!-- LEFT: Logo only -->
    <td width="170" style="width:170px; padding: 12px 18px 12px 8px; vertical-align: middle; text-align: center;">
      <a href="https://uratex.com.ph/" style="text-decoration: none; border: 0;">
        <img src="${ASSETS.logo}" alt="Uratex" width="145" style="display: block; border: 0; outline: none; text-decoration: none; width: 145px; max-width: 145px; height: auto; margin: 0 auto;">
      </a>
    </td>
    <!-- VERTICAL DIVIDER -->
    <td width="2" style="width: 2px; background-color: #24388d; font-size: 1px; line-height: 1px; padding: 0; mso-line-height-rule: exactly;">&nbsp;</td>
    <!-- RIGHT: Details -->
    <td style="padding: 10px 0 10px 16px; vertical-align: top;">
      <p style="margin: 0 0 2px 0; font-size: 22px; line-height: 1.25; font-weight: 700; color: #24388d; font-family: Arial, Helvetica, sans-serif;">${name}</p>
      <p style="margin: 0 0 1px 0; font-size: 14px; line-height: 1.3; font-weight: bold; color: #111111; font-family: Arial, Helvetica, sans-serif;">${job}</p>
      <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.3; color: #666666; font-family: Arial, Helvetica, sans-serif;">${dept}</p>
      <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse: collapse; mso-table-lspace:0pt; mso-table-rspace:0pt;">
        <tr>
          <td width="16" valign="top" style="padding: 0 8px 0 0; vertical-align: top;">
            <img src="${ASSETS.locationIcon}" width="10" height="12" alt="" style="display: block; border: 0; width: 10px; height: 12px;">
          </td>
          <td style="padding: 0; vertical-align: top;">
            <p style="margin: 0 0 1px 0; font-size: 12px; line-height: 1.35; font-weight: bold; color: #24388d; text-transform: uppercase; font-family: Arial, Helvetica, sans-serif;">${company}</p>
            <p style="margin: 0; font-size: 11px; line-height: 1.4; color: #555555; font-family: Arial, Helvetica, sans-serif;">${address}</p>
          </td>
        </tr>
        <tr>
          <td width="16" valign="middle" style="padding: 6px 8px 0 0; vertical-align: middle;">
            <img src="${ASSETS.phoneIcon}" width="10" height="10" alt="" style="display: block; border: 0; width: 10px; height: 10px;">
          </td>
          <td style="padding: 6px 0 0 0; vertical-align: middle;">
            <p style="margin: 0; font-size: 12px; line-height: 1.3; color: #333333; font-family: Arial, Helvetica, sans-serif;">${contact}</p>
          </td>
        </tr>
        <tr>
          <td width="16" valign="middle" style="padding: 5px 8px 0 0; vertical-align: middle;">
            <img src="${ASSETS.emailIcon}" width="10" height="10" alt="" style="display: block; border: 0; width: 10px; height: 10px;">
          </td>
          <td style="padding: 5px 0 0 0; vertical-align: middle;">
            <p style="margin: 0; font-size: 12px; line-height: 1.3; font-family: Arial, Helvetica, sans-serif;">
              <a href="mailto:${email}" style="color: #24388d; text-decoration: none;">${email}</a>
            </p>
          </td>
        </tr>
        <tr>
          <td width="16" valign="middle" style="padding: 5px 8px 0 0; vertical-align: middle;">
            <img src="${ASSETS.globeIcon}" width="10" height="10" alt="" style="display: block; border: 0; width: 10px; height: 10px;">
          </td>
          <td style="padding: 5px 0 0 0; vertical-align: middle;">
            <p style="margin: 0; font-size: 12px; line-height: 1.3; font-family: Arial, Helvetica, sans-serif;">
              <a href="https://uratex.com.ph" style="color: #24388d; text-decoration: none;">uratex.com.ph</a>
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
<!-- Confidentiality Notice -->
<div style="margin-top: 18px; border-top: 1px solid #eeeeee; padding-top: 12px; width: 700px; max-width: 700px;">
  <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="width: 100%; border-collapse: collapse; mso-table-lspace:0pt; mso-table-rspace:0pt;">
    <tr>
      <td width="50" valign="top" style="width: 50px; padding-right: 12px; vertical-align: top;">
        <img src="${ASSETS.npcSeal}" width="45" alt="NPC Seal" style="display: block; border: 0; width: 45px; height: auto;">
      </td>
      <td valign="top" style="vertical-align: top;">
        <p style="margin: 0; font-size: 10px; line-height: 1.5; color: #777777; text-align: justify; font-style: italic; font-family: Arial, Helvetica, sans-serif;">
          <strong>CONFIDENTIALITY NOTICE:</strong> This communication and any attachments are intended exclusively for the addressee(s) and may contain information that is legally privileged, confidential, or otherwise exempt from disclosure. If you are not the intended recipient, any dissemination, distribution, or copying of this transmission is strictly prohibited.
        </p>
        <p style="margin: 8px 0 0 0; font-size: 10px; line-height: 1.5; color: #777777; text-align: justify; font-family: Arial, Helvetica, sans-serif;">
          Our organization strictly adheres to the provisions of the <strong>Data Privacy Act of 2012 (R.A. 10173)</strong> and is officially registered with the <strong>National Privacy Commission (NPC)</strong> of the Philippines.
        </p>
      </td>
    </tr>
  </table>
</div>
<!-- Bottom accent bar -->
<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="width: 700px; max-width: 700px; margin-top: 14px; border-collapse: collapse;">
  <tr>
    <td style="background-color: #24388d; height: 10px; font-size: 1px; line-height: 1px; mso-line-height-rule: exactly;">&nbsp;</td>
  </tr>
</table>
<!-- ========== END SIGNATURE ========== -->`;
}

export const EmailSignatureView: React.FC<EmailSignatureViewProps> = ({
  profile: initialProfile,
  canViewAnalytics = false,
  onSaveProfile,
  onExported,
}) => {
  const [form, setForm] = useState<SignatureProfile>(() => ({
    fullName: initialProfile.fullName ?? '',
    jobTitle: initialProfile.jobTitle ?? '',
    department: initialProfile.department ?? '',
    contactNumber: initialProfile.contactNumber ?? '',
    email: initialProfile.email ?? '',
    company: initialProfile.company?.trim() || COMPANY_ENTITIES[0],
    address: initialProfile.address?.trim() || OFFICE_ADDRESSES[0].value,
  }));

  useEffect(() => {
    setForm({
      fullName: initialProfile.fullName ?? '',
      jobTitle: initialProfile.jobTitle ?? '',
      department: initialProfile.department ?? '',
      contactNumber: initialProfile.contactNumber ?? '',
      email: initialProfile.email ?? '',
      company: initialProfile.company?.trim() || COMPANY_ENTITIES[0],
      address: initialProfile.address?.trim() || OFFICE_ADDRESSES[0].value,
    });
  }, [initialProfile]);

  const [activeTab, setActiveTab] = useState<'builder' | 'analytics'>('builder');
  const [analyticsReport, setAnalyticsReport] = useState<SignatureAnalyticsReport | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [copying, setCopying] = useState(false);
  const [copiedRich, setCopiedRich] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ kind: 'success' | 'warning'; text: string } | null>(
    null
  );

  const previewRef = useRef<HTMLDivElement | null>(null);

  const loadAnalytics = async () => {
    if (!canViewAnalytics) return;
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const report = await fetchSignatureAnalyticsReport();
      setAnalyticsReport(report);
    } catch (err) {
      setAnalyticsError(
        err instanceof Error ? err.message : 'Unable to load signature analytics.'
      );
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    if (!canViewAnalytics) {
      if (activeTab !== 'builder') {
        setActiveTab('builder');
      }
      setAnalyticsReport(null);
      return;
    }
    if (activeTab === 'analytics') {
      void loadAnalytics();
    }
  }, [activeTab, canViewAnalytics]);

  const resolved = useMemo(
    () => ({
      name: form.fullName.trim() || PREVIEW_DEFAULTS.name,
      job: form.jobTitle.trim() || PREVIEW_DEFAULTS.job,
      dept: form.department.trim() || PREVIEW_DEFAULTS.dept,
      contact: form.contactNumber.trim() || PREVIEW_DEFAULTS.contact,
      email: form.email.trim() || PREVIEW_DEFAULTS.email,
      company: form.company || COMPANY_ENTITIES[0],
      address: form.address || OFFICE_ADDRESSES[0].value,
    }),
    [form]
  );

  const generatedHtml = useMemo(() => buildOfficialSignatureHtml(resolved), [resolved]);

  const updateField = <K extends keyof SignatureProfile>(key: K, value: SignatureProfile[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const triggerToast = (text: string, kind: 'success' | 'warning' = 'success') => {
    setToastMsg({ kind, text });
    window.setTimeout(() => setToastMsg(null), 2800);
  };

  const copyViaSelectionFallback = (): boolean => {
    if (!previewRef.current) return false;
    const range = document.createRange();
    range.selectNodeContents(previewRef.current);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    const copied = document.execCommand('copy');
    selection?.removeAllRanges();
    return copied;
  };

  const handleCopySignature = async () => {
    setCopying(true);
    try {
      const html = generatedHtml;
      const plainText =
        previewRef.current?.innerText ||
        `${resolved.name}\n${resolved.job}\n${resolved.dept}\n${resolved.company}\n${resolved.address}\n${resolved.contact}\n${resolved.email}`;

      let copied = false;
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        try {
          const item = new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([plainText], { type: 'text/plain' }),
          });
          await navigator.clipboard.write([item]);
          copied = true;
        } catch {
          copied = copyViaSelectionFallback();
        }
      } else {
        copied = copyViaSelectionFallback();
      }

      if (!copied) {
        triggerToast('Copy failed. Please select the preview and copy manually.', 'warning');
        return;
      }

      onSaveProfile(form);
      const selectedBranch =
        OFFICE_ADDRESSES.find((a) => a.value === form.address)?.label || form.address;
      onExported(
        `Copied Email Signature (${resolved.name})`,
        `${resolved.company} · ${selectedBranch}`
      );
      void recordSignatureGenerationDoc({
        fullName: form.fullName.trim() || resolved.name,
        jobTitle: form.jobTitle.trim(),
        department: form.department.trim(),
        contactNumber: form.contactNumber.trim(),
        email: form.email.trim() || resolved.email,
        company: resolved.company,
        address: resolved.address,
        branchLabel: selectedBranch,
        sourceAction: 'copy_signature',
      })
        .then(() => {
          if (analyticsReport) {
            void loadAnalytics();
          }
        })
        .catch(() => {
          // Non-blocking telemetry
        });
      setCopiedRich(true);
      triggerToast('Signature copied! Paste it into Gmail → Settings → Signature.', 'success');
      window.setTimeout(() => setCopiedRich(false), 2200);
    } catch {
      triggerToast('Copy failed. Please select the preview and copy manually.', 'warning');
    } finally {
      setCopying(false);
    }
  };

  const handleReset = () => {
    setForm(DEFAULT_SIGNATURE_PROFILE);
    triggerToast('Form reset to defaults.');
  };

  const handleSaveOnly = () => {
    onSaveProfile(form);
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            Uratex Email Signature Generator
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Official Uratex corporate email signature builder with Data Privacy Act (R.A. 10173) &amp; NPC compliance notice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canViewAnalytics && (
            <div
              role="tablist"
              aria-label="Email signature sections"
              className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 border border-[#dee2e6] dark:border-slate-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'builder'}
                onClick={() => setActiveTab('builder')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all inline-flex items-center gap-1.5 ${
                  activeTab === 'builder'
                    ? 'bg-white dark:bg-slate-900 text-[#24388d] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileSignature className="w-3.5 h-3.5" />
                <span>Signature Builder</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'analytics'}
                onClick={() => setActiveTab('analytics')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all inline-flex items-center gap-1.5 ${
                  activeTab === 'analytics'
                    ? 'bg-white dark:bg-slate-900 text-[#24388d] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Analytics</span>
                {analyticsReport && (
                  <span className="px-1.5 py-0.2 text-[10px] rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                    {analyticsReport.summary.orgUniquePeople}
                  </span>
                )}
              </button>
            </div>
          )}

          {(!canViewAnalytics || activeTab === 'builder') && (
            <button
              type="button"
              onClick={handleSaveOnly}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-[#161b22] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {savedFlag ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Profile</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {canViewAnalytics && activeTab === 'analytics' ? (
        <SignatureAnalyticsPanel
          report={analyticsReport}
          loading={analyticsLoading}
          error={analyticsError}
          onRefresh={() => void loadAnalytics()}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Instructions + User Information (4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Instructions Card */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-[#dee2e6] dark:border-slate-800">
              <h2 className="text-xs font-display font-semibold uppercase tracking-wider text-[#24388d] dark:text-blue-400">
                Instructions
              </h2>
            </div>
            <div className="p-5">
              <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
                <li>Fill out your details below.</li>
                <li>
                  The preview updates <strong className="text-slate-900 dark:text-white">instantly</strong>.
                </li>
                <li>
                  Click <strong className="text-slate-900 dark:text-white">Copy Signature</strong> and paste into Gmail → Settings → Signature.
                </li>
              </ol>
            </div>
          </div>

          {/* User Information Form Card */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-[#dee2e6] dark:border-slate-800">
              <h2 className="text-xs font-display font-semibold uppercase tracking-wider text-[#24388d] dark:text-blue-400">
                User Information
              </h2>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label
                  htmlFor="userName"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Full Name
                </label>
                <input
                  id="userName"
                  type="text"
                  autoComplete="name"
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder={PREVIEW_DEFAULTS.name}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#24388d]"
                />
              </div>

              <div>
                <label
                  htmlFor="userJobTitle"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Job Title
                </label>
                <input
                  id="userJobTitle"
                  type="text"
                  autoComplete="organization-title"
                  value={form.jobTitle}
                  onChange={(e) => updateField('jobTitle', e.target.value)}
                  placeholder={PREVIEW_DEFAULTS.job}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#24388d]"
                />
              </div>

              <div>
                <label
                  htmlFor="userDepartment"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Department
                </label>
                <input
                  id="userDepartment"
                  type="text"
                  value={form.department}
                  onChange={(e) => updateField('department', e.target.value)}
                  placeholder={PREVIEW_DEFAULTS.dept}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#24388d]"
                />
              </div>

              <div>
                <label
                  htmlFor="userContactNumber"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Contact Number
                </label>
                <input
                  id="userContactNumber"
                  type="tel"
                  autoComplete="tel"
                  value={form.contactNumber}
                  onChange={(e) => updateField('contactNumber', e.target.value)}
                  placeholder={PREVIEW_DEFAULTS.contact}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#24388d]"
                />
              </div>

              <div>
                <label
                  htmlFor="userEmail"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Email
                </label>
                <input
                  id="userEmail"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder={PREVIEW_DEFAULTS.email}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#24388d]"
                />
              </div>

              <div>
                <label
                  htmlFor="userCompany"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Company Entity
                </label>
                <select
                  id="userCompany"
                  value={form.company}
                  onChange={(e) => updateField('company', e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#24388d]"
                >
                  {COMPANY_ENTITIES.map((entity) => (
                    <option key={entity} value={entity}>
                      {entity}
                    </option>
                  ))}
                  {!COMPANY_ENTITIES.some((c) => c === form.company) && form.company && (
                    <option value={form.company}>{form.company}</option>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="userAddress"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Office Address
                </label>
                <select
                  id="userAddress"
                  value={form.address}
                  onChange={(e) => updateField('address', e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#24388d]"
                >
                  {OFFICE_ADDRESSES.map((branch) => (
                    <option key={branch.label} value={branch.value}>
                      {branch.label}
                    </option>
                  ))}
                  {!OFFICE_ADDRESSES.some((a) => a.value === form.address) && form.address && (
                    <option value={form.address}>Custom — {form.address}</option>
                  )}
                </select>
              </div>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  disabled={copying}
                  onClick={handleCopySignature}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-[#24388d] hover:bg-[#1a2b70] text-white disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {copiedRich ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied Signature</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copying ? 'Copying…' : 'Copy Signature'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-md border border-[#dee2e6] dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Preview (8 cols) */}
        <div className="lg:col-span-8 space-y-5 lg:sticky lg:top-[76px]">
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-xs font-display font-semibold uppercase tracking-wider text-[#24388d] dark:text-blue-400">
                Live Preview
              </h2>
            </div>

            {toastMsg && (
              <div
                className={`px-5 py-2.5 border-b text-xs font-medium ${
                  toastMsg.kind === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {toastMsg.text}
              </div>
            )}

            {/* White Signature Canvas (mirrors Gmail compose background) */}
            <div className="p-5 bg-slate-50 dark:bg-slate-900/60 overflow-x-auto">
              <div
                ref={previewRef}
                className="bg-white p-5 rounded-md border border-dashed border-slate-300 min-w-[700px] inline-block"
              >
                <table
                  cellPadding={0}
                  cellSpacing={0}
                  border={0}
                  role="presentation"
                  style={{
                    fontFamily: 'Arial, Helvetica, sans-serif',
                    color: '#333333',
                    width: '700px',
                    maxWidth: '700px',
                    borderCollapse: 'collapse',
                  }}
                >
                  <tbody>
                    <tr>
                      <td
                        width={170}
                        style={{
                          width: '170px',
                          padding: '12px 18px 12px 8px',
                          verticalAlign: 'middle',
                          textAlign: 'center',
                        }}
                      >
                        <a
                          href="https://uratex.com.ph/"
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ textDecoration: 'none', border: 0 }}
                        >
                          <img
                            src={ASSETS.logo}
                            alt="Uratex"
                            width={145}
                            referrerPolicy="no-referrer"
                            style={{
                              display: 'block',
                              border: 0,
                              outline: 'none',
                              textDecoration: 'none',
                              width: '145px',
                              maxWidth: '145px',
                              height: 'auto',
                              margin: '0 auto',
                            }}
                          />
                        </a>
                      </td>

                      <td
                        width={2}
                        style={{
                          width: '2px',
                          backgroundColor: '#24388d',
                          fontSize: '1px',
                          lineHeight: '1px',
                          padding: 0,
                        }}
                      >
                        &nbsp;
                      </td>

                      <td style={{ padding: '10px 0 10px 16px', verticalAlign: 'top' }}>
                        <p
                          style={{
                            margin: '0 0 2px 0',
                            fontSize: '22px',
                            lineHeight: 1.25,
                            fontWeight: 700,
                            color: '#24388d',
                            fontFamily: 'Arial, Helvetica, sans-serif',
                          }}
                        >
                          {resolved.name}
                        </p>
                        <p
                          style={{
                            margin: '0 0 1px 0',
                            fontSize: '14px',
                            lineHeight: 1.3,
                            fontWeight: 'bold',
                            color: '#111111',
                            fontFamily: 'Arial, Helvetica, sans-serif',
                          }}
                        >
                          {resolved.job}
                        </p>
                        <p
                          style={{
                            margin: '0 0 12px 0',
                            fontSize: '13px',
                            lineHeight: 1.3,
                            color: '#666666',
                            fontFamily: 'Arial, Helvetica, sans-serif',
                          }}
                        >
                          {resolved.dept}
                        </p>

                        <table
                          cellPadding={0}
                          cellSpacing={0}
                          border={0}
                          role="presentation"
                          style={{ borderCollapse: 'collapse' }}
                        >
                          <tbody>
                            <tr>
                              <td
                                width={16}
                                valign="top"
                                style={{ padding: '0 8px 0 0', verticalAlign: 'top' }}
                              >
                                <img
                                  src={ASSETS.locationIcon}
                                  width={10}
                                  height={12}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  style={{ display: 'block', border: 0, width: '10px', height: '12px' }}
                                />
                              </td>
                              <td style={{ padding: 0, verticalAlign: 'top' }}>
                                <p
                                  style={{
                                    margin: '0 0 1px 0',
                                    fontSize: '12px',
                                    lineHeight: 1.35,
                                    fontWeight: 'bold',
                                    color: '#24388d',
                                    textTransform: 'uppercase',
                                    fontFamily: 'Arial, Helvetica, sans-serif',
                                  }}
                                >
                                  {resolved.company}
                                </p>
                                <p
                                  style={{
                                    margin: 0,
                                    fontSize: '11px',
                                    lineHeight: 1.4,
                                    color: '#555555',
                                    fontFamily: 'Arial, Helvetica, sans-serif',
                                  }}
                                >
                                  {resolved.address}
                                </p>
                              </td>
                            </tr>
                            <tr>
                              <td
                                width={16}
                                valign="middle"
                                style={{ padding: '6px 8px 0 0', verticalAlign: 'middle' }}
                              >
                                <img
                                  src={ASSETS.phoneIcon}
                                  width={10}
                                  height={10}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  style={{ display: 'block', border: 0, width: '10px', height: '10px' }}
                                />
                              </td>
                              <td style={{ padding: '6px 0 0 0', verticalAlign: 'middle' }}>
                                <p
                                  style={{
                                    margin: 0,
                                    fontSize: '12px',
                                    lineHeight: 1.3,
                                    color: '#333333',
                                    fontFamily: 'Arial, Helvetica, sans-serif',
                                  }}
                                >
                                  {resolved.contact}
                                </p>
                              </td>
                            </tr>
                            <tr>
                              <td
                                width={16}
                                valign="middle"
                                style={{ padding: '5px 8px 0 0', verticalAlign: 'middle' }}
                              >
                                <img
                                  src={ASSETS.emailIcon}
                                  width={10}
                                  height={10}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  style={{ display: 'block', border: 0, width: '10px', height: '10px' }}
                                />
                              </td>
                              <td style={{ padding: '5px 0 0 0', verticalAlign: 'middle' }}>
                                <p
                                  style={{
                                    margin: 0,
                                    fontSize: '12px',
                                    lineHeight: 1.3,
                                    fontFamily: 'Arial, Helvetica, sans-serif',
                                  }}
                                >
                                  <a
                                    href={`mailto:${resolved.email}`}
                                    style={{ color: '#24388d', textDecoration: 'none' }}
                                  >
                                    {resolved.email}
                                  </a>
                                </p>
                              </td>
                            </tr>
                            <tr>
                              <td
                                width={16}
                                valign="middle"
                                style={{ padding: '5px 8px 0 0', verticalAlign: 'middle' }}
                              >
                                <img
                                  src={ASSETS.globeIcon}
                                  width={10}
                                  height={10}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  style={{ display: 'block', border: 0, width: '10px', height: '10px' }}
                                />
                              </td>
                              <td style={{ padding: '5px 0 0 0', verticalAlign: 'middle' }}>
                                <p
                                  style={{
                                    margin: 0,
                                    fontSize: '12px',
                                    lineHeight: 1.3,
                                    fontFamily: 'Arial, Helvetica, sans-serif',
                                  }}
                                >
                                  <a
                                    href="https://uratex.com.ph"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ color: '#24388d', textDecoration: 'none' }}
                                  >
                                    uratex.com.ph
                                  </a>
                                </p>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Confidentiality Notice */}
                <div
                  style={{
                    marginTop: '18px',
                    borderTop: '1px solid #eeeeee',
                    paddingTop: '12px',
                    width: '700px',
                    maxWidth: '700px',
                  }}
                >
                  <table
                    cellPadding={0}
                    cellSpacing={0}
                    border={0}
                    role="presentation"
                    style={{ width: '100%', borderCollapse: 'collapse' }}
                  >
                    <tbody>
                      <tr>
                        <td
                          width={50}
                          valign="top"
                          style={{ width: '50px', paddingRight: '12px', verticalAlign: 'top' }}
                        >
                          <img
                            src={ASSETS.npcSeal}
                            width={45}
                            alt="NPC Seal"
                            referrerPolicy="no-referrer"
                            style={{ display: 'block', border: 0, width: '45px', height: 'auto' }}
                          />
                        </td>
                        <td valign="top" style={{ verticalAlign: 'top' }}>
                          <p
                            style={{
                              margin: 0,
                              fontSize: '10px',
                              lineHeight: 1.5,
                              color: '#777777',
                              textAlign: 'justify',
                              fontStyle: 'italic',
                              fontFamily: 'Arial, Helvetica, sans-serif',
                            }}
                          >
                            <strong>CONFIDENTIALITY NOTICE:</strong> This communication and any attachments are intended exclusively for the addressee(s) and may contain information that is legally privileged, confidential, or otherwise exempt from disclosure. If you are not the intended recipient, any dissemination, distribution, or copying of this transmission is strictly prohibited.
                          </p>
                          <p
                            style={{
                              margin: '8px 0 0 0',
                              fontSize: '10px',
                              lineHeight: 1.5,
                              color: '#777777',
                              textAlign: 'justify',
                              fontFamily: 'Arial, Helvetica, sans-serif',
                            }}
                          >
                            Our organization strictly adheres to the provisions of the{' '}
                            <strong>Data Privacy Act of 2012 (R.A. 10173)</strong> and is officially registered with the{' '}
                            <strong>National Privacy Commission (NPC)</strong> of the Philippines.
                          </p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Bottom accent bar */}
                <table
                  cellPadding={0}
                  cellSpacing={0}
                  border={0}
                  role="presentation"
                  style={{
                    width: '700px',
                    maxWidth: '700px',
                    marginTop: '14px',
                    borderCollapse: 'collapse',
                  }}
                >
                  <tbody>
                    <tr>
                      <td
                        style={{
                          backgroundColor: '#24388d',
                          height: '10px',
                          fontSize: '1px',
                          lineHeight: '1px',
                        }}
                      >
                        &nbsp;
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
