import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  ScanLine,
  UserCheck,
  X,
} from 'lucide-react';
import { fetchPublicBusinessCard } from '../services/suiteApiService';
import {
  decodeQrFromCanvasFrame,
  downloadScannedContactVCard,
  enrichResultWithPublicCard,
  getPrimaryPhoneHref,
  parseScannedQrPayload,
  ScannedQrResult,
} from '../utils/qrScanner';
import { normalizeExternalUrl } from '../utils/vcard';

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContactSaved?: (label: string) => void;
}

type ScannerMode = 'camera' | 'upload';

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  onContactSaved,
}) => {
  const [mode, setMode] = useState<ScannerMode>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [decodingImage, setDecodingImage] = useState(false);
  const [resolvingCard, setResolvingCard] = useState(false);
  const [result, setResult] = useState<ScannedQrResult | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const sessionRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    window.cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState('idle');
  }, []);

  const handleDecodedPayload = useCallback(
    (rawPayload: string) => {
      stopCamera();
      setSavedNotice(false);
      setCopiedRaw(false);
      setUploadError(null);

      const parsed = parseScannedQrPayload(rawPayload);
      setResult(parsed);

      if (parsed.cardSlug) {
        setResolvingCard(true);
        fetchPublicBusinessCard(parsed.cardSlug)
          .then((card) => {
            if (card) {
              setResult((prev) => (prev ? enrichResultWithPublicCard(prev, card) : prev));
            }
          })
          .catch(() => {
            // Keep link fallback if card is private or unavailable
          })
          .finally(() => {
            setResolvingCard(false);
          });
      }
    },
    [stopCamera]
  );

  // Start / manage live camera scanner
  useEffect(() => {
    if (!isOpen || mode !== 'camera' || result) {
      stopCamera();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError(
        'Live camera access is unavailable in this browser context. Upload a QR code image instead.'
      );
      return;
    }

    const sessionId = ++sessionRef.current;
    let lastScanAt = 0;
    setCameraState('starting');
    setCameraError(null);

    const start = async () => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fallback to any available video camera
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (sessionRef.current !== sessionId) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        video.srcObject = stream;
        await video.play();

        if (sessionRef.current !== sessionId) return;
        setCameraState('active');

        if (!workCanvasRef.current) {
          workCanvasRef.current = document.createElement('canvas');
        }

        const scanLoop = (now: number) => {
          if (sessionRef.current !== sessionId) return;
          if (now - lastScanAt >= 120 && video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            lastScanAt = now;
            if (workCanvasRef.current) {
              const decoded = decodeQrFromCanvasFrame(video, workCanvasRef.current);
              if (decoded) {
                handleDecodedPayload(decoded);
                return;
              }
            }
          }
          rafRef.current = window.requestAnimationFrame(scanLoop);
        };

        rafRef.current = window.requestAnimationFrame(scanLoop);
      } catch (err) {
        if (sessionRef.current !== sessionId) return;
        setCameraState('error');
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was declined. Allow camera access or upload a QR image below.'
            : 'Unable to access a camera on this device. Upload or paste a QR image instead.';
        setCameraError(msg);
      }
    };

    void start();

    return () => {
      sessionRef.current += 1;
      stopCamera();
    };
  }, [isOpen, mode, facingMode, result, stopCamera, handleDecodedPayload]);

  // Reset state cleanly when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setResult(null);
      setCameraError(null);
      setUploadError(null);
      setSavedNotice(false);
      setCopiedRaw(false);
      setResolvingCard(false);
      return;
    }
    setMode('camera');
  }, [isOpen, stopCamera]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const decodeImageFile = useCallback(
    async (file: File) => {
      setUploadError(null);
      setDecodingImage(true);
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not read the selected image.'));
          el.src = objectUrl;
        });

        if (!workCanvasRef.current) {
          workCanvasRef.current = document.createElement('canvas');
        }
        const decoded = decodeQrFromCanvasFrame(img, workCanvasRef.current);
        if (!decoded) {
          setUploadError(
            'No QR code was detected in that image. Try cropping closer or choosing a clearer photo.'
          );
          return;
        }
        handleDecodedPayload(decoded);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Unable to scan the image.');
      } finally {
        URL.revokeObjectURL(objectUrl);
        setDecodingImage(false);
      }
    },
    [handleDecodedPayload]
  );

  // Support pasting a QR screenshot directly while dialog is open
  useEffect(() => {
    if (!isOpen || result) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            setMode('upload');
            void decodeImageFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, result, decodeImageFile]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void decodeImageFile(file);
    }
    e.target.value = '';
  };

  const handleSaveContact = () => {
    if (!result?.contact) return;
    downloadScannedContactVCard(result);
    setSavedNotice(true);
    onContactSaved?.(result.contact.fullName || result.title);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  const handleCopyRaw = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.raw);
      setCopiedRaw(true);
      window.setTimeout(() => setCopiedRaw(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleReset = () => {
    setResult(null);
    setUploadError(null);
    setCameraError(null);
    setSavedNotice(false);
    setCopiedRaw(false);
  };

  const primaryPhoneHref = getPrimaryPhoneHref(result?.contact);
  const emailHref = result?.contact?.email ? `mailto:${result.contact.email}` : '';
  const websiteHref = result?.contact?.website
    ? normalizeExternalUrl(result.contact.website)
    : result?.url || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="QR Code Contact Scanner"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ScanLine className="w-4 h-4 text-[#0054A6] dark:text-blue-400 shrink-0" />
              <span>Scan Contact QR Code</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Scan a digital business card, vCard, or Viber QR to save contact info.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Close QR scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!result ? (
            <>
              {/* Input Mode Switcher */}
              <div
                className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg"
                role="tablist"
                aria-label="QR Scanner Input Mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'camera'}
                  onClick={() => {
                    setUploadError(null);
                    setMode('camera');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'camera'
                      ? 'bg-white dark:bg-[#1e2631] text-[#0054A6] dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>Use Camera</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'upload'}
                  onClick={() => {
                    setCameraError(null);
                    setMode('upload');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'upload'
                      ? 'bg-white dark:bg-[#1e2631] text-[#0054A6] dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                  <span>Upload QR Image</span>
                </button>
              </div>

              {mode === 'camera' ? (
                <div className="space-y-3">
                  <div className="relative w-full aspect-[4/3] rounded-lg overflow-hidden bg-slate-950 border border-[#dee2e6] dark:border-slate-800 flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${
                        cameraState === 'active' ? 'opacity-100' : 'opacity-0'
                      }`}
                    />

                    {/* Viewfinder frame guides */}
                    {cameraState === 'active' && (
                      <div
                        className="absolute inset-0 pointer-events-none flex items-center justify-center"
                        aria-hidden="true"
                      >
                        <div className="w-48 h-48 sm:w-52 sm:h-52 relative">
                          <span className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-white rounded-tl-sm" />
                          <span className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-white rounded-tr-sm" />
                          <span className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-white rounded-bl-sm" />
                          <span className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-white rounded-br-sm" />
                        </div>
                      </div>
                    )}

                    {cameraState === 'starting' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-300">
                        <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
                        <span>Starting camera...</span>
                      </div>
                    )}

                    {cameraState === 'error' && (
                      <div className="absolute inset-0 p-6 flex flex-col items-center justify-center text-center gap-3 bg-slate-900 text-slate-200">
                        <AlertCircle className="w-7 h-7 text-amber-400 shrink-0" />
                        <p className="text-xs leading-relaxed max-w-xs text-slate-300">
                          {cameraError}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-700 hover:bg-slate-800 text-slate-100 transition-colors whitespace-nowrap"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Retry Camera</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setMode('upload')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors whitespace-nowrap"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>Upload Image</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>Point your camera at any contact QR code</span>
                    <button
                      type="button"
                      onClick={() =>
                        setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Flip Camera</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped) void decodeImageFile(dropped);
                    }}
                    className="w-full py-10 px-6 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 flex flex-col items-center justify-center text-center gap-3"
                  >
                    {decodingImage ? (
                      <>
                        <Loader2 className="w-6 h-6 animate-spin text-[#0054A6] dark:text-blue-400" />
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Reading QR code...
                        </span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="w-7 h-7 text-slate-400 dark:text-slate-500" />
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Drop a QR code image here or browse a file
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Supports PNG, JPG, WebP, SVG, or pasting a screenshot (Ctrl+V).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors whitespace-nowrap"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Choose QR Image</span>
                        </button>
                      </>
                    )}
                  </div>

                  {uploadError && (
                    <div
                      role="alert"
                      className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2 text-xs text-red-700 dark:text-red-300"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{uploadError}</span>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Scanned Result & Save Contact Panel */
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      QR Code Scanned
                    </span>
                    {resolvingCard && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Loading card details...</span>
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-1 break-words">
                    {result.title}
                  </h3>
                  {result.subtitle && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 break-words">
                      {result.subtitle}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Scan Another</span>
                </button>
              </div>

              {result.contact ? (
                <div className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {(result.contact.company || result.contact.department) && (
                    <div className="py-2.5 flex items-start gap-2.5">
                      <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-400">Organization</div>
                        <div className="text-slate-800 dark:text-slate-200 font-medium break-words">
                          {[result.contact.department, result.contact.company]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                  )}

                  {result.contact.mobilePhone && (
                    <div className="py-2.5 flex items-start gap-2.5">
                      <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-400">Mobile</div>
                        <div className="text-slate-800 dark:text-slate-200 font-mono tabular-nums break-all">
                          {result.contact.mobilePhone}
                        </div>
                      </div>
                    </div>
                  )}

                  {result.contact.workPhone && (
                    <div className="py-2.5 flex items-start gap-2.5">
                      <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-400">Direct Line</div>
                        <div className="text-slate-800 dark:text-slate-200 font-mono tabular-nums break-all">
                          {result.contact.workPhone}
                        </div>
                      </div>
                    </div>
                  )}

                  {result.contact.email && (
                    <div className="py-2.5 flex items-start gap-2.5">
                      <Mail className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-400">Email</div>
                        <div className="text-slate-800 dark:text-slate-200 break-all">
                          {result.contact.email}
                        </div>
                      </div>
                    </div>
                  )}

                  {result.contact.officeLocation && (
                    <div className="py-2.5 flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-400">Address</div>
                        <div className="text-slate-800 dark:text-slate-200 break-words">
                          {result.contact.officeLocation}
                        </div>
                      </div>
                    </div>
                  )}

                  {websiteHref && (
                    <div className="py-2.5 flex items-start gap-2.5">
                      <Globe className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-400">Website / Card URL</div>
                        <div className="text-slate-800 dark:text-slate-200 font-mono break-all">
                          {websiteHref}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-md border border-[#dee2e6] dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-mono text-slate-700 dark:text-slate-300 break-all max-h-40 overflow-y-auto">
                  {result.raw}
                </div>
              )}

              {/* Primary Save & Action Buttons */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                {result.contact && (
                  <button
                    type="button"
                    onClick={handleSaveContact}
                    className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors whitespace-nowrap"
                  >
                    {savedNotice ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Contact Saved (.vcf)</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Save Contact (.vcf)</span>
                      </>
                    )}
                  </button>
                )}

                {result.url && (
                  <a
                    href={result.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{result.cardSlug ? 'Open Digital Card' : 'Open Link'}</span>
                  </a>
                )}

                {primaryPhoneHref && (
                  <a
                    href={primaryPhoneHref}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call</span>
                  </a>
                )}

                {emailHref && (
                  <a
                    href={emailHref}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email</span>
                  </a>
                )}

                {result.viberUri && (
                  <a
                    href={result.viberUri}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Open Viber</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleCopyRaw}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  {copiedRaw ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
