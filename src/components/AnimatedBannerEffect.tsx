import React, { useEffect, useRef, useState } from 'react';
import { BannerAnimationId } from '../types/suite';
import { normalizeBannerAnimation, parseBannerPosition } from '../utils/cardBanner';

interface AnimatedBannerEffectProps {
  imageSrc?: string | null;
  bannerPosition?: string;
  animationEffect?: BannerAnimationId;
  fallbackGradient: string;
  onImageError?: () => void;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  hue: string;
}

interface FireworkSpark {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  width: number;
}

interface RainSplash {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

interface SnowFlake {
  x: number;
  y: number;
  radius: number;
  vy: number;
  driftPhase: number;
  driftSpeed: number;
  driftAmp: number;
  alpha: number;
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  grow: number;
  alpha: number;
  maxAlpha: number;
  life: number;
  maxLife: number;
}

interface MatrixColumn {
  y: number;
  speed: number;
  trail: number;
  seed: number;
}

interface GlowingOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rgb: string;
  phase: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  rotSpeed: number;
  flipPhase: number;
  flipSpeed: number;
  color: string;
}

interface StarDot {
  x: number;
  y: number;
  radius: number;
  phase: number;
  speed: number;
  color: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  alpha: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  speed: number;
}

const MATRIX_GLYPHS = '0123456789ABCDEFﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ';
const FIREWORK_COLORS = ['#FBBF24', '#FB7185', '#38BDF8', '#34D399', '#C084FC', '#FB923C'];
const ORB_PALETTE = ['56, 189, 248', '192, 132, 252', '244, 114, 182', '52, 211, 153', '251, 191, 36'];
const CONFETTI_COLORS = ['#F43F5E', '#F59E0B', '#10B981', '#3B82F6', '#A855F7', '#EC4899', '#38BDF8'];

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export const AnimatedBannerEffect: React.FC<AnimatedBannerEffectProps> = ({
  imageSrc,
  bannerPosition,
  animationEffect,
  fallbackGradient,
  onImageError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const onErrorRef = useRef(onImageError);
  onErrorRef.current = onImageError;
  const positionRef = useRef(parseBannerPosition(bannerPosition));
  positionRef.current = parseBannerPosition(bannerPosition);

  const activeEffect = normalizeBannerAnimation(animationEffect);

  useEffect(() => {
    if (!imageSrc) {
      setLoadedImage(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (!cancelled) {
        setLoadedImage(img);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setLoadedImage(null);
        onErrorRef.current?.();
      }
    };
    img.src = imageSrc;

    return () => {
      cancelled = true;
    };
  }, [imageSrc]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = reducedMotionQuery.matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let startTime = performance.now();
    let prevTime = startTime;
    const ripples: Ripple[] = [];
    let lastRippleAt = 0;

    // Effect state pools
    const rockets: FireworkRocket[] = [];
    const sparks: FireworkSpark[] = [];
    let nextRocketAt = 0;

    let rainDrops: RainDrop[] = [];
    const rainSplashes: RainSplash[] = [];

    let snowFlakes: SnowFlake[] = [];
    let smokePuffs: SmokePuff[] = [];
    let matrixCols: MatrixColumn[] = [];
    let orbs: GlowingOrb[] = [];
    let confettiPieces: ConfettiPiece[] = [];
    let stars: StarDot[] = [];
    const shootingStars: ShootingStar[] = [];
    let nextMeteorAt = 1600;
    let fireflies: Firefly[] = [];

    const pointer = {
      targetX: 0.5,
      targetY: 0.5,
      currentX: 0.5,
      currentY: 0.5,
      active: false,
    };

    const spawnFireworkBurst = (bx: number, by: number, forcedColor?: string) => {
      const baseColor =
        forcedColor || FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      const secondaryColor =
        FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      const count = 34;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
        const speed = 1.1 + Math.random() * 2.8;
        sparks.push({
          x: bx,
          y: by,
          px: bx,
          py: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.4,
          alpha: 1,
          decay: 0.013 + Math.random() * 0.014,
          size: 1.4 + Math.random() * 1.4,
          color: i % 3 === 0 ? secondaryColor : baseColor,
        });
      }
      if (sparks.length > 260) {
        sparks.splice(0, sparks.length - 260);
      }
    };

    const initParticlesForSize = () => {
      if (width <= 0 || height <= 0) return;

      rainDrops = Array.from({ length: 85 }, () => ({
        x: Math.random() * (width + 60) - 20,
        y: Math.random() * height,
        len: 10 + Math.random() * 16,
        speed: 6.5 + Math.random() * 5.5,
        alpha: 0.22 + Math.random() * 0.36,
        width: 0.9 + Math.random() * 0.8,
      }));

      snowFlakes = Array.from({ length: 72 }, () => {
        const layer = Math.random();
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          radius: 1.1 + layer * 2.7,
          vy: 0.45 + layer * 1.15,
          driftPhase: Math.random() * Math.PI * 2,
          driftSpeed: 0.8 + Math.random() * 1.2,
          driftAmp: 0.25 + Math.random() * 0.55,
          alpha: 0.38 + layer * 0.55,
        };
      });

      smokePuffs = Array.from({ length: 20 }, (_, i) => {
        const maxLife = 180 + Math.random() * 140;
        return {
          x: Math.random() * width,
          y: height * (0.25 + Math.random() * 0.78),
          vx: (Math.random() - 0.35) * 0.38,
          vy: -(0.22 + Math.random() * 0.38),
          radius: 26 + Math.random() * 44,
          grow: 0.16 + Math.random() * 0.2,
          alpha: 0.08,
          maxAlpha: 0.14 + Math.random() * 0.12,
          life: Math.floor((i / 20) * maxLife),
          maxLife,
        };
      });

      const colCount = Math.max(12, Math.ceil(width / 14));
      matrixCols = Array.from({ length: colCount }, () => ({
        y: Math.random() * (height / 14 + 12) - 10,
        speed: 0.14 + Math.random() * 0.22,
        trail: 8 + Math.floor(Math.random() * 12),
        seed: Math.floor(Math.random() * MATRIX_GLYPHS.length),
      }));

      orbs = Array.from({ length: 15 }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.48,
        vy: (Math.random() - 0.5) * 0.38,
        radius: 18 + Math.random() * 34,
        rgb: ORB_PALETTE[i % ORB_PALETTE.length],
        phase: Math.random() * Math.PI * 2,
      }));

      confettiPieces = Array.from({ length: 54 }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.9,
        vy: 0.9 + Math.random() * 1.4,
        w: 5 + Math.random() * 4,
        h: 3 + Math.random() * 3,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.09,
        flipPhase: Math.random() * Math.PI * 2,
        flipSpeed: 0.07 + Math.random() * 0.08,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      }));

      stars = Array.from({ length: 82 }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.7 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 1.2 + Math.random() * 2.4,
        color: i % 7 === 0 ? '#BAE6FD' : i % 11 === 0 ? '#FDE68A' : '#FFFFFF',
      }));

      fireflies = Array.from({ length: 28 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: -0.15 - Math.random() * 0.35,
        radius: 1.6 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2.2,
      }));

      if (activeEffect === 'fireworks' && rockets.length === 0 && sparks.length === 0) {
        spawnFireworkBurst(width * 0.32, height * 0.36);
        spawnFireworkBurst(width * 0.68, height * 0.3);
      }
    };

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initParticlesForSize();
    };

    const addRipple = (x: number, y: number, force = false) => {
      const now = performance.now();
      if (!force && now - lastRippleAt < 140) return;
      lastRippleAt = now;
      ripples.push({
        x,
        y,
        radius: 6,
        maxRadius: Math.max(width, height) * 0.36,
        alpha: 0.34,
      });
      if (ripples.length > 8) ripples.shift();
    };

    const updatePointer = (clientX: number, clientY: number, spawnRipple: boolean) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const relX = Math.min(rect.width, Math.max(0, clientX - rect.left));
      const relY = Math.min(rect.height, Math.max(0, clientY - rect.top));
      pointer.targetX = relX / rect.width;
      pointer.targetY = relY / rect.height;
      pointer.active = true;
      if (spawnRipple) {
        addRipple(relX, relY);
      }
    };

    const onMouseMove = (e: MouseEvent) => updatePointer(e.clientX, e.clientY, true);
    const onMouseEnter = (e: MouseEvent) => updatePointer(e.clientX, e.clientY, true);
    const onMouseLeave = () => {
      pointer.active = false;
      pointer.targetX = 0.5;
      pointer.targetY = 0.5;
    };
    const onClick = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const relX = Math.min(rect.width, Math.max(0, e.clientX - rect.left));
      const relY = Math.min(rect.height, Math.max(0, e.clientY - rect.top));
      if (activeEffect === 'fireworks') {
        spawnFireworkBurst(relX, relY);
      }
      addRipple(relX, relY, true);
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY, true);
        if (activeEffect === 'fireworks') {
          const rect = container.getBoundingClientRect();
          spawnFireworkBurst(
            Math.min(rect.width, Math.max(0, e.touches[0].clientX - rect.left)),
            Math.min(rect.height, Math.max(0, e.touches[0].clientY - rect.top))
          );
        }
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY, true);
      }
    };

    const drawCoverImage = (
      img: HTMLImageElement,
      offsetX: number,
      offsetY: number,
      scale: number,
      edgeBufferRatio = 0
    ) => {
      const imgW = img.naturalWidth || width;
      const imgH = img.naturalHeight || height;
      const baseScale = Math.max(width / imgW, height / imgH) * scale;
      const drawW = imgW * baseScale;
      const drawH = imgH * baseScale;
      const { x: pctX, y: pctY } = positionRef.current;
      const minX = Math.min(0, width - drawW);
      const minY = Math.min(0, height - drawH);
      const normX = edgeBufferRatio + (pctX / 100) * (1 - edgeBufferRatio * 2);
      const normY = edgeBufferRatio + (pctY / 100) * (1 - edgeBufferRatio * 2);
      const dx = Math.max(minX, Math.min(0, (width - drawW) * normX + offsetX));
      const dy = Math.max(minY, Math.min(0, (height - drawH) * normY + offsetY));
      ctx.drawImage(img, dx, dy, drawW, drawH);
    };

    const drawSubtleBackdropImage = (
      t: number,
      parallaxX: number,
      parallaxY: number,
      tintRgba?: string
    ) => {
      if (loadedImage) {
        const driftScale = 1.05 + Math.sin(t * 0.35) * 0.02;
        const driftX = Math.sin(t * 0.25) * 5 + parallaxX * 0.65;
        const driftY = Math.cos(t * 0.22) * 4 + parallaxY * 0.65;
        drawCoverImage(loadedImage, driftX, driftY, driftScale, 0.05);
      }
      if (tintRgba) {
        ctx.fillStyle = tintRgba;
        ctx.fillRect(0, 0, width, height);
      }
    };

    const drawSheen = (t: number, alpha = 0.14, speed = 0.22) => {
      const sweepCycle = (t * speed) % 1;
      const sweepX = -width * 0.4 + sweepCycle * width * 1.8;
      const sheenGrad = ctx.createLinearGradient(sweepX - 90, 0, sweepX + 90, height);
      sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      sheenGrad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
      sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheenGrad;
      ctx.fillRect(0, 0, width, height);
    };

    const drawInteractiveRipples = () => {
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += 2.6;
        r.alpha *= 0.955;
        if (r.alpha < 0.01 || r.radius > r.maxRadius) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${r.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    };

    const renderSliceKenBurns = (elapsed: number, t: number, parallaxX: number, parallaxY: number) => {
      const kbScale = 1.06 + Math.sin(t * 0.45) * 0.035;
      const kbX = Math.sin(t * 0.32) * 8 + parallaxX;
      const kbY = Math.cos(t * 0.26) * 6 + parallaxY;

      if (loadedImage) {
        const revealDuration = 1150;
        if (elapsed < revealDuration) {
          const sliceCount = 10;
          const sliceWidth = width / sliceCount;

          for (let i = 0; i < sliceCount; i++) {
            const delay = i * 55;
            const localP = Math.max(0, Math.min(1, (elapsed - delay) / 620));
            const eased = easeOutCubic(localP);
            if (eased <= 0) continue;

            const sx = Math.floor(i * sliceWidth);
            const sw = i === sliceCount - 1 ? width - sx : Math.ceil(sliceWidth) + 1;
            const slideOffset = (1 - eased) * (i % 2 === 0 ? -28 : 28);

            ctx.save();
            ctx.beginPath();
            ctx.rect(sx, 0, sw, height * eased);
            ctx.clip();
            ctx.globalAlpha = eased;
            drawCoverImage(loadedImage, kbX, kbY + slideOffset, kbScale + (1 - eased) * 0.08);
            ctx.restore();
          }
        } else {
          drawCoverImage(loadedImage, kbX, kbY, kbScale);
        }
      }

      drawSheen(t, 0.14, 0.22);
    };

    const renderZoomPan = (elapsed: number, t: number, parallaxX: number, parallaxY: number) => {
      const entryP = Math.min(1, elapsed / 1200);
      const entryEase = easeOutCubic(entryP);
      const entryZoomBonus = (1 - entryEase) * 0.14;
      const kbScale = 1.09 + Math.sin(t * 0.32) * 0.055 + entryZoomBonus;
      const panX = Math.sin(t * 0.24) * 16 + parallaxX * 0.85;
      const panY = Math.cos(t * 0.19) * 11 + parallaxY * 0.85;

      if (loadedImage) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, 0.2 + entryEase * 0.8);
        drawCoverImage(loadedImage, panX, panY, kbScale, 0.08);
        ctx.restore();
      }

      const bloomX = width * (0.5 + Math.sin(t * 0.35) * 0.28);
      const bloomY = height * (0.4 + Math.cos(t * 0.28) * 0.2);
      const bloomGrad = ctx.createRadialGradient(
        bloomX,
        bloomY,
        8,
        bloomX,
        bloomY,
        Math.max(width, height) * 0.55
      );
      bloomGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      bloomGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = bloomGrad;
      ctx.fillRect(0, 0, width, height);
    };

    const renderWaveRipple = (elapsed: number, t: number, parallaxX: number, parallaxY: number) => {
      const entryP = Math.min(1, elapsed / 950);
      const entryEase = easeOutCubic(entryP);

      if (loadedImage) {
        const bandH = 6;
        const bands = Math.ceil(height / bandH);
        const waveAmp = 4.5 + (1 - entryEase) * 12;

        for (let b = 0; b < bands; b++) {
          const y = b * bandH;
          const phase = t * 2.1 + y * 0.032;
          const waveX = Math.sin(phase) * waveAmp + parallaxX * 0.65;
          const waveY = Math.cos(t * 0.7 + y * 0.01) * 2.5 + parallaxY * 0.55;

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, y, width, bandH + 1);
          ctx.clip();
          ctx.globalAlpha = Math.min(1, 0.25 + entryEase * 0.75);
          drawCoverImage(loadedImage, waveX, waveY, 1.09, 0.1);
          ctx.restore();
        }
      }

      for (let i = 0; i < 2; i++) {
        const ringCycle = (t * 0.26 + i * 0.5) % 1;
        const rx = width * (0.3 + i * 0.42 + Math.sin(t * 0.3 + i) * 0.08);
        const ry = height * (0.45 + Math.cos(t * 0.25 + i) * 0.14);
        const radius = 14 + ringCycle * Math.max(width, height) * 0.38;
        const alpha = (1 - ringCycle) * 0.16;
        ctx.beginPath();
        ctx.arc(rx, ry, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      drawSheen(t, 0.12, 0.3);
    };

    const renderCurtainSplit = (elapsed: number, t: number, parallaxX: number, parallaxY: number) => {
      const floatScale = 1.055 + Math.cos(t * 0.38) * 0.025;
      const floatX = Math.sin(t * 0.28) * 6 + parallaxX * 0.8;
      const floatY = Math.sin(t * 0.48) * 5 + parallaxY * 0.8;

      if (loadedImage) {
        const revealDuration = 1050;
        if (elapsed < revealDuration) {
          const p = easeInOutQuad(Math.min(1, elapsed / revealDuration));
          const halfW = (width / 2) * p;
          const seamGapSlide = (1 - p) * 26;

          ctx.save();
          ctx.beginPath();
          ctx.rect(width / 2 - halfW, 0, halfW, height);
          ctx.clip();
          ctx.globalAlpha = 0.2 + p * 0.8;
          drawCoverImage(loadedImage, floatX - seamGapSlide, floatY, floatScale + (1 - p) * 0.08, 0.08);
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.rect(width / 2, 0, halfW, height);
          ctx.clip();
          ctx.globalAlpha = 0.2 + p * 0.8;
          drawCoverImage(loadedImage, floatX + seamGapSlide, floatY, floatScale + (1 - p) * 0.08, 0.08);
          ctx.restore();

          const seamAlpha = (1 - p) * 0.55;
          if (seamAlpha > 0.01) {
            ctx.fillStyle = `rgba(255, 255, 255, ${seamAlpha.toFixed(3)})`;
            ctx.fillRect(width / 2 - halfW - 1, 0, 2, height);
            ctx.fillRect(width / 2 + halfW - 1, 0, 2, height);
          }
        } else {
          drawCoverImage(loadedImage, floatX, floatY, floatScale, 0.06);
        }
      }

      const glowAlpha = 0.08 + Math.sin(t * 0.9) * 0.03;
      const edgeGrad = ctx.createLinearGradient(0, 0, width, 0);
      edgeGrad.addColorStop(0, `rgba(255, 255, 255, ${glowAlpha.toFixed(3)})`);
      edgeGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
      edgeGrad.addColorStop(1, `rgba(255, 255, 255, ${glowAlpha.toFixed(3)})`);
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, width, height);
    };

    const renderParallaxGlow = (elapsed: number, t: number) => {
      const entryP = Math.min(1, elapsed / 850);
      const entryEase = easeOutCubic(entryP);

      const idleX = 0.5 + Math.sin(t * 0.55) * 0.14;
      const idleY = 0.45 + Math.cos(t * 0.42) * 0.12;
      const focusX = pointer.active ? pointer.currentX : idleX;
      const focusY = pointer.active ? pointer.currentY : idleY;

      const deepParallaxX = (focusX - 0.5) * -28;
      const deepParallaxY = (focusY - 0.5) * -20;

      if (loadedImage) {
        ctx.save();
        ctx.globalAlpha = entryEase;
        drawCoverImage(loadedImage, deepParallaxX, deepParallaxY, 1.12, 0.14);
        ctx.restore();
      }

      const spotX = focusX * width;
      const spotY = focusY * height;
      const spotRadius = Math.max(width, height) * 0.58;
      const spotGrad = ctx.createRadialGradient(spotX, spotY, 4, spotX, spotY, spotRadius);
      spotGrad.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
      spotGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.08)');
      spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, 0, width, height);
    };

    const renderFireworks = (elapsed: number, t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(5, 10, 24, 0.36)');

      if (elapsed >= nextRocketAt && rockets.length < 4) {
        rockets.push({
          x: width * (0.16 + Math.random() * 0.68),
          y: height + 6,
          vx: (Math.random() - 0.5) * 1.1,
          vy: -(3.6 + Math.random() * 1.8),
          targetY: height * (0.16 + Math.random() * 0.38),
          hue: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)],
        });
        nextRocketAt = elapsed + 650 + Math.random() * 850;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        const px = r.x;
        const py = r.y;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.vy += 0.045 * dt;

        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(r.x, r.y);
        ctx.strokeStyle = r.hue;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.3) {
          spawnFireworkBurst(r.x, r.y, r.hue);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.px = s.x;
        s.py = s.y;
        s.vx *= Math.pow(0.975, dt);
        s.vy *= Math.pow(0.975, dt);
        s.vy += 0.042 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.alpha -= s.decay * dt;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = Math.max(0, s.alpha);
        ctx.beginPath();
        ctx.moveTo(s.px, s.py);
        ctx.lineTo(s.x, s.y);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * 0.7, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }

      ctx.restore();
    };

    const renderRain = (t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(8, 20, 38, 0.22)');

      const windX = -1.7 + (pointer.currentX - 0.5) * -1.4;

      ctx.save();
      ctx.lineCap = 'round';
      for (const drop of rainDrops) {
        drop.x += windX * dt;
        drop.y += drop.speed * dt;

        if (drop.y > height * 0.92 && Math.random() < 0.08 && rainSplashes.length < 18) {
          rainSplashes.push({
            x: drop.x,
            y: height * (0.78 + Math.random() * 0.16),
            radius: 1.5,
            alpha: 0.42,
          });
        }

        if (drop.y > height + 20) {
          drop.y = -drop.len - Math.random() * 40;
          drop.x = Math.random() * (width + 60) - 20;
        }
        if (drop.x < -30) drop.x = width + 20;
        if (drop.x > width + 30) drop.x = -20;

        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x + windX * 2.1, drop.y + drop.len);
        ctx.strokeStyle = `rgba(219, 234, 254, ${drop.alpha.toFixed(2)})`;
        ctx.lineWidth = drop.width;
        ctx.stroke();
      }

      for (let i = rainSplashes.length - 1; i >= 0; i--) {
        const sp = rainSplashes[i];
        sp.radius += 0.45 * dt;
        sp.alpha *= Math.pow(0.92, dt);
        if (sp.alpha < 0.03) {
          rainSplashes.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, sp.radius * 2.1, sp.radius * 0.65, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(224, 242, 254, ${sp.alpha.toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      const mistGrad = ctx.createLinearGradient(0, height * 0.62, 0, height);
      mistGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      mistGrad.addColorStop(1, 'rgba(186, 230, 253, 0.16)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, height * 0.62, width, height * 0.38);
      ctx.restore();
    };

    const renderSnow = (t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(10, 24, 48, 0.16)');

      const breeze = (pointer.currentX - 0.5) * 0.9;
      for (const flake of snowFlakes) {
        flake.y += flake.vy * dt;
        flake.x +=
          (Math.sin(t * flake.driftSpeed + flake.driftPhase) * flake.driftAmp + breeze) * dt;

        if (flake.y > height + 8) {
          flake.y = -8;
          flake.x = Math.random() * width;
        }
        if (flake.x < -8) flake.x = width + 8;
        if (flake.x > width + 8) flake.x = -8;

        const grad = ctx.createRadialGradient(
          flake.x,
          flake.y,
          0,
          flake.x,
          flake.y,
          flake.radius * 2
        );
        grad.addColorStop(0, `rgba(255, 255, 255, ${flake.alpha.toFixed(2)})`);
        grad.addColorStop(0.55, `rgba(224, 242, 254, ${(flake.alpha * 0.55).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.radius * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const renderSmoke = (t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(15, 23, 42, 0.18)');

      for (const puff of smokePuffs) {
        puff.life += dt;
        puff.x += (puff.vx + Math.sin(t * 0.6 + puff.y * 0.02) * 0.22) * dt;
        puff.y += puff.vy * dt;
        puff.radius += puff.grow * dt;

        const progress = puff.life / puff.maxLife;
        if (progress >= 1 || puff.y < -puff.radius) {
          puff.x = Math.random() * width;
          puff.y = height + 20 + Math.random() * 25;
          puff.radius = 22 + Math.random() * 34;
          puff.life = 0;
          puff.alpha = 0;
        } else {
          const fadeIn = Math.min(1, progress * 3.5);
          const fadeOut = Math.max(0, 1 - Math.max(0, (progress - 0.45) / 0.55));
          puff.alpha = puff.maxAlpha * fadeIn * fadeOut;
        }

        if (puff.alpha <= 0.005) continue;
        const grad = ctx.createRadialGradient(puff.x, puff.y, 4, puff.x, puff.y, puff.radius);
        grad.addColorStop(0, `rgba(241, 245, 249, ${puff.alpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(203, 213, 225, ${(puff.alpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(203, 213, 225, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const renderMatrixCode = (t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(2, 14, 10, 0.48)');

      const colStep = 14;
      ctx.save();
      ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = 'top';

      for (let c = 0; c < matrixCols.length; c++) {
        const col = matrixCols[c];
        col.y += col.speed * dt;
        if ((col.y - col.trail) * colStep > height + 24) {
          col.y = -Math.random() * 8;
          col.speed = 0.14 + Math.random() * 0.22;
        }

        const headRow = Math.floor(col.y);
        const x = c * colStep + 3;
        for (let k = 0; k < col.trail; k++) {
          const row = headRow - k;
          const y = row * colStep;
          if (y < -colStep || y > height) continue;

          const charIndex = Math.abs(row * 7 + col.seed + c * 3) % MATRIX_GLYPHS.length;
          const ch = MATRIX_GLYPHS[charIndex];
          if (k === 0) {
            ctx.fillStyle = 'rgba(220, 252, 231, 0.95)';
          } else {
            const fade = Math.max(0.08, 1 - k / col.trail);
            ctx.fillStyle = `rgba(34, 197, 94, ${(fade * 0.78).toFixed(2)})`;
          }
          ctx.fillText(ch, x, y);
        }
      }
      ctx.restore();
    };

    const renderGlowingOrb = (t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(8, 15, 32, 0.24)');

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const orb of orbs) {
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;

        if (orb.x < -orb.radius) orb.x = width + orb.radius;
        if (orb.x > width + orb.radius) orb.x = -orb.radius;
        if (orb.y < -orb.radius) orb.y = height + orb.radius;
        if (orb.y > height + orb.radius) orb.y = -orb.radius;

        const pulse = 0.85 + Math.sin(t * 1.4 + orb.phase) * 0.18;
        const r = orb.radius * pulse;
        const ox = orb.x + parallaxX * 0.6;
        const oy = orb.y + parallaxY * 0.6;

        const grad = ctx.createRadialGradient(ox, oy, 1, ox, oy, r);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
        grad.addColorStop(0.28, `rgba(${orb.rgb}, 0.45)`);
        grad.addColorStop(0.65, `rgba(${orb.rgb}, 0.15)`);
        grad.addColorStop(1, `rgba(${orb.rgb}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const renderAurora = (t: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(6, 12, 28, 0.25)');

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const ribbons = [
        { baseY: height * 0.34, amp: 24, freq: 0.011, speed: 0.9, c1: 'rgba(16, 185, 129, 0.42)', c2: 'rgba(56, 189, 248, 0.08)' },
        { baseY: height * 0.48, amp: 20, freq: 0.014, speed: -0.7, c1: 'rgba(139, 92, 246, 0.38)', c2: 'rgba(236, 72, 153, 0.08)' },
        { baseY: height * 0.24, amp: 16, freq: 0.009, speed: 0.55, c1: 'rgba(45, 212, 191, 0.32)', c2: 'rgba(59, 130, 246, 0.05)' },
      ];

      for (const rib of ribbons) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let x = 0; x <= width; x += 12) {
          const y =
            rib.baseY +
            Math.sin(x * rib.freq + t * rib.speed) * rib.amp +
            Math.cos(x * rib.freq * 0.5 - t * 0.5) * 10 +
            parallaxY * 0.4;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, Math.max(0, rib.baseY - 70), 0, Math.min(height, rib.baseY + 85));
        grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        grad.addColorStop(0.45, rib.c1);
        grad.addColorStop(0.75, rib.c2);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fill();
      }

      ctx.restore();
    };

    const renderConfetti = (t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(10, 15, 30, 0.14)');

      const swayWind = (pointer.currentX - 0.5) * 0.6;
      for (const piece of confettiPieces) {
        piece.x += (piece.vx + Math.sin(t * 1.6 + piece.flipPhase) * 0.35 + swayWind) * dt;
        piece.y += piece.vy * dt;
        piece.rot += piece.rotSpeed * dt;
        piece.flipPhase += piece.flipSpeed * dt;

        if (piece.y > height + 12) {
          piece.y = -10;
          piece.x = Math.random() * width;
        }
        if (piece.x < -12) piece.x = width + 12;
        if (piece.x > width + 12) piece.x = -12;

        const scaleY = Math.max(0.22, Math.abs(Math.cos(piece.flipPhase)));
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.rot);
        ctx.scale(1, scaleY);
        ctx.fillStyle = piece.color;
        ctx.globalAlpha = 0.88;
        ctx.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
        ctx.restore();
      }
    };

    const renderStarfield = (elapsed: number, t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(4, 9, 24, 0.36)');

      for (const star of stars) {
        const twinkle = 0.35 + ((Math.sin(t * star.speed + star.phase) + 1) * 0.5) * 0.65;
        ctx.globalAlpha = twinkle;
        ctx.fillStyle = star.color;
        ctx.beginPath();
        ctx.arc(star.x + parallaxX * 0.3, star.y + parallaxY * 0.3, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (elapsed >= nextMeteorAt && shootingStars.length < 2) {
        shootingStars.push({
          x: width * (0.15 + Math.random() * 0.55),
          y: height * (0.08 + Math.random() * 0.35),
          vx: 5.5 + Math.random() * 2.5,
          vy: 2.2 + Math.random() * 1.4,
          len: 38 + Math.random() * 26,
          alpha: 0.95,
        });
        nextMeteorAt = elapsed + 2200 + Math.random() * 2400;
      }

      for (let i = shootingStars.length - 1; i >= 0; i--) {
        const m = shootingStars[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.alpha -= 0.025 * dt;
        if (m.alpha <= 0.02 || m.x > width + 60 || m.y > height + 40) {
          shootingStars.splice(i, 1);
          continue;
        }
        const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.len, m.y - m.len * 0.42);
        grad.addColorStop(0, `rgba(255, 255, 255, ${m.alpha.toFixed(2)})`);
        grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.len, m.y - m.len * 0.42);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    };

    const renderFireflies = (t: number, dt: number, parallaxX: number, parallaxY: number) => {
      drawSubtleBackdropImage(t, parallaxX, parallaxY, 'rgba(10, 14, 24, 0.24)');

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const fly of fireflies) {
        fly.x += (fly.vx + Math.sin(t * 1.1 + fly.phase) * 0.35) * dt;
        fly.y += fly.vy * dt;

        if (fly.y < -12) {
          fly.y = height + 12;
          fly.x = Math.random() * width;
        }
        if (fly.x < -12) fly.x = width + 12;
        if (fly.x > width + 12) fly.x = -12;

        const glow = 0.25 + ((Math.sin(t * fly.speed + fly.phase) + 1) * 0.5) * 0.75;
        const r = fly.radius * 4.2;
        const grad = ctx.createRadialGradient(fly.x, fly.y, 0.5, fly.x, fly.y, r);
        grad.addColorStop(0, `rgba(254, 249, 195, ${glow.toFixed(2)})`);
        grad.addColorStop(0.35, `rgba(251, 191, 36, ${(glow * 0.55).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fly.x, fly.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const renderFrame = (now: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);

      if (!animate) {
        if (loadedImage) {
          drawCoverImage(loadedImage, 0, 0, 1.02);
        }
        return;
      }

      const elapsed = now - startTime;
      const dt = Math.min(2.5, Math.max(0.4, (now - prevTime) / 16.667));
      prevTime = now;
      const t = elapsed * 0.001;

      pointer.currentX += (pointer.targetX - pointer.currentX) * 0.08;
      pointer.currentY += (pointer.targetY - pointer.currentY) * 0.08;

      const parallaxX = (pointer.currentX - 0.5) * -14;
      const parallaxY = (pointer.currentY - 0.5) * -10;

      switch (activeEffect) {
        case 'zoom-pan':
          renderZoomPan(elapsed, t, parallaxX, parallaxY);
          break;
        case 'wave-ripple':
          renderWaveRipple(elapsed, t, parallaxX, parallaxY);
          break;
        case 'curtain-split':
          renderCurtainSplit(elapsed, t, parallaxX, parallaxY);
          break;
        case 'parallax-glow':
          renderParallaxGlow(elapsed, t);
          break;
        case 'fireworks':
          renderFireworks(elapsed, t, dt, parallaxX, parallaxY);
          break;
        case 'rain':
          renderRain(t, dt, parallaxX, parallaxY);
          break;
        case 'snow':
          renderSnow(t, dt, parallaxX, parallaxY);
          break;
        case 'smoke':
          renderSmoke(t, dt, parallaxX, parallaxY);
          break;
        case 'matrix-code':
          renderMatrixCode(t, dt, parallaxX, parallaxY);
          break;
        case 'glowing-orb':
          renderGlowingOrb(t, dt, parallaxX, parallaxY);
          break;
        case 'aurora':
          renderAurora(t, parallaxX, parallaxY);
          break;
        case 'confetti':
          renderConfetti(t, dt, parallaxX, parallaxY);
          break;
        case 'starfield':
          renderStarfield(elapsed, t, dt, parallaxX, parallaxY);
          break;
        case 'fireflies':
          renderFireflies(t, dt, parallaxX, parallaxY);
          break;
        case 'slice-kenburns':
        default:
          renderSliceKenBurns(elapsed, t, parallaxX, parallaxY);
          break;
      }

      drawInteractiveRipples();
    };

    const tick = (now: number) => {
      renderFrame(now, true);
      rafId = window.requestAnimationFrame(tick);
    };

    startTime = performance.now();
    prevTime = startTime;
    resizeCanvas();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            resizeCanvas();
            if (prefersReducedMotion) renderFrame(performance.now(), false);
          })
        : null;
    resizeObserver?.observe(container);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      window.cancelAnimationFrame(rafId);
      if (prefersReducedMotion) {
        renderFrame(performance.now(), false);
      } else {
        startTime = performance.now();
        prevTime = startTime;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    container.addEventListener('mousemove', onMouseMove, { passive: true });
    container.addEventListener('mouseenter', onMouseEnter, { passive: true });
    container.addEventListener('mouseleave', onMouseLeave);
    container.addEventListener('click', onClick);
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: true });
    reducedMotionQuery.addEventListener('change', handleMotionChange);

    if (prefersReducedMotion) {
      renderFrame(performance.now(), false);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      container.removeEventListener('mousemove', onMouseMove);
      container.removeEventListener('mouseenter', onMouseEnter);
      container.removeEventListener('mouseleave', onMouseLeave);
      container.removeEventListener('click', onClick);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      reducedMotionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [loadedImage, activeEffect]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 overflow-hidden"
      style={{ background: fallbackGradient }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="w-full h-full block select-none"
      />
      <div
        className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/15 pointer-events-none"
        aria-hidden="true"
      />
    </div>
  );
};
