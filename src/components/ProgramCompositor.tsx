import React, { useEffect, useRef } from 'react';
import type {
  CameraSlot,
  LogoConfig,
  LowerThirdConfig,
  PhotoOverlaySlot,
  PipConfig,
  TextOverlayConfig,
  TransitionStyle,
} from '../types/studio';
import { STUDIO_ASSETS } from '../utils/studioStorage';
import { drawCoverImage, drawSmpteColorBars, drawStandbyFrame } from '../utils/testPattern';

interface ProgramCompositorProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  slots: CameraSlot[];
  videoElementsRef: React.RefObject<Record<number, HTMLVideoElement | null>>;
  imageElementsRef: React.RefObject<Record<number, HTMLImageElement | null>>;
  programSlot: number;
  previewSlot: number;
  transitionStyle: TransitionStyle;
  transitionProgress: number; // 0 = full programSlot, 1 = full previewSlot
  pip: PipConfig;
  photoOverlays: PhotoOverlaySlot[];
  lowerThird: LowerThirdConfig;
  logo: LogoConfig;
  textOverlay: TextOverlayConfig;
  className?: string;
}

function drawSlotContent(
  ctx: CanvasRenderingContext2D,
  slot: CameraSlot | undefined,
  videoEls: Record<number, HTMLVideoElement | null>,
  imageEls: Record<number, HTMLImageElement | null>,
  slateImg: HTMLImageElement | null,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  timeSec: number,
): void {
  if (!slot) {
    drawStandbyFrame(ctx, dw, dh, 0, 'Unassigned', slateImg);
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.translate(dx, dy);

  const zoom = Math.min(4, Math.max(1, slot.zoom ?? 1));
  const applyZoom = () => {
    if (zoom > 1.001) {
      ctx.translate(dw / 2, dh / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-dw / 2, -dh / 2);
    }
  };

  if (slot.sourceType === 'pattern') {
    applyZoom();
    drawSmpteColorBars(ctx, dw, dh, `CAM ${slot.slot} · ${slot.name}`, timeSec);
  } else if (slot.sourceType === 'image') {
    const img = imageEls[slot.slot];
    if (img && img.complete && img.naturalWidth > 0) {
      applyZoom();
      drawCoverImage(ctx, img, 0, 0, dw, dh, false);
    } else {
      drawStandbyFrame(ctx, dw, dh, slot.slot, slot.name, slateImg);
    }
  } else if (
    slot.sourceType === 'builtin' ||
    slot.sourceType === 'remote' ||
    slot.sourceType === 'media'
  ) {
    const video = videoEls[slot.slot];
    if (video && video.readyState >= 2 && video.videoWidth > 0) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, dw, dh);
      applyZoom();
      drawCoverImage(ctx, video, 0, 0, dw, dh, Boolean(slot.mirror));
    } else {
      drawStandbyFrame(ctx, dw, dh, slot.slot, slot.name, slateImg);
    }
  } else {
    drawStandbyFrame(ctx, dw, dh, slot.slot, slot.name, slateImg);
  }

  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export const ProgramCompositor: React.FC<ProgramCompositorProps> = ({
  canvasRef,
  slots,
  videoElementsRef,
  imageElementsRef,
  programSlot,
  previewSlot,
  transitionStyle,
  transitionProgress,
  pip,
  photoOverlays,
  lowerThird,
  logo,
  textOverlay,
  className = '',
}) => {
  const propsRef = useRef({
    slots,
    programSlot,
    previewSlot,
    transitionStyle,
    transitionProgress,
    pip,
    photoOverlays,
    lowerThird,
    logo,
    textOverlay,
  });
  propsRef.current = {
    slots,
    programSlot,
    previewSlot,
    transitionStyle,
    transitionProgress,
    pip,
    photoOverlays,
    lowerThird,
    logo,
    textOverlay,
  };

  const slateImgRef = useRef<HTMLImageElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const logoUrlRef = useRef<string>('');
  const photoCacheRef = useRef<Record<number, { url: string; img: HTMLImageElement; alpha: number }>>({});
  const ltAnimRef = useRef<number>(0);
  const tickerOffsetRef = useRef<number>(0);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Preload studio standby slate image
  useEffect(() => {
    const img = new Image();
    img.src = STUDIO_ASSETS.standbySlate;
    slateImgRef.current = img;

    const off = document.createElement('canvas');
    off.width = 1280;
    off.height = 720;
    offscreenCanvasRef.current = off;
  }, []);

  // Preload active logo image
  useEffect(() => {
    if (!logo.imageUrl || logo.imageUrl === logoUrlRef.current) return;
    logoUrlRef.current = logo.imageUrl;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = logo.imageUrl;
    logoImgRef.current = img;
  }, [logo.imageUrl]);

  // Preload all 4 photo overlay images
  useEffect(() => {
    for (const slot of photoOverlays) {
      if (!slot.imageUrl) {
        delete photoCacheRef.current[slot.id];
        continue;
      }
      const existing = photoCacheRef.current[slot.id];
      if (!existing || existing.url !== slot.imageUrl) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = slot.imageUrl;
        photoCacheRef.current[slot.id] = {
          url: slot.imageUrl,
          img,
          alpha: existing?.alpha ?? 0,
        };
      }
    }
  }, [photoOverlays]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const timeSec = (now - startTs) / 1000;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const off = offscreenCanvasRef.current;
        const offCtx = off?.getContext('2d');
        if (ctx && off && offCtx) {
          const W = canvas.width;
          const H = canvas.height;
          const p = propsRef.current;
          const videoEls = videoElementsRef.current || {};
          const imageEls = imageElementsRef.current || {};

          const pgmCam = p.slots.find((s) => s.slot === p.programSlot);
          const pvwCam = p.slots.find((s) => s.slot === p.previewSlot);
          const t = Math.max(0, Math.min(1, p.transitionProgress));

          // 1. Base Program & Animated Scene Transition Layer
          ctx.clearRect(0, 0, W, H);
          if (t <= 0.001 || p.transitionStyle === 'cut') {
            drawSlotContent(ctx, t >= 0.999 ? pvwCam : pgmCam, videoEls, imageEls, slateImgRef.current, 0, 0, W, H, timeSec);
          } else if (t >= 0.999) {
            drawSlotContent(ctx, pvwCam, videoEls, imageEls, slateImgRef.current, 0, 0, W, H, timeSec);
          } else if (p.transitionStyle === 'mix') {
            drawSlotContent(ctx, pgmCam, videoEls, imageEls, slateImgRef.current, 0, 0, W, H, timeSec);
            offCtx.clearRect(0, 0, W, H);
            drawSlotContent(offCtx, pvwCam, videoEls, imageEls, slateImgRef.current, 0, 0, W, H, timeSec);
            ctx.save();
            ctx.globalAlpha = t;
            ctx.drawImage(off, 0, 0, W, H);
            ctx.restore();
          } else if (p.transitionStyle === 'wipe') {
            drawSlotContent(ctx, pgmCam, videoEls, imageEls, slateImgRef.current, 0, 0, W, H, timeSec);
            const wipeX = Math.round(W * t);
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, wipeX, H);
            ctx.clip();
            drawSlotContent(ctx, pvwCam, videoEls, imageEls, slateImgRef.current, 0, 0, W, H, timeSec);
            ctx.restore();
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.fillRect(wipeX - 2, 0, 4, H);
          } else if (p.transitionStyle === 'dip') {
            if (t < 0.5) {
              drawSlotContent(ctx, pgmCam, videoEls, imageEls, slateImgRef.current, 0, 0, W, H, timeSec);
              ctx.fillStyle = `rgba(0,0,0,${t * 2})`;
              ctx.fillRect(0, 0, W, H);
            } else {
              drawSlotContent(ctx, pvwCam, videoEls, imageEls, slateImgRef.current, 0, 0, W, H, timeSec);
              ctx.fillStyle = `rgba(0,0,0,${(1 - t) * 2})`;
              ctx.fillRect(0, 0, W, H);
            }
          }

          // 2. Picture-in-Picture (PiP) Overlay Layer
          if (p.pip.enabled) {
            const pipCam = p.slots.find((s) => s.slot === p.pip.sourceSlot);
            const sizeRatio = p.pip.size === 'small' ? 0.24 : p.pip.size === 'medium' ? 0.32 : 0.4;
            const pipW = Math.round(W * sizeRatio);
            const pipH = Math.round((pipW * 9) / 16);
            const pad = 28;
            const pipX = p.pip.corner.includes('left') ? pad : W - pipW - pad;
            const pipY = p.pip.corner.includes('top')
              ? pad
              : H - pipH - (p.textOverlay.visible && p.textOverlay.mode === 'ticker' ? 68 : pad);

            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.6)';
            ctx.shadowBlur = 18;
            ctx.shadowOffsetY = 6;
            drawRoundedRect(ctx, pipX, pipY, pipW, pipH, 8);
            ctx.fillStyle = '#000';
            ctx.fill();
            ctx.restore();

            ctx.save();
            drawRoundedRect(ctx, pipX, pipY, pipW, pipH, 8);
            ctx.clip();
            drawSlotContent(ctx, pipCam, videoEls, imageEls, slateImgRef.current, pipX, pipY, pipW, pipH, timeSec);
            if (p.pip.showLabel && pipCam) {
              ctx.fillStyle = 'rgba(11,13,16,0.78)';
              ctx.fillRect(pipX + 8, pipY + 8, 92, 22);
              ctx.fillStyle = '#f4f4f5';
              ctx.font = '600 12px "IBM Plex Mono", monospace';
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(`CAM ${pipCam.slot}`, pipX + 16, pipY + 19);
            }
            ctx.restore();

            ctx.save();
            drawRoundedRect(ctx, pipX, pipY, pipW, pipH, 8);
            ctx.strokeStyle = p.pip.borderColor || '#ffffff';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();
          }

          // 3. Logo Overlay Layer
          if (p.logo.visible && logoImgRef.current && logoImgRef.current.complete && logoImgRef.current.naturalWidth > 0) {
            const baseSize = 86 * p.logo.scale;
            const aspect = logoImgRef.current.naturalWidth / logoImgRef.current.naturalHeight;
            const logoW = aspect >= 1 ? baseSize : baseSize * aspect;
            const logoH = aspect >= 1 ? baseSize / aspect : baseSize;
            const pad = 28;
            const lx = p.logo.corner.includes('left') ? pad : W - logoW - pad;
            const ly = p.logo.corner.includes('top')
              ? pad
              : H - logoH - (p.textOverlay.visible && p.textOverlay.mode === 'ticker' ? 66 : pad);

            ctx.save();
            ctx.globalAlpha = p.logo.opacity;
            drawRoundedRect(ctx, lx, ly, logoW, logoH, 8);
            ctx.clip();
            ctx.drawImage(logoImgRef.current, lx, ly, logoW, logoH);
            ctx.restore();
          }

          // 4. Lower Third Overlay Layer (animated slide-in/fade)
          const ltTarget = p.lowerThird.visible ? 1 : 0;
          ltAnimRef.current += (ltTarget - ltAnimRef.current) * Math.min(1, dt * 10);
          if (ltAnimRef.current > 0.01) {
            const ease = ltAnimRef.current;
            const slideX = (1 - ease) * -60;
            const baseY = p.textOverlay.visible && p.textOverlay.mode === 'ticker' ? H - 156 : H - 122;
            const barX = 40 + slideX;

            ctx.save();
            ctx.globalAlpha = ease;

            // Measure text for crisp adaptive width
            ctx.font = '700 28px "Outfit", sans-serif';
            const speakerW = ctx.measureText(p.lowerThird.speakerName || 'Speaker Name').width;
            ctx.font = '500 16px "DM Sans", sans-serif';
            const roleW = ctx.measureText(p.lowerThird.speakerRole || '').width;
            ctx.font = '600 13px "IBM Plex Mono", monospace';
            const churchW = ctx.measureText((p.lowerThird.churchName || '').toUpperCase()).width;
            const boxW = Math.max(320, Math.min(W - 120, Math.max(speakerW, roleW, churchW) + 64));

            if (p.lowerThird.style === 'broadcast-bar') {
              // Top accent church label strip
              ctx.fillStyle = p.lowerThird.accentColor || '#D97706';
              ctx.fillRect(barX, baseY - 26, Math.max(160, churchW + 28), 26);
              ctx.fillStyle = '#0b0d10';
              ctx.font = '600 13px "IBM Plex Mono", monospace';
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText((p.lowerThird.churchName || '').toUpperCase(), barX + 14, baseY - 12);

              // Main dark translucent lower third plate
              ctx.fillStyle = 'rgba(11, 13, 16, 0.88)';
              ctx.fillRect(barX, baseY, boxW, 74);
              ctx.fillStyle = p.lowerThird.accentColor || '#D97706';
              ctx.fillRect(barX, baseY, 6, 74);

              ctx.fillStyle = '#ffffff';
              ctx.font = '700 28px "Outfit", sans-serif';
              ctx.fillText(p.lowerThird.speakerName || 'Speaker Name', barX + 24, baseY + 26);

              ctx.fillStyle = '#d4d4d8';
              ctx.font = '500 16px "DM Sans", sans-serif';
              ctx.fillText(p.lowerThird.speakerRole || '', barX + 24, baseY + 54);
            } else {
              // Minimal card style
              drawRoundedRect(ctx, barX, baseY - 6, boxW, 84, 8);
              ctx.fillStyle = 'rgba(18, 21, 27, 0.88)';
              ctx.fill();
              ctx.strokeStyle = 'rgba(255,255,255,0.16)';
              ctx.lineWidth = 1.5;
              ctx.stroke();

              ctx.fillStyle = p.lowerThird.accentColor || '#D97706';
              ctx.font = '600 13px "IBM Plex Mono", monospace';
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText((p.lowerThird.churchName || '').toUpperCase(), barX + 22, baseY + 14);

              ctx.fillStyle = '#ffffff';
              ctx.font = '700 26px "Outfit", sans-serif';
              ctx.fillText(p.lowerThird.speakerName || 'Speaker Name', barX + 22, baseY + 42);

              ctx.fillStyle = '#a1a1aa';
              ctx.font = '500 15px "DM Sans", sans-serif';
              ctx.fillText(p.lowerThird.speakerRole || '', barX + 22, baseY + 65);
            }

            ctx.restore();
          }

          // 5. Text / Announcement Overlay Layer
          if (p.textOverlay.visible && p.textOverlay.text.trim()) {
            if (p.textOverlay.mode === 'ticker') {
              const barH = 44;
              const barY = H - barH;
              ctx.fillStyle = 'rgba(11, 13, 16, 0.92)';
              ctx.fillRect(0, barY, W, barH);
              ctx.fillStyle = p.lowerThird.accentColor || '#D97706';
              ctx.fillRect(0, barY, W, 2);

              const badgeW = p.textOverlay.subText ? 156 : 0;
              ctx.save();
              ctx.beginPath();
              ctx.rect(badgeW, barY, W - badgeW, barH);
              ctx.clip();

              ctx.font = '500 18px "DM Sans", sans-serif';
              const textStr = `${p.textOverlay.text}      ·      `;
              const textW = Math.max(200, ctx.measureText(textStr).width);
              tickerOffsetRef.current = (tickerOffsetRef.current + dt * (p.textOverlay.speed || 75)) % textW;

              ctx.fillStyle = '#f4f4f5';
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              let drawX = badgeW - tickerOffsetRef.current;
              while (drawX < W + textW) {
                ctx.fillText(textStr, drawX, barY + barH / 2 + 1);
                drawX += textW;
              }
              ctx.restore();

              if (p.textOverlay.subText) {
                ctx.fillStyle = p.lowerThird.accentColor || '#D97706';
                ctx.fillRect(0, barY, badgeW, barH);
                ctx.fillStyle = '#0b0d10';
                ctx.font = '600 13px "IBM Plex Mono", monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(p.textOverlay.subText.slice(0, 18), badgeW / 2, barY + barH / 2 + 1);
              }
            } else {
              // Centered top/bottom banner overlay
              const bannerY = 34;
              ctx.font = '600 22px "Outfit", sans-serif';
              const mainW = ctx.measureText(p.textOverlay.text).width;
              const bw = Math.min(W - 140, mainW + 56);
              const bx = (W - bw) / 2;
              const bh = p.textOverlay.subText ? 70 : 48;

              ctx.save();
              drawRoundedRect(ctx, bx, bannerY, bw, bh, 6);
              ctx.fillStyle = 'rgba(11, 13, 16, 0.88)';
              ctx.fill();
              ctx.strokeStyle = p.lowerThird.accentColor || '#D97706';
              ctx.lineWidth = 2;
              ctx.stroke();

              ctx.fillStyle = '#f4f4f5';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(
                p.textOverlay.text,
                W / 2,
                p.textOverlay.subText ? bannerY + 26 : bannerY + bh / 2 + 1,
                bw - 32,
              );
              if (p.textOverlay.subText) {
                ctx.fillStyle = '#d4d4d8';
                ctx.font = '500 14px "IBM Plex Mono", monospace';
                ctx.fillText(p.textOverlay.subText, W / 2, bannerY + 51, bw - 32);
              }
              ctx.restore();
            }
          }

          // 6. Top Layer: Four Photo Overlay Spaces (always drawn ahead of Logo, Lower Thirds, and Slider/Ticker Text)
          for (const po of p.photoOverlays) {
            const cached = photoCacheRef.current[po.id];
            if (!cached) continue;
            const targetAlpha = po.visible ? 1 : 0;
            cached.alpha += (targetAlpha - cached.alpha) * Math.min(1, dt * 12);
            if (cached.alpha <= 0.01) continue;
            const img = cached.img;
            if (!img.complete || !img.naturalWidth || !img.naturalHeight) continue;

            const finalAlpha = cached.alpha * (po.opacity ?? 1);
            ctx.save();
            ctx.globalAlpha = finalAlpha;

            if (po.layout === 'full') {
              // Edge-to-edge softened backdrop so non-16:9 photos fill the entire screen cleanly
              ctx.fillStyle = '#000';
              ctx.fillRect(0, 0, W, H);
              const imgRatio = img.naturalWidth / img.naturalHeight;
              const canvasRatio = W / H;

              if (Math.abs(imgRatio - canvasRatio) > 0.03) {
                ctx.save();
                ctx.filter = 'blur(26px) brightness(0.45)';
                drawCoverImage(ctx, img, -24, -24, W + 48, H + 48, false);
                ctx.restore();
              }

              // Draw the entire uploaded photo uncropped & fitted cleanly inside the full 16:9 screen
              let dw = W;
              let dh = H;
              if (imgRatio > canvasRatio) {
                dh = W / imgRatio;
              } else {
                dw = H * imgRatio;
              }
              ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
            } else if (po.layout === 'center-card') {
              const maxW = W * Math.min(0.88, Math.max(0.28, po.scale || 0.65));
              const maxH = H * Math.min(0.82, Math.max(0.28, po.scale || 0.65));
              const imgRatio = img.naturalWidth / img.naturalHeight;
              let dw = maxW;
              let dh = dw / imgRatio;
              if (dh > maxH) {
                dh = maxH;
                dw = dh * imgRatio;
              }
              const dx = (W - dw) / 2;
              const dy = (H - dh) / 2;

              ctx.shadowColor = 'rgba(0,0,0,0.65)';
              ctx.shadowBlur = 28;
              ctx.shadowOffsetY = 10;
              drawRoundedRect(ctx, dx, dy, dw, dh, 10);
              ctx.fillStyle = '#000';
              ctx.fill();
              ctx.shadowBlur = 0;
              ctx.shadowOffsetY = 0;

              ctx.save();
              drawRoundedRect(ctx, dx, dy, dw, dh, 10);
              ctx.clip();
              ctx.drawImage(img, dx, dy, dw, dh);
              ctx.restore();

              drawRoundedRect(ctx, dx, dy, dw, dh, 10);
              ctx.strokeStyle = 'rgba(255,255,255,0.28)';
              ctx.lineWidth = 2;
              ctx.stroke();
            } else {
              // Corner overlay (TR, TL, BR, BL)
              const maxW = W * Math.min(0.55, Math.max(0.18, po.scale || 0.36));
              const maxH = H * Math.min(0.55, Math.max(0.18, po.scale || 0.36));
              const imgRatio = img.naturalWidth / img.naturalHeight;
              let dw = maxW;
              let dh = dw / imgRatio;
              if (dh > maxH) {
                dh = maxH;
                dw = dh * imgRatio;
              }
              const pad = 28;
              const isLeft = po.layout === 'corner-tl' || po.layout === 'corner-bl';
              const isTop = po.layout === 'corner-tl' || po.layout === 'corner-tr';
              const dx = isLeft ? pad : W - dw - pad;
              const dy = isTop ? pad : H - dh - pad;

              ctx.shadowColor = 'rgba(0,0,0,0.55)';
              ctx.shadowBlur = 18;
              ctx.shadowOffsetY = 6;
              drawRoundedRect(ctx, dx, dy, dw, dh, 8);
              ctx.fillStyle = 'rgba(0,0,0,0.15)';
              ctx.fill();
              ctx.shadowBlur = 0;
              ctx.shadowOffsetY = 0;

              ctx.save();
              drawRoundedRect(ctx, dx, dy, dw, dh, 8);
              ctx.clip();
              ctx.drawImage(img, dx, dy, dw, dh);
              ctx.restore();

              drawRoundedRect(ctx, dx, dy, dw, dh, 8);
              ctx.strokeStyle = 'rgba(255,255,255,0.25)';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }

            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [canvasRef, videoElementsRef, imageElementsRef]);

  return (
    <canvas
      ref={canvasRef}
      width={1280}
      height={720}
      className={`block w-full h-full object-contain bg-black ${className}`}
    />
  );
};
