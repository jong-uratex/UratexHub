import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Download,
  Copy,
  Check,
  BookmarkPlus,
  Trash2,
  QrCode,
  UserSquare2,
  Mail,
  Link as LinkIcon,
  FileText,
  Tag,
  RotateCcw,
  AlertCircle,
  Link2,
  BarChart3,
  ScanLine,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import {
  EmployeeProfile,
  QrPayloadType,
  QrScanEvent,
  SavedQrItem,
  ShortenedLinkItem,
  ShortLinkClickEvent,
} from '../types/suite';
import { QrAnalyticsModal } from '../components/QrAnalyticsModal';
import { QrAnalyticsPanel } from '../components/QrAnalyticsPanel';
import { getOfficialLogoDataUrl, OFFICIAL_LOGO_ASPECT } from '../utils/uratexLogoSvg';
import type {
  CreateShortLinkPayload,
  CreateShortLinkResponse,
} from '../services/suiteApiService';
import {
  buildUtmCampaignUrl,
  EMPTY_UTM_PARAMS,
  parseUtmFromUrl,
  UTM_CHANNEL_PRESETS,
  UtmParams,
} from '../utils/utmBuilder';

let cachedQrLogoImagePromise: Promise<HTMLImageElement> | null = null;

function loadOfficialQrLogoImage(): Promise<HTMLImageElement> {
  if (!cachedQrLogoImagePromise) {
    cachedQrLogoImagePromise = getOfficialLogoDataUrl().then(
      (dataUrl) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Failed to decode Uratex logo image.'));
          img.src = dataUrl;
        })
    );
  }
  return cachedQrLogoImagePromise;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface QrGeneratorViewProps {
  initialUrl?: string;
  employeeProfile?: EmployeeProfile;
  history: SavedQrItem[];
  shortLinks?: ShortenedLinkItem[];
  onSaveHistory: (item: SavedQrItem) => void;
  onDeleteHistory: (id: string) => void;
  onCreateShortLink?: (payload: CreateShortLinkPayload) => Promise<CreateShortLinkResponse>;
  onFetchQrScans?: (presetId: string) => Promise<QrScanEvent[]>;
  onFetchLinkEvents?: (linkId: string) => Promise<ShortLinkClickEvent[]>;
  onRecordQrScan?: (preset: SavedQrItem, channel?: string) => Promise<QrScanEvent | null>;
  onLinkQrShortUrl?: (presetId: string, shortUrl: string, shortLinkId?: string) => Promise<void>;
  onShortenUrl?: (url: string, title?: string) => void;
  onExported: (action: string, detail: string) => void;
}

const COLOR_PRESETS = [
  { name: 'Uratex Blue', fg: '#0054A6', bg: '#FFFFFF' },
  { name: 'Deep Navy', fg: '#002B5C', bg: '#FFFFFF' },
  { name: 'Classic Black', fg: '#0F172A', bg: '#FFFFFF' },
  { name: 'Reversed White', fg: '#FFFFFF', bg: '#0054A6' },
];

export const QrGeneratorView: React.FC<QrGeneratorViewProps> = ({
  initialUrl,
  employeeProfile,
  history,
  shortLinks = [],
  onSaveHistory,
  onDeleteHistory,
  onCreateShortLink,
  onFetchQrScans,
  onFetchLinkEvents,
  onRecordQrScan,
  onLinkQrShortUrl,
  onShortenUrl,
  onExported,
}) => {
  const [activeTab, setActiveTab] = useState<'studio' | 'analytics'>('studio');
  const [analyticsScopeId, setAnalyticsScopeId] = useState<string | 'all'>('all');
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
  const [payloadType, setPayloadType] = useState<QrPayloadType>('url');

  // URL / UTM Campaign / Text state
  const [urlValue, setUrlValue] = useState(initialUrl || 'https://www.uratex.com.ph');
  const [utmEnabled, setUtmEnabled] = useState(false);
  const [utmParams, setUtmParams] = useState<UtmParams>(EMPTY_UTM_PARAMS);
  const [utmNormalize, setUtmNormalize] = useState(false);
  const [copiedCampaignUrl, setCopiedCampaignUrl] = useState(false);
  const [shorteningTrackable, setShorteningTrackable] = useState(false);
  const [trackableNotice, setTrackableNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [textValue, setTextValue] = useState('URATEX-ASSET-2026-0041 · Muntinlupa Plant');

  // vCard state (synced from Employee Profile)
  const [vcardName, setVcardName] = useState(employeeProfile?.fullName || '');
  const [vcardTitle, setVcardTitle] = useState(employeeProfile?.jobTitle || '');
  const [vcardOrg, setVcardOrg] = useState(employeeProfile?.company || 'Uratex Philippines');
  const [vcardPhone, setVcardPhone] = useState(
    employeeProfile?.mobilePhone || employeeProfile?.workPhone || ''
  );
  const [vcardEmail, setVcardEmail] = useState(employeeProfile?.email || '');
  const [vcardWebsite, setVcardWebsite] = useState(
    employeeProfile?.website || 'https://www.uratex.com.ph'
  );

  // Email state
  const [emailTo, setEmailTo] = useState('inquiry@uratex.com.ph');
  const [emailSubject, setEmailSubject] = useState('Uratex Product Inquiry');
  const [emailBody, setEmailBody] = useState('Hello Uratex Team, I would like to inquire about...');

  // Visual options
  const [label, setLabel] = useState('Uratex Official Website');
  const [captionText, setCaptionText] = useState('');
  const [fgColor, setFgColor] = useState('#0054A6');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [errorLevel, setErrorLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [exportSize, setExportSize] = useState<512 | 1024 | 2048>(1024);
  const [margin, setMargin] = useState(2);
  const [includeLogo, setIncludeLogo] = useState(true);

  const [copiedImage, setCopiedImage] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [testScanNotice, setTestScanNotice] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (initialUrl) {
      setActiveTab('studio');
      setPayloadType('url');
      const parsed = parseUtmFromUrl(initialUrl);
      setUrlValue(parsed.baseUrl || initialUrl);
      setUtmParams(parsed.params);
      setUtmEnabled(parsed.hasUtm);
      setLabel('Shortened Link QR');
    }
  }, [initialUrl]);

  useEffect(() => {
    if (!employeeProfile) return;
    setVcardName(employeeProfile.fullName || '');
    setVcardTitle(employeeProfile.jobTitle || '');
    setVcardOrg(employeeProfile.company || 'Uratex Philippines');
    setVcardPhone(employeeProfile.mobilePhone || employeeProfile.workPhone || '');
    setVcardEmail(employeeProfile.email || '');
    setVcardWebsite(employeeProfile.website || 'https://www.uratex.com.ph');
  }, [employeeProfile]);

  const effectiveErrorLevel = includeLogo ? 'H' : errorLevel;

  const utmResult = useMemo(
    () => buildUtmCampaignUrl(urlValue, utmParams, utmNormalize),
    [urlValue, utmParams, utmNormalize]
  );

  const composedPayload = useMemo(() => {
    switch (payloadType) {
      case 'url':
        return utmEnabled ? utmResult.url : urlValue.trim() || 'https://www.uratex.com.ph';
      case 'text':
        return textValue.trim() || 'Uratex Philippines';
      case 'vcard':
        return [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:${vcardName}`,
          `ORG:${vcardOrg}`,
          `TITLE:${vcardTitle}`,
          `TEL;TYPE=CELL:${vcardPhone}`,
          `EMAIL:${vcardEmail}`,
          `URL:${vcardWebsite}`,
          'END:VCARD',
        ].join('\n');
      case 'email':
        return `mailto:${encodeURIComponent(emailTo)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;
      default:
        return urlValue.trim() || 'https://www.uratex.com.ph';
    }
  }, [
    payloadType,
    utmEnabled,
    utmResult.url,
    urlValue,
    textValue,
    vcardName,
    vcardOrg,
    vcardTitle,
    vcardPhone,
    vcardEmail,
    vcardWebsite,
    emailTo,
    emailSubject,
    emailBody,
  ]);

  const drawQrToCanvas = async (
    canvas: HTMLCanvasElement,
    size: number,
    withCaption: boolean
  ) => {
    const captionHeight = withCaption && captionText.trim() ? Math.round(size * 0.11) : 0;
    const totalHeight = size + captionHeight;
    canvas.width = size;
    canvas.height = totalHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, totalHeight);

    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, composedPayload, {
      width: size,
      margin,
      errorCorrectionLevel: effectiveErrorLevel,
      color: {
        dark: fgColor,
        light: bgColor,
      },
    });

    ctx.drawImage(qrCanvas, 0, 0, size, size);

    if (includeLogo) {
      try {
        const logoImg = await loadOfficialQrLogoImage();
        const aspect =
          logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0
            ? logoImg.naturalHeight / logoImg.naturalWidth
            : OFFICIAL_LOGO_ASPECT;
        const logoW = Math.round(size * 0.3);
        const logoH = Math.round(logoW * aspect);
        const centerX = size / 2;
        const centerY = size / 2;
        const pad = Math.max(3, Math.round(size * 0.014));

        // Draw crisp oval backing pad so QR modules stay clear of the logo perimeter
        ctx.save();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, logoW / 2 + pad, logoH / 2 + pad, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(logoImg, centerX - logoW / 2, centerY - logoH / 2, logoW, logoH);
        ctx.restore();
      } catch {
        // Keep QR code scannable even if logo asset fails to decode
      }
    }

    if (captionHeight > 0) {
      ctx.fillStyle = fgColor;
      ctx.font = `600 ${Math.round(size * 0.042)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(captionText.trim(), size / 2, size + captionHeight / 2 - size * 0.01, size * 0.88);
    }
  };

  useEffect(() => {
    let active = true;
    const renderPreview = async () => {
      if (!canvasRef.current) return;
      try {
        setRenderError(null);
        await drawQrToCanvas(canvasRef.current, 320, Boolean(captionText.trim()));
      } catch {
        if (active) {
          setRenderError('Input content exceeds QR capacity. Shorten text or lower error correction.');
        }
      }
    };
    renderPreview();
    return () => {
      active = false;
    };
  }, [composedPayload, fgColor, bgColor, effectiveErrorLevel, margin, includeLogo, captionText]);

  const handleDownloadPng = async () => {
    const offscreen = document.createElement('canvas');
    await drawQrToCanvas(offscreen, exportSize, Boolean(captionText.trim()));
    const link = document.createElement('a');
    const safeSlug = (label || 'uratex-qr').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeSlug}-${exportSize}px.png`;
    link.href = offscreen.toDataURL('image/png');
    link.click();
    const payloadLabel =
      payloadType === 'url' && utmEnabled && utmResult.hasAnyUtm
        ? 'URL + UTM'
        : payloadType.toUpperCase();
    onExported(`Generated ${label || 'QR Code'}`, `${payloadLabel} payload · ${exportSize}px PNG`);
  };

  const handleDownloadSvg = async () => {
    let svgString = await QRCode.toString(composedPayload, {
      type: 'svg',
      margin,
      errorCorrectionLevel: effectiveErrorLevel,
      color: {
        dark: fgColor,
        light: bgColor,
      },
    });

    if (includeLogo) {
      try {
        const logoDataUrl = await getOfficialLogoDataUrl();
        const viewBoxMatch = svgString.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
        if (viewBoxMatch) {
          const vbSize = Number(viewBoxMatch[1]);
          const logoW = vbSize * 0.3;
          const logoH = logoW * OFFICIAL_LOGO_ASPECT;
          const cx = vbSize / 2;
          const cy = vbSize / 2;
          const pad = vbSize * 0.014;
          const logoX = cx - logoW / 2;
          const logoY = cy - logoH / 2;
          const logoOverlay = `
            <ellipse cx="${cx}" cy="${cy}" rx="${logoW / 2 + pad}" ry="${logoH / 2 + pad}" fill="#FFFFFF" />
            <image href="${logoDataUrl}" x="${logoX}" y="${logoY}" width="${logoW}" height="${logoH}" preserveAspectRatio="xMidYMid meet" style="image-rendering:auto" />
          `;
          svgString = svgString.replace('</svg>', `${logoOverlay}</svg>`);
        } else {
          const logoW = 30;
          const logoH = logoW * OFFICIAL_LOGO_ASPECT;
          const logoOverlay = `
            <ellipse cx="50%" cy="50%" rx="16.4%" ry="${(logoH / 2 + 1.4).toFixed(2)}%" fill="#FFFFFF" />
            <image href="${logoDataUrl}" x="${(50 - logoW / 2).toFixed(2)}%" y="${(50 - logoH / 2).toFixed(2)}%" width="${logoW}%" height="${logoH.toFixed(2)}%" preserveAspectRatio="xMidYMid meet" style="image-rendering:auto" />
          `;
          svgString = svgString.replace('</svg>', `${logoOverlay}</svg>`);
        }
      } catch {
        // Export SVG without logo overlay if asset fetch fails
      }
    }

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = (label || 'uratex-qr').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeSlug}.svg`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
    const payloadLabel =
      payloadType === 'url' && utmEnabled && utmResult.hasAnyUtm
        ? 'URL + UTM'
        : payloadType.toUpperCase();
    onExported(`Generated ${label || 'QR Code'}`, `${payloadLabel} payload · Vector SVG`);
  };

  const handleCopyImage = async () => {
    if (!canvasRef.current) return;
    const offscreen = document.createElement('canvas');
    await drawQrToCanvas(offscreen, 1024, Boolean(captionText.trim()));
    offscreen.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedImage(true);
        setTimeout(() => setCopiedImage(false), 1800);
      } catch {
        // Fallback: copy payload string
        await navigator.clipboard.writeText(composedPayload);
        setCopiedImage(true);
        setTimeout(() => setCopiedImage(false), 1800);
      }
    });
  };

  const matchedShortLink = useMemo(() => {
    if (payloadType !== 'url') return undefined;
    return shortLinks.find(
      (link) => link.shortUrl === composedPayload || link.originalUrl === composedPayload
    );
  }, [payloadType, shortLinks, composedPayload]);

  const activeMatchingPreset = useMemo(() => {
    return history.find(
      (item) => item.payload === composedPayload && item.type === payloadType
    );
  }, [history, composedPayload, payloadType]);

  const totalAggregateScans = useMemo(() => {
    return history.reduce((sum, item) => {
      const linked = shortLinks.find(
        (l) =>
          l.id === item.shortLinkId ||
          l.shortUrl === item.shortUrl ||
          l.shortUrl === item.payload ||
          l.originalUrl === item.payload
      );
      return sum + Math.max(item.scans || 0, linked?.clicks || 0);
    }, 0);
  }, [history, shortLinks]);

  const createShortUrlForTarget = async (
    targetUrl: string,
    linkTitle: string
  ): Promise<ShortenedLinkItem> => {
    if (!isSafeHttpUrl(targetUrl)) {
      throw new Error('Enter a valid http:// or https:// destination URL before shortening.');
    }

    const existing = shortLinks.find(
      (l) => l.shortUrl === targetUrl || l.originalUrl === targetUrl
    );
    if (existing) {
      return existing;
    }

    if (!onCreateShortLink) {
      throw new Error('Short link service is unavailable right now.');
    }

    const result = await onCreateShortLink({
      url: targetUrl,
      title: linkTitle.trim() || 'Uratex QR Campaign',
      provider: 'native',
    });
    return result.link;
  };

  const handleMakeTrackableInStudio = async () => {
    setTrackableNotice(null);
    setShorteningTrackable(true);
    try {
      const targetUrl = composedPayload;
      const created = await createShortUrlForTarget(targetUrl, label);
      setUrlValue(created.shortUrl);
      setUtmEnabled(false);
      setTrackableNotice({
        type: 'success',
        message: `QR now encodes trackable link ${created.shortUrl}`,
      });
    } catch (err) {
      setTrackableNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to create trackable short link.',
      });
    } finally {
      setShorteningTrackable(false);
    }
  };

  const handleShortenPresetForAnalytics = async (preset: SavedQrItem) => {
    const created = await createShortUrlForTarget(preset.payload, preset.label);
    await onLinkQrShortUrl?.(preset.id, created.shortUrl, created.id);
  };

  const handleSavePreset = () => {
    const parsedUtm = payloadType === 'url' ? parseUtmFromUrl(composedPayload) : null;
    const utmSourceVal = utmEnabled
      ? utmParams.utmSource.trim()
      : parsedUtm?.params.utmSource.trim();
    const utmMediumVal = utmEnabled
      ? utmParams.utmMedium.trim()
      : parsedUtm?.params.utmMedium.trim();
    const utmCampaignVal = utmEnabled
      ? utmParams.utmCampaign.trim()
      : parsedUtm?.params.utmCampaign.trim();

    const newItem: SavedQrItem = {
      id: `qr-${Date.now()}`,
      label: label.trim() || `${payloadType.toUpperCase()} QR`,
      type: payloadType,
      payload: composedPayload,
      fgColor,
      bgColor,
      includeLogo,
      createdAt: new Date().toISOString(),
      scans: 0,
      ...(matchedShortLink
        ? {
            shortUrl: matchedShortLink.shortUrl,
            shortLinkId: matchedShortLink.id,
          }
        : {}),
      ...(utmSourceVal ? { utmSource: utmSourceVal } : {}),
      ...(utmMediumVal ? { utmMedium: utmMediumVal } : {}),
      ...(utmCampaignVal ? { utmCampaign: utmCampaignVal } : {}),
    };
    onSaveHistory(newItem);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleLoadPreset = (item: SavedQrItem) => {
    setLabel(item.label);
    setFgColor(item.fgColor);
    setBgColor(item.bgColor);
    setIncludeLogo(item.includeLogo);
    setTrackableNotice(null);
    if (item.type === 'url') {
      setPayloadType('url');
      const parsed = parseUtmFromUrl(item.payload);
      setUrlValue(parsed.baseUrl || item.payload);
      setUtmParams(parsed.params);
      setUtmEnabled(parsed.hasUtm);
    } else {
      setPayloadType('text');
      setTextValue(item.payload);
    }
    setActiveTab('studio');
  };

  const handleTestScanFromPreview = async () => {
    if (!activeMatchingPreset || !onRecordQrScan) return;
    await onRecordQrScan(activeMatchingPreset, 'studio_preview');
    setTestScanNotice(true);
    setTimeout(() => setTestScanNotice(false), 1800);
    if (isSafeHttpUrl(activeMatchingPreset.shortUrl || activeMatchingPreset.payload)) {
      window.open(
        activeMatchingPreset.shortUrl || activeMatchingPreset.payload,
        '_blank',
        'noopener,noreferrer'
      );
    }
  };

  const handleOpenPresetAnalytics = (presetId: string | 'all') => {
    setAnalyticsScopeId(presetId);
    setAnalyticsModalOpen(true);
  };

  const handleCopyCampaignUrl = async () => {
    try {
      await navigator.clipboard.writeText(utmResult.url);
      setCopiedCampaignUrl(true);
      setTimeout(() => setCopiedCampaignUrl(false), 1800);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const handleResetUtmFields = () => {
    setUtmParams(EMPTY_UTM_PARAMS);
  };

  const updateUtmField = (field: keyof UtmParams, value: string) => {
    setUtmParams((prev) => ({ ...prev, [field]: value }));
  };

  const payloadTabs: { id: QrPayloadType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'url', label: 'URL', icon: LinkIcon },
    { id: 'text', label: 'Text', icon: FileText },
    { id: 'vcard', label: 'vCard', icon: UserSquare2 },
    { id: 'email', label: 'Email', icon: Mail },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            QR Code Generator
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Create branded QR codes, tag UTM campaigns, and track Bitly-style scan performance.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="QR workspace mode"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'studio'}
            onClick={() => setActiveTab('studio')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'studio'
                ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>QR Studio</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'analytics'}
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'analytics'
                ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>QR Analytics</span>
            <span className="font-mono tabular-nums text-[11px] opacity-80">
              ({totalAggregateScans.toLocaleString()})
            </span>
          </button>
        </div>
      </div>

      {activeTab === 'analytics' && onFetchQrScans && onFetchLinkEvents && onRecordQrScan ? (
        <QrAnalyticsPanel
          presets={history}
          shortLinks={shortLinks}
          selectedPresetId={analyticsScopeId}
          onSelectPresetId={setAnalyticsScopeId}
          onFetchPresetScans={onFetchQrScans}
          onFetchLinkEvents={onFetchLinkEvents}
          onRecordScan={onRecordQrScan}
          onOpenStudio={() => setActiveTab('studio')}
          onLoadPresetInStudio={handleLoadPreset}
          onShortenPresetUrl={onCreateShortLink ? handleShortenPresetForAnalytics : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Payload & Appearance Controls */}
        <div className="lg:col-span-7 space-y-6">
          {/* Payload Card */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                1. QR Payload Content
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md overflow-x-auto">
                {payloadTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = payloadType === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPayloadType(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Preset Name / Internal Label
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g., Showroom Mattress Catalog"
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                />
              </div>

              {payloadType === 'url' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="qr-website-url"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {utmEnabled ? 'Website URL *' : 'Destination URL'}
                    </label>
                    <div
                      role="group"
                      aria-label="URL builder mode"
                      className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md"
                    >
                      <button
                        type="button"
                        onClick={() => setUtmEnabled(false)}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          !utmEnabled
                            ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Direct URL
                      </button>
                      <button
                        type="button"
                        onClick={() => setUtmEnabled(true)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          utmEnabled
                            ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Tag className="w-3 h-3" />
                        <span>UTM Campaign Builder</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="qr-website-url"
                        type="url"
                        value={urlValue}
                        onChange={(e) => {
                          setUrlValue(e.target.value);
                          setTrackableNotice(null);
                        }}
                        placeholder="https://www.uratex.com.ph/..."
                        className="flex-1 px-3 py-2 text-sm font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                      />
                      {onCreateShortLink && (
                        <button
                          type="button"
                          onClick={handleMakeTrackableInStudio}
                          disabled={shorteningTrackable || !isSafeHttpUrl(composedPayload)}
                          title="Create a tracked /s/ short link so scans are logged across real devices and locations"
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          {shorteningTrackable ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Link2 className="w-3.5 h-3.5 text-[#0054A6] dark:text-blue-400" />
                          )}
                          <span>{matchedShortLink ? 'Tracked Short Link' : 'Track via Short Link'}</span>
                        </button>
                      )}
                    </div>
                    {utmEnabled && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        The full website URL (for example, https://www.uratex.com.ph/sleep-fair).
                      </p>
                    )}
                    {trackableNotice && (
                      <p
                        className={`mt-1.5 text-xs ${
                          trackableNotice.type === 'success'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {trackableNotice.message}
                      </p>
                    )}
                  </div>

                  {utmEnabled && (
                    <div className="pt-4 border-t border-[#dee2e6] dark:border-slate-800 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                            Campaign Parameters (Google Analytics UTM)
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Tag printed flyers, showroom standees, or ads to track scans in Google Analytics.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleResetUtmFields}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Clear UTM Fields</span>
                        </button>
                      </div>

                      {/* Quick Uratex Channel Presets */}
                      <div>
                        <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                          Quick Channel Presets
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {UTM_CHANNEL_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                setUtmParams((prev) => ({
                                  ...prev,
                                  ...preset.params,
                                }))
                              }
                              className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* GA4 Campaign URL Builder Input Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Campaign ID <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">(utm_id)</span>
                          </label>
                          <input
                            type="text"
                            value={utmParams.utmId}
                            onChange={(e) => updateUtmField('utmId', e.target.value)}
                            placeholder="e.g., urx.2026.q2"
                            className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Used to identify which ads campaign this referral references.
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Campaign Source * <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">(utm_source)</span>
                          </label>
                          <input
                            type="text"
                            value={utmParams.utmSource}
                            onChange={(e) => updateUtmField('utmSource', e.target.value)}
                            placeholder="e.g., google, showroom, newsletter"
                            className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            The referrer (e.g. google, showroom, brochure, facebook).
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Campaign Medium * <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">(utm_medium)</span>
                          </label>
                          <input
                            type="text"
                            value={utmParams.utmMedium}
                            onChange={(e) => updateUtmField('utmMedium', e.target.value)}
                            placeholder="e.g., qr_code, cpc, print, email"
                            className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Marketing medium (e.g. qr_code, cpc, banner, print, email).
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Campaign Name * <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">(utm_campaign)</span>
                          </label>
                          <input
                            type="text"
                            value={utmParams.utmCampaign}
                            onChange={(e) => updateUtmField('utmCampaign', e.target.value)}
                            placeholder="e.g., sleep_fair_2026"
                            className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Product, promo code, or slogan (e.g. spring_sale).
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Campaign Term <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">(utm_term)</span>
                          </label>
                          <input
                            type="text"
                            value={utmParams.utmTerm}
                            onChange={(e) => updateUtmField('utmTerm', e.target.value)}
                            placeholder="e.g., orthopedic_mattress"
                            className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Identify the paid keywords or product focus.
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Campaign Content <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">(utm_content)</span>
                          </label>
                          <input
                            type="text"
                            value={utmParams.utmContent}
                            onChange={(e) => updateUtmField('utmContent', e.target.value)}
                            placeholder="e.g., entrance_standee_a"
                            className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Use to differentiate ads, links, or QR placements.
                          </p>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={utmNormalize}
                          onChange={(e) => setUtmNormalize(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 text-[#0054A6] focus:ring-[#0054A6]"
                        />
                        <span>Auto-format values (lowercase and replace spaces with underscores)</span>
                      </label>

                      {/* Generated Campaign URL Preview & Actions */}
                      <div className="pt-3 border-t border-[#dee2e6] dark:border-slate-800 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            Generated Campaign URL
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleCopyCampaignUrl}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                            >
                              {copiedCampaignUrl ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>Copied URL</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy Campaign URL</span>
                                </>
                              )}
                            </button>
                            {onShortenUrl && (
                              <button
                                type="button"
                                onClick={() => onShortenUrl(utmResult.url, label)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 transition-colors whitespace-nowrap shrink-0"
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                <span>Shorten URL</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="px-3 py-2.5 rounded-md border border-[#dee2e6] dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 font-mono text-xs text-slate-800 dark:text-slate-200 break-all select-all">
                          {utmResult.url}
                        </div>

                        {!utmResult.isValidBaseUrl ? (
                          <div className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Enter a valid Website URL starting with http:// or https://.</span>
                          </div>
                        ) : utmResult.missingRecommended.length > 0 ? (
                          <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Recommended for Google Analytics attribution:{' '}
                              <span className="font-mono">{utmResult.missingRecommended.join(', ')}</span>
                            </span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {payloadType === 'text' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Plain Text / Asset Tag Content
                  </label>
                  <textarea
                    rows={3}
                    value={textValue}
                    onChange={(e) => setTextValue(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                  />
                </div>
              )}

              {payloadType === 'vcard' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={vcardName}
                      onChange={(e) => setVcardName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Job Title
                    </label>
                    <input
                      type="text"
                      value={vcardTitle}
                      onChange={(e) => setVcardTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Work Email
                    </label>
                    <input
                      type="email"
                      value={vcardEmail}
                      onChange={(e) => setVcardEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Mobile Number
                    </label>
                    <input
                      type="text"
                      value={vcardPhone}
                      onChange={(e) => setVcardPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Company
                    </label>
                    <input
                      type="text"
                      value={vcardOrg}
                      onChange={(e) => setVcardOrg(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Website
                    </label>
                    <input
                      type="url"
                      value={vcardWebsite}
                      onChange={(e) => setVcardWebsite(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                </div>
              )}

              {payloadType === 'email' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Recipient Email
                    </label>
                    <input
                      type="email"
                      value={emailTo}
                      onChange={(e) => setEmailTo(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Subject Line
                    </label>
                    <input
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Message Body
                    </label>
                    <textarea
                      rows={2}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Styling & Export Settings Card */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                2. Branding & Print Options
              </h2>
            </div>

            <div className="p-5 space-y-5">
              {/* Presets */}
              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Uratex Color Presets
                </div>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setFgColor(preset.fg);
                        setBgColor(preset.bg);
                      }}
                      className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-slate-300 dark:border-slate-600 shrink-0"
                        style={{ backgroundColor: preset.fg }}
                      />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Pickers + Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Foreground Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={fgColor}
                      onChange={(e) => setFgColor(e.target.value)}
                      className="w-9 h-9 rounded border border-[#dee2e6] dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={fgColor}
                      onChange={(e) => setFgColor(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono uppercase rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Background Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-9 h-9 rounded border border-[#dee2e6] dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono uppercase rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    PNG Export Resolution
                  </label>
                  <select
                    value={exportSize}
                    onChange={(e) => setExportSize(Number(e.target.value) as 512 | 1024 | 2048)}
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value={512}>512 × 512 px (Web)</option>
                    <option value={1024}>1024 × 1024 px (Standard)</option>
                    <option value={2048}>2048 × 2048 px (Print HQ)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Error Correction Level {includeLogo ? '(Locked to High for Logo)' : ''}
                  </label>
                  <select
                    disabled={includeLogo}
                    value={effectiveErrorLevel}
                    onChange={(e) => setErrorLevel(e.target.value as 'L' | 'M' | 'Q' | 'H')}
                    className="w-full px-3 py-2 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-60"
                  >
                    <option value="L">L — Low (7% recovery)</option>
                    <option value="M">M — Medium (15% recovery)</option>
                    <option value="Q">Q — Quartile (25% recovery)</option>
                    <option value="H">H — High (30% recovery)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Quiet Zone Margin ({margin} modules)
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    value={margin}
                    onChange={(e) => setMargin(Number(e.target.value))}
                    className="w-full accent-[#0054A6] mt-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeLogo}
                    onChange={(e) => setIncludeLogo(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#0054A6] focus:ring-[#0054A6]"
                  />
                  <span>Embed Uratex center logo</span>
                </label>

                <div>
                  <input
                    type="text"
                    value={captionText}
                    onChange={(e) => setCaptionText(e.target.value)}
                    placeholder="Optional bottom print caption (e.g., SCAN FOR CATALOG)"
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Preview & Export Actions */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-[76px]">
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#0054A6] dark:text-blue-400" />
                <span>Live Preview</span>
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {exportSize}px · ECC {effectiveErrorLevel}
              </span>
            </div>

            <div className="p-6 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900/50 border-b border-[#dee2e6] dark:border-slate-800">
              {renderError ? (
                <div className="p-6 text-center text-xs text-red-600 dark:text-red-400">
                  {renderError}
                </div>
              ) : (
                <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-[#dee2e6] dark:border-slate-700 shadow-xs">
                  <canvas ref={canvasRef} className="max-w-[260px] h-auto block rounded" />
                </div>
              )}
              <div className="mt-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 max-w-full truncate px-2">
                {composedPayload}
              </div>
            </div>

            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PNG</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download SVG</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyImage}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  {copiedImage ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Image</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  {savedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                  <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save Preset</span>
                    </>
                  )}
                </button>
              </div>

              {activeMatchingPreset && onRecordQrScan && (
                <div className="pt-2 border-t border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleTestScanFromPreview}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0054A6] dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    {testScanNotice ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-emerald-600 dark:text-emerald-400">Scan Recorded</span>
                      </>
                    ) : (
                      <>
                        <ScanLine className="w-3.5 h-3.5" />
                        <span>Test Scan &amp; Open</span>
                        {isSafeHttpUrl(activeMatchingPreset.shortUrl || activeMatchingPreset.payload) && (
                          <ExternalLink className="w-3 h-3" />
                        )}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPresetAnalytics(activeMatchingPreset.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">
                      {Math.max(
                        activeMatchingPreset.scans || 0,
                        matchedShortLink?.clicks || 0
                      )}{' '}
                      scans
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Saved QR Presets Card */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-display font-semibold text-slate-900 dark:text-white">
                Saved QR Presets
              </h3>
              <div className="flex items-center gap-3">
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleOpenPresetAnalytics('all')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0054A6] dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    <BarChart3 className="w-3 h-3" />
                    <span>All Analytics</span>
                  </button>
                )}
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {history.length}
                </span>
              </div>
            </div>
            <div className="divide-y divide-[#dee2e6] dark:divide-slate-800 max-h-64 overflow-y-auto">
              {history.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  No saved QR presets yet.
                </div>
              ) : (
                history.map((item) => {
                  const linkedShort = shortLinks.find(
                    (l) =>
                      l.id === item.shortLinkId ||
                      l.shortUrl === item.shortUrl ||
                      l.shortUrl === item.payload ||
                      l.originalUrl === item.payload
                  );
                  const scanCount = Math.max(item.scans || 0, linkedShort?.clicks || 0);
                  const hasUtm =
                    Boolean(item.utmCampaign || item.utmSource) ||
                    (item.type === 'url' && parseUtmFromUrl(item.payload).hasUtm);

                  return (
                    <div
                      key={item.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadPreset(item)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                            {item.label}
                          </span>
                          <span className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 shrink-0">
                            {item.type}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 min-w-0">
                          <span className="truncate">{item.payload}</span>
                          <span className="shrink-0 text-slate-400">·</span>
                          <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
                            {scanCount} {scanCount === 1 ? 'scan' : 'scans'}
                          </span>
                          {(item.shortUrl || linkedShort) && (
                            <>
                              <span className="shrink-0 text-slate-400">·</span>
                              <span className="shrink-0 text-[#0054A6] dark:text-blue-400">
                                Tracked
                              </span>
                            </>
                          )}
                          {hasUtm && (
                            <>
                              <span className="shrink-0 text-slate-400">·</span>
                              <span className="shrink-0 text-emerald-600 dark:text-emerald-400">
                                UTM
                              </span>
                            </>
                          )}
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenPresetAnalytics(item.id)}
                          className="p-1.5 text-slate-500 hover:text-[#0054A6] dark:text-slate-400 dark:hover:text-blue-400 rounded"
                          aria-label={`View analytics for ${item.label}`}
                          title="View QR Analytics"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteHistory(item.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                          aria-label={`Delete ${item.label}`}
                          title="Delete Preset"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
      )}

      {onFetchQrScans && onFetchLinkEvents && onRecordQrScan && (
        <QrAnalyticsModal
          isOpen={analyticsModalOpen}
          onClose={() => setAnalyticsModalOpen(false)}
          onOpenFullDashboard={() => setActiveTab('analytics')}
          presets={history}
          shortLinks={shortLinks}
          selectedPresetId={analyticsScopeId}
          onSelectPresetId={setAnalyticsScopeId}
          onFetchPresetScans={onFetchQrScans}
          onFetchLinkEvents={onFetchLinkEvents}
          onRecordScan={onRecordQrScan}
          onLoadPresetInStudio={handleLoadPreset}
          onShortenPresetUrl={onCreateShortLink ? handleShortenPresetForAnalytics : undefined}
        />
      )}
    </div>
  );
};
