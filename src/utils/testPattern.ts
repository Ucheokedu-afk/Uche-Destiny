/**
 * Draws authentic SMPTE-style broadcast color bars & slate onto a canvas.
 * Useful for camera check, aspect-ratio framing, and audio/video switcher calibration.
 */
export function drawSmpteColorBars(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
  timeSec: number,
): void {
  const topColors = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
  const midColors = ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'];

  const topH = Math.round(height * 0.67);
  const midH = Math.round(height * 0.08);
  const botH = height - topH - midH;
  const barW = width / 7;

  topColors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.floor(i * barW), 0, Math.ceil(barW) + 1, topH);
  });

  midColors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.floor(i * barW), topH, Math.ceil(barW) + 1, midH);
  });

  const botY = topH + midH;
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, botY, width, botH);
  ctx.fillStyle = '#00214c';
  ctx.fillRect(0, botY, width * 0.178, botH);
  ctx.fillStyle = '#f4f4f5';
  ctx.fillRect(width * 0.178, botY, width * 0.178, botH);
  ctx.fillStyle = '#32006a';
  ctx.fillRect(width * 0.356, botY, width * 0.178, botH);

  // Subtle moving sync bar so operator sees compositor is live at 30fps
  const sweepX = ((timeSec * 0.18) % 1) * width;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(sweepX, 0, Math.max(3, width * 0.004), height);

  // Clean center slate label
  const boxW = width * 0.42;
  const boxH = height * 0.18;
  const boxX = (width - boxW) / 2;
  const boxY = (height - boxH) / 2;
  ctx.fillStyle = 'rgba(11, 13, 16, 0.88)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = Math.max(1, width * 0.002);
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = '#f4f4f5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(height * 0.055)}px "Outfit", sans-serif`;
  ctx.fillText(label, width / 2, boxY + boxH * 0.38);

  const secs = Math.floor(timeSec);
  const hh = String(Math.floor(secs / 3600)).padStart(2, '0');
  const mm = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `500 ${Math.round(height * 0.032)}px "IBM Plex Mono", monospace`;
  ctx.fillText(`TEST PATTERN  ·  ${hh}:${mm}:${ss}`, width / 2, boxY + boxH * 0.72);
}

/**
 * Draws clean standby frame when a camera slot has no connected source yet.
 */
export function drawStandbyFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  slot: number,
  name: string,
  slateImg: HTMLImageElement | null,
): void {
  if (slateImg && slateImg.complete && slateImg.naturalWidth > 0) {
    drawCoverImage(ctx, slateImg, 0, 0, width, height);
    ctx.fillStyle = 'rgba(11, 13, 16, 0.48)';
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = '#0f1217';
    ctx.fillRect(0, 0, width, height);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = Math.max(1, width * 0.0015);
  const margin = Math.round(width * 0.05);
  ctx.strokeRect(margin, margin, width - margin * 2, height - margin * 2);

  ctx.fillStyle = '#71717a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(height * 0.06)}px "Outfit", sans-serif`;
  ctx.fillText(`CAM ${slot}`, width / 2, height * 0.44);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = `400 ${Math.round(height * 0.032)}px "DM Sans", sans-serif`;
  ctx.fillText(`${name}  ·  No Signal`, width / 2, height * 0.54);
}

export function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror = false,
): void {
  let sw = 0;
  let sh = 0;
  if (source instanceof HTMLVideoElement) {
    sw = source.videoWidth;
    sh = source.videoHeight;
  } else if (source instanceof HTMLImageElement) {
    sw = source.naturalWidth;
    sh = source.naturalHeight;
  } else {
    sw = source.width;
    sh = source.height;
  }
  if (!sw || !sh) return;

  const targetRatio = dw / dh;
  const sourceRatio = sw / sh;
  let sx = 0;
  let sy = 0;
  let cropW = sw;
  let cropH = sh;

  if (sourceRatio > targetRatio) {
    cropW = sh * targetRatio;
    sx = (sw - cropW) / 2;
  } else {
    cropH = sw / targetRatio;
    sy = (sh - cropH) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, dw, dh);
  } else {
    ctx.drawImage(source, sx, sy, cropW, cropH, dx, dy, dw, dh);
  }
  ctx.restore();
}
