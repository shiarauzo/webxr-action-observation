/**
 * Word-wrap canvas text so VR plates never clip glyphs.
 * If a single word is wider than maxWidth, it is broken at grapheme boundaries.
 */
export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const pieces = breakWord(ctx, word, maxWidth);
      for (const piece of pieces) {
        const next = current ? `${current} ${piece}` : piece;
        if (ctx.measureText(next).width <= maxWidth) {
          current = next;
        } else {
          if (current) lines.push(current);
          current = piece;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function breakWord(ctx: CanvasRenderingContext2D, word: string, maxWidth: number): string[] {
  if (ctx.measureText(word).width <= maxWidth) return [word];
  const chars = [...word];
  const out: string[] = [];
  let buf = "";
  for (const ch of chars) {
    const next = buf + ch;
    if (buf && ctx.measureText(next).width > maxWidth) {
      out.push(buf);
      buf = ch;
    } else {
      buf = next;
    }
  }
  if (buf) out.push(buf);
  return out;
}

export function layoutPlate(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  opts: {
    width: number;
    height: number;
    padding: number;
    font: string;
    lineHeight: number;
    fill?: string;
    bg?: string;
  }
): { drawn: string[]; fontPx: number } {
  const pad = opts.padding;
  const maxW = opts.width - pad * 2;
  const maxH = opts.height - pad * 2;
  let fontPx = Number.parseInt(opts.font, 10) || 36;
  const family = opts.font.replace(/^\d+px\s+/, "");

  const wrapAll = (px: number) => {
    ctx.font = `600 ${px}px ${family}`;
    const lh = Math.round(px * (opts.lineHeight / (Number.parseInt(opts.font, 10) || px)));
    const wrapped: string[] = [];
    for (const line of lines) wrapped.push(...wrapText(ctx, line, maxW));
    return { wrapped, lh };
  };

  let { wrapped, lh } = wrapAll(fontPx);
  while (wrapped.length * lh > maxH && fontPx > 22) {
    fontPx -= 2;
    ({ wrapped, lh } = wrapAll(fontPx));
  }
  while (wrapped.length * lh > maxH && wrapped.length > 1) {
    wrapped.pop();
  }

  ctx.clearRect(0, 0, opts.width, opts.height);
  ctx.fillStyle = opts.bg ?? "rgba(12, 14, 18, 0.92)";
  roundRect(ctx, 0, 0, opts.width, opts.height, 48);
  ctx.fill();

  ctx.fillStyle = opts.fill ?? "#f4f1ea";
  ctx.font = `600 ${fontPx}px ${family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const totalH = wrapped.length * lh;
  const startY = opts.height / 2 - totalH / 2 + lh / 2;
  for (let i = 0; i < wrapped.length; i += 1) {
    const y = startY + i * lh;
    if (y - lh / 2 < pad - 2 || y + lh / 2 > opts.height - pad + 2) continue;
    ctx.fillText(wrapped[i]!, opts.width / 2, y, maxW);
  }
  return { drawn: wrapped, fontPx };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
