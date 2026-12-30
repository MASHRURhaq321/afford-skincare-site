// Shared AFFORD logo artwork: inline SVG for the page, Path2D for the 3D label textures.

export const DISPLAY_FONT = '"Jost", "Futura", "Trebuchet MS", sans-serif';

export const LOGO_PATHS = {
  drop: 'M60 6 C67.5 20 83 33 83 47.5 C83 60.5 72.8 69 60 69 C47.2 69 37 60.5 37 47.5 C37 33 52.5 20 60 6 Z',
  inner: 'M53.5 65.5 C64.5 59 70.5 48 66.5 34.5',
  leafLeft: 'M59 91 C52 77 37 68.5 20 69.5 C21.5 84 36 96 59 91 Z',
  leafRight: 'M61 91 C68 77 83 68.5 100 69.5 C98.5 84 84 96 61 91 Z',
};

export function markSVG(className = '') {
  return `
    <svg class="${className}" viewBox="0 0 120 100" aria-hidden="true" focusable="false">
      <path class="mark-leaf" d="${LOGO_PATHS.leafLeft}" />
      <path class="mark-leaf" d="${LOGO_PATHS.leafRight}" />
      <path d="${LOGO_PATHS.drop}" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" />
      <path d="${LOGO_PATHS.inner}" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" />
    </svg>`;
}

// ---------- Canvas helpers ----------

function measureTracked(ctx, text, tracking) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  return widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
}

export function drawTracked(ctx, text, cx, baseline, tracking, color) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  let x = cx - total / 2;
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, baseline);
    x += widths[i] + tracking;
  });
  ctx.restore();
  return total;
}

export function measureTrackedWidth(ctx, text, tracking) {
  return measureTracked(ctx, text, tracking);
}

function fitDisplayFont(ctx, text, targetWidth, trackingEm, weight, startSize) {
  let size = startSize;
  for (let i = 0; i < 4; i += 1) {
    ctx.font = `${weight} ${size}px ${DISPLAY_FONT}`;
    const width = measureTracked(ctx, text, size * trackingEm);
    size *= targetWidth / width;
  }
  ctx.font = `${weight} ${size}px ${DISPLAY_FONT}`;
  return size;
}

let markPaths;
function getMarkPaths() {
  if (!markPaths) {
    markPaths = {
      drop: new Path2D(LOGO_PATHS.drop),
      inner: new Path2D(LOGO_PATHS.inner),
      leafLeft: new Path2D(LOGO_PATHS.leafLeft),
      leafRight: new Path2D(LOGO_PATHS.leafRight),
    };
  }
  return markPaths;
}

/**
 * Draws the standalone drop + leaf mark. Returns its bottom y coordinate.
 */
export function drawMark(ctx, cx, top, width, { ink = '#111111', leaf = '#A7B6A4' } = {}) {
  const paths = getMarkPaths();
  const scale = width / 120;
  ctx.save();
  ctx.translate(cx - width / 2, top);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = leaf;
  ctx.fill(paths.leafLeft);
  ctx.fill(paths.leafRight);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.stroke(paths.leafLeft);
  ctx.stroke(paths.leafRight);

  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.stroke(paths.drop);
  ctx.lineWidth = 3.6;
  ctx.stroke(paths.inner);
  ctx.restore();

  return top + (width * 100) / 120;
}

/**
 * Draws the full AFFORD® SKINCARE lockup (mark + wordmark + descriptor).
 * Returns the y coordinate of the bottom of the lockup.
 */
export function drawLockup(ctx, { cx, top, width, ink = '#111111', leaf = '#A7B6A4', descriptor = true }) {
  const markWidth = width * 0.3;
  const markBottom = drawMark(ctx, cx, top, markWidth, { ink, leaf });

  let font = '600 100px ' + DISPLAY_FONT;
  ctx.save();
  ctx.font = font;

  const word = 'AFFORD';
  const wordSize = fitDisplayFont(ctx, word, width * 0.95, 0.065, 500, width * 0.25);
  ctx.font = `500 ${wordSize}px ${DISPLAY_FONT}`;
  font = ctx.font;

  const capHeight = ctx.measureText('A').actualBoundingBoxAscent;
  const wordTop = markBottom + width * 0.032;
  const wordBaseline = wordTop + capHeight;
  drawTracked(ctx, word, cx, wordBaseline, wordSize * 0.065, ink);

  // Registered mark, set small and high beside the D.
  const regSize = wordSize * 0.3;
  ctx.font = `500 ${regSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('®', cx + width * 0.475 + wordSize * 0.06, wordTop + capHeight * 0.42);

  let bottom = wordBaseline;
  if (descriptor) {
    const tag = 'SKINCARE';
    const tagSize = fitDisplayFont(ctx, tag, width * 0.4, 0.44, 500, width * 0.055);
    ctx.font = `500 ${tagSize}px ${DISPLAY_FONT}`;
    const tagCap = ctx.measureText('S').actualBoundingBoxAscent;
    bottom = wordTop + capHeight + width * 0.04 + tagCap;
    drawTracked(ctx, tag, cx, bottom, tagSize * 0.44, ink);
  }

  ctx.restore();
  return bottom;
}
