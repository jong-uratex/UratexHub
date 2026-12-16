import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, ScanLine } from 'lucide-react';
import { AnimatedCardBackground } from '../components/AnimatedCardBackground';
import { CardShareModal } from '../components/CardShareModal';
import { DigitalCardDisplayData, DigitalCardPreview } from '../components/DigitalCardPreview';
import { QrScannerModal } from '../components/QrScannerModal';
import { UratexBrandMark } from '../components/UratexBrandMark';
import { fetchPublicBusinessCard } from '../services/suiteApiService';
import { PublicBusinessCard } from '../types/suite';

interface PublicCardPageProps {
  cardSlug: string;
  onOpenSuite: () => void;
}

export const PublicCardPage: React.FC<PublicCardPageProps> = ({
  cardSlug,
  onOpenSuite,
}) => {
  const [card, setCard] = useState<PublicBusinessCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublicBusinessCard(cardSlug)
      .then((res) => {
        if (!cancelled) {
          setCard(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCard(null);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cardSlug]);

  if (loading) {
    return (
      <div className="relative h-dvh w-full overflow-hidden flex flex-col items-center justify-center bg-[#04152d] gap-3 p-6">
        <AnimatedCardBackground className="absolute inset-0 z-0" />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <UratexBrandMark className="w-12 h-12" />
          <div className="inline-flex items-center gap-2 text-xs font-medium text-white/85">
            <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
            <span>Loading digital business card...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="relative h-dvh w-full overflow-hidden flex items-center justify-center bg-[#04152d] p-6">
        <AnimatedCardBackground className="absolute inset-0 z-0" />
        <div className="relative z-10 max-w-md w-full bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-xl p-8 text-center space-y-4 shadow-xl">
          <div className="flex justify-center">
            <UratexBrandMark className="w-12 h-12" />
          </div>
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              Digital Business Card Not Found
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
              This Uratex employee card may be unpublished or the link may have changed.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSuite}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Open UratexHub</span>
          </button>
        </div>
      </div>
    );
  }

  const displayCard: DigitalCardDisplayData = {
    fullName: card.fullName,
    jobTitle: card.jobTitle,
    department: card.department,
    company: card.company,
    officeLocation: card.officeLocation,
    email: card.email,
    mobilePhone: card.mobilePhone,
    workPhone: card.workPhone,
    website: card.website,
    bio: card.bio,
    linkedinUrl: card.linkedinUrl,
    facebookUrl: card.facebookUrl,
    viberNumber: card.viberNumber,
    whatsappNumber: card.whatsappNumber,
    avatarUrl: card.avatarUrl,
    bannerUrl: card.bannerUrl,
    bannerPosition: card.bannerPosition,
    bannerAnimation: card.bannerAnimation,
    cardSlug: card.id,
    cardTheme: card.cardTheme,
    accentColor: card.accentColor,
  };

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[#04152d] px-3 py-3 sm:px-6 sm:py-5 flex flex-col items-center justify-between gap-3">
      <AnimatedCardBackground
        cardTheme={card.cardTheme}
        accentColor={card.accentColor}
        className="absolute inset-0 z-0"
      />

      <div className="relative z-10 w-full max-w-[400px] sm:max-w-[460px] flex-1 flex items-center justify-center">
        <DigitalCardPreview
          data={displayCard}
          fitViewport
          onShare={() => setShowShareModal(true)}
        />
      </div>

      <footer className="relative z-10 shrink-0 flex flex-wrap items-center justify-center gap-3 text-[11px] text-white/80 py-0.5">
        <span className="whitespace-nowrap">
          Digital Business Card · <span className="font-semibold text-white">UratexHub</span>
        </span>
        <button
          type="button"
          onClick={() => setShowScannerModal(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-white/15 hover:bg-white/25 text-white border border-white/25 transition-colors whitespace-nowrap"
        >
          <ScanLine className="w-3.5 h-3.5" />
          <span>Scan Contact QR</span>
        </button>
      </footer>

      <CardShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        card={displayCard}
      />

      <QrScannerModal
        isOpen={showScannerModal}
        onClose={() => setShowScannerModal(false)}
      />
    </div>
  );
};
