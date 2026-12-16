import QRCode from 'qrcode';
import { getOfficialLogoDataUrl, OFFICIAL_LOGO_ASPECT } from './uratexLogoSvg';

let cachedCardQrLogoPromise: Promise<HTMLImageElement> | null = null;

function loadCardQrLogoImage(): Promise<HTMLImageElement> {
  if (!cachedCardQrLogoPromise) {
    cachedCardQrLogoPromise = getOfficialLogoDataUrl().then(
      (dataUrl) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Failed to decode Uratex logo.'));
          img.src = dataUrl;
        })
    );
  }
  return cachedCardQrLogoPromise;
}

export async function drawBrandedCardQrToCanvas(
  canvas: HTMLCanvasElement,
  payload: string,
  foregroundColor: string,
  size: number
): Promise<void> {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, payload, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: foregroundColor || '#0054A6',
      light: '#FFFFFF',
    },
  });
  ctx.drawImage(qrCanvas, 0, 0, size, size);

  try {
    const logoImg = await loadCardQrLogoImage();
    const aspect =
      logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0
        ? logoImg.naturalHeight / logoImg.naturalWidth
        : OFFICIAL_LOGO_ASPECT;
    const logoW = Math.round(size * 0.3);
    const logoH = Math.round(logoW * aspect);
    const cx = size / 2;
    const cy = size / 2;
    const pad = Math.max(3, Math.round(size * 0.014));

    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx, cy, logoW / 2 + pad, logoH / 2 + pad, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(logoImg, cx - logoW / 2, cy - logoH / 2, logoW, logoH);
    ctx.restore();
  } catch {
    // Keep QR functional even if logo overlay fails
  }
}

export async function buildBrandedCardQrSvg(
  payload: string,
  foregroundColor: string
): Promise<string> {
  let svgString = await QRCode.toString(payload, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: foregroundColor || '#0054A6',
      light: '#FFFFFF',
    },
  });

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
      const logoOverlay = `
        <ellipse cx="${cx}" cy="${cy}" rx="${logoW / 2 + pad}" ry="${logoH / 2 + pad}" fill="#FFFFFF" />
        <image href="${logoDataUrl}" x="${cx - logoW / 2}" y="${cy - logoH / 2}" width="${logoW}" height="${logoH}" preserveAspectRatio="xMidYMid meet" style="image-rendering:auto" />
      `;
      svgString = svgString.replace('</svg>', `${logoOverlay}</svg>`);
    }
  } catch {
    // Keep SVG clean if asset fails
  }

  return svgString;
}
