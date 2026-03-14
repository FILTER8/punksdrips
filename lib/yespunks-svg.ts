import type { GridPayload } from "@/lib/yespunks-api";

export function randomInt(maxExclusive: number) {
  return Math.floor(Math.random() * maxExclusive);
}

export function gridToSvgDataUrl(grid: GridPayload, scale = 28) {
  const { w, h, palette, idx } = grid;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${
      h * scale
    }" shape-rendering="crispEdges" style="image-rendering:pixelated;shape-rendering:crispEdges">`
  );
  parts.push(`<rect width="${w}" height="${h}" fill="#ffffff"/>`);

  for (let i = 0; i < idx.length; i++) {
    const pi = idx[i] ?? -1;
    if (pi < 0) continue;

    const x = i % w;
    const y = Math.floor(i / w);
    const hex = palette[pi] ?? "#000000";
    parts.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${hex}"/>`);
  }

  parts.push(`</svg>`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(parts.join(""))}`;
}

export async function downloadPngFromSvgDataUrl(svgDataUrl: string, outName: string) {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.decoding = "async";
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("Failed to load svg image"));
    im.src = svgDataUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  const pngUrl = canvas.toDataURL("image/png");

  const a = document.createElement("a");
  a.href = pngUrl;
  a.download = outName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}