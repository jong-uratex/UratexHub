import { BannerAnimationCategory, BannerAnimationId } from '../types/suite';

export const DEFAULT_BANNER_POSITION = '50% 50%';
export const DEFAULT_BANNER_ANIMATION: BannerAnimationId = 'slice-kenburns';

export interface BannerAnimationOption {
  id: BannerAnimationId;
  name: string;
  category: BannerAnimationCategory;
  description: string;
}

export const BANNER_ANIMATION_CATEGORIES: {
  id: 'all' | BannerAnimationCategory;
  label: string;
}[] = [
  { id: 'all', label: 'All Effects' },
  { id: 'motion', label: 'Motion & Reveal' },
  { id: 'atmosphere', label: 'Weather & Nature' },
  { id: 'celebration', label: 'Celebration & FX' },
];

export const BANNER_ANIMATION_OPTIONS: BannerAnimationOption[] = [
  {
    id: 'slice-kenburns',
    name: 'Slice Cascade',
    category: 'motion',
    description: 'Vertical slice reveal with Ken Burns drift',
  },
  {
    id: 'zoom-pan',
    name: 'Cinematic Pan',
    category: 'motion',
    description: 'Smooth slow zoom and diagonal glide',
  },
  {
    id: 'wave-ripple',
    name: 'Silk Wave',
    category: 'motion',
    description: 'Fluid ribbon wave shimmer and light gleam',
  },
  {
    id: 'curtain-split',
    name: 'Curtain Split',
    category: 'motion',
    description: 'Center-outward split unveil with soft float',
  },
  {
    id: 'parallax-glow',
    name: 'Parallax Glow',
    category: 'motion',
    description: 'Interactive tilt with moving radial highlight',
  },
  {
    id: 'fireworks',
    name: 'Fireworks Burst',
    category: 'celebration',
    description: 'Launching sky rockets and glowing spark bursts',
  },
  {
    id: 'rain',
    name: 'Rainfall & Mist',
    category: 'atmosphere',
    description: 'Crisp diagonal rain streaks with splash ripples',
  },
  {
    id: 'snow',
    name: 'Gentle Snowfall',
    category: 'atmosphere',
    description: 'Soft layered snowflakes drifting in winter breeze',
  },
  {
    id: 'smoke',
    name: 'Atmospheric Smoke',
    category: 'atmosphere',
    description: 'Soft volumetric mist plumes drifting smoothly',
  },
  {
    id: 'matrix-code',
    name: 'Matrix Code',
    category: 'celebration',
    description: 'Cascading neon digital code rain stream',
  },
  {
    id: 'glowing-orb',
    name: 'Glowing Orbs',
    category: 'celebration',
    description: 'Luminous floating bokeh energy orbs and halos',
  },
  {
    id: 'aurora',
    name: 'Aurora Ribbon',
    category: 'atmosphere',
    description: 'Flowing northern lights curtains in soft teal & violet',
  },
  {
    id: 'confetti',
    name: 'Party Confetti',
    category: 'celebration',
    description: 'Festive fluttering ribbons and color confetti shower',
  },
  {
    id: 'starfield',
    name: 'Cosmic Starfield',
    category: 'atmosphere',
    description: 'Twinkling night stars with occasional shooting meteors',
  },
  {
    id: 'fireflies',
    name: 'Warm Fireflies',
    category: 'atmosphere',
    description: 'Golden floating embers pulsing in soft motion',
  },
];

const VALID_ANIMATIONS = new Set<BannerAnimationId>(
  BANNER_ANIMATION_OPTIONS.map((item) => item.id)
);

export function normalizeBannerAnimation(value?: unknown): BannerAnimationId {
  if (typeof value === 'string' && VALID_ANIMATIONS.has(value as BannerAnimationId)) {
    return value as BannerAnimationId;
  }
  return DEFAULT_BANNER_ANIMATION;
}

export function clampBannerCoord(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function formatBannerPosition(x: number, y: number): string {
  return `${clampBannerCoord(x)}% ${clampBannerCoord(y)}%`;
}

export function parseBannerPosition(value?: string | null): { x: number; y: number } {
  const raw = (value ?? '').trim();
  const match = raw.match(/^(100|[1-9]?[0-9])%\s+(100|[1-9]?[0-9])%$/);
  if (!match) return { x: 50, y: 50 };
  return {
    x: clampBannerCoord(Number(match[1])),
    y: clampBannerCoord(Number(match[2])),
  };
}

export function normalizeBannerPosition(value?: string | null): string {
  const { x, y } = parseBannerPosition(value);
  return formatBannerPosition(x, y);
}

export async function compressBannerFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected banner image file.'));
      el.src = objectUrl;
    });

    const natW = Math.max(1, img.naturalWidth);
    const natH = Math.max(1, img.naturalHeight);
    const maxDim = 920;
    const initialScale = Math.min(1, maxDim / Math.max(natW, natH));

    for (const scaleFactor of [1, 0.78, 0.6]) {
      const targetW = Math.max(160, Math.round(natW * initialScale * scaleFactor));
      const targetH = Math.max(160, Math.round(natH * initialScale * scaleFactor));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported.');

      ctx.fillStyle = '#0054A6';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, natW, natH, 0, 0, targetW, targetH);

      for (const quality of [0.84, 0.72, 0.6, 0.5]) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length <= 115000) {
          return dataUrl;
        }
      }
    }

    const fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.width = 480;
    fallbackCanvas.height = Math.max(160, Math.round((natH / natW) * 480));
    const fbCtx = fallbackCanvas.getContext('2d');
    if (!fbCtx) throw new Error('Unable to compress banner photo.');
    fbCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);
    return fallbackCanvas.toDataURL('image/jpeg', 0.6);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
