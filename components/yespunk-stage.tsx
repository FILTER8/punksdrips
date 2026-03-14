"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download } from "lucide-react";
import { downloadPngFromSvgDataUrl, randomInt } from "@/lib/yespunks-svg";

const SUPPLY = 10000;
const SOURCE_GRID = 24;
const STAGE_GRID = 128;
const SCALE = 6;
const DRIP_TICK_MS = 90;

const MIN_PUNK_SIZE = 24;
const MAX_PUNK_SIZE = 128;
const MIN_DRIPS_PER_PIXEL = 1;
const MAX_DRIPS_PER_PIXEL = 4;

type GridPayload = {
  width: number;
  height: number;
  pixels: string[][];
};

type PaletteApiPayload = {
  w?: number;
  h?: number;
  palette?: unknown;
  idx?: unknown;
};

type ToolMode = "paint" | "drag";

type BgOption = {
  value: string;
};

type DripLane = {
  lane: number;
  length: number;
  speed: number;
  progress: number;
};

type DripCell = {
  sourceX: number;
  sourceY: number;
  color: string;
  laneCount: number;
  lanes: DripLane[];
};

const BACKGROUNDS: BgOption[] = [
  { value: "#FFFFFF" },
  { value: "#000000" },
  { value: "#E3E5E4" },
  { value: "#638596" },
];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function rgbaToHex(r: number, g: number, b: number) {
  return (
    "#" +
    [r, g, b]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function normalizeHex(hex: string) {
  return hex.trim().toUpperCase();
}

function isBlockedDripColor(color: string, background: string) {
  const c = normalizeHex(color);
  const bg = normalizeHex(background);
  return c === "#FFFFFF" || c === bg;
}

function rand(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

function gridToTransparentSvgDataUrl(grid: GridPayload, scale: number) {
  const { width, height, pixels } = grid;
  const rects: string[] = [];

  for (let y = 0; y < height; y++) {
    const row = pixels[y];
    if (!row) continue;

    for (let x = 0; x < width; x++) {
      const color = row[x];
      if (!color || color === "transparent") continue;

      rects.push(
        `<rect x="${x}" y="${y}" width="1" height="1" fill="${color}" />`
      );
    }
  }

  const svg = `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 ${width} ${height}"
      width="${width * scale}"
      height="${height * scale}"
      shape-rendering="crispEdges"
      style="image-rendering:pixelated;shape-rendering:crispEdges"
    >
      ${rects.join("")}
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildDripOverlaySvg(params: {
  drips: Record<string, DripCell>;
  stageGrid: number;
  sourceGrid: number;
  punkSize: number;
  offsetX: number;
  offsetY: number;
  scale: number;
}) {
  const { drips, stageGrid, sourceGrid, punkSize, offsetX, offsetY, scale } =
    params;

  const cellSize = punkSize / sourceGrid;
  const rects: string[] = [];

  for (const dripCell of Object.values(drips)) {
    const baseX = offsetX + dripCell.sourceX * cellSize;
    const baseY = offsetY + dripCell.sourceY * cellSize;

    const laneCount = Math.max(1, dripCell.laneCount);
    const laneWidth = cellSize / laneCount;
    const stepHeight = cellSize / laneCount;

    for (const lane of dripCell.lanes) {
      const laneX = baseX + lane.lane * laneWidth;

      for (let i = 1; i <= lane.length; i++) {
        const yy = baseY + i * stepHeight;
        if (yy >= stageGrid) break;

        rects.push(
          `<rect
            x="${laneX * scale}"
            y="${yy * scale}"
            width="${Math.max(laneWidth * scale, 1)}"
            height="${Math.max(stepHeight * scale, 1)}"
            fill="${dripCell.color}"
            shape-rendering="crispEdges"
            opacity="0.98"
          />`
        );
      }
    }
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg"
         width="${stageGrid * scale}"
         height="${stageGrid * scale}"
         viewBox="0 0 ${stageGrid * scale} ${stageGrid * scale}">
      ${rects.join("")}
    </svg>
  `.trim();
}

function buildCompositeSvgDataUrl(params: {
  baseImageUrl: string;
  drips: Record<string, DripCell>;
  background: string;
  stageGrid: number;
  sourceGrid: number;
  punkSize: number;
  offsetX: number;
  offsetY: number;
  scale: number;
}) {
  const {
    baseImageUrl,
    drips,
    background,
    stageGrid,
    sourceGrid,
    punkSize,
    offsetX,
    offsetY,
    scale,
  } = params;

  const overlaySvg = buildDripOverlaySvg({
    drips,
    stageGrid,
    sourceGrid,
    punkSize,
    offsetX,
    offsetY,
    scale,
  });

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg"
         width="${stageGrid * scale}"
         height="${stageGrid * scale}"
         viewBox="0 0 ${stageGrid * scale} ${stageGrid * scale}">
      <rect width="100%" height="100%" fill="${background}" />
      <image
        href="${baseImageUrl}"
        x="${offsetX * scale}"
        y="${offsetY * scale}"
        width="${punkSize * scale}"
        height="${punkSize * scale}"
        preserveAspectRatio="none"
      />
      <image
        href="data:image/svg+xml;charset=utf-8,${encodeURIComponent(overlaySvg)}"
        x="0"
        y="0"
        width="${stageGrid * scale}"
        height="${stageGrid * scale}"
        preserveAspectRatio="none"
      />
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { cache: "no-store" });

  if (!res.ok) {
    throw new Error(`Failed to load (${res.status}): ${url}`);
  }

  return res.json();
}

function parsePalettePayload(payload: PaletteApiPayload): GridPayload {
  const width = payload.w;
  const height = payload.h;
  const palette = payload.palette;
  const idx = payload.idx;

  if (typeof width !== "number" || typeof height !== "number") {
    throw new Error("Pixel payload missing w/h");
  }

  if (!Array.isArray(palette)) {
    throw new Error("Pixel payload missing palette");
  }

  if (!Array.isArray(idx)) {
    throw new Error("Pixel payload missing idx");
  }

  const expected = width * height;
  if (idx.length < expected) {
    throw new Error(`Pixel idx too short (${idx.length}/${expected})`);
  }

  const pixels: string[][] = [];

  for (let y = 0; y < height; y++) {
    const row: string[] = [];

    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const colorIndex = idx[i];

      if (colorIndex === -1 || colorIndex === null || colorIndex === undefined) {
        row.push("transparent");
        continue;
      }

      const rawColor = palette[colorIndex];

      if (typeof rawColor !== "string" || rawColor.length === 0) {
        row.push("transparent");
        continue;
      }

      const hex = normalizeHex(rawColor);
      row.push(hex === "#FFFFFF" ? "transparent" : hex);
    }

    pixels.push(row);
  }

  return { width, height, pixels };
}

async function fetchPunkPixels(tokenId: number): Promise<GridPayload> {
  const payload = (await fetchJson(
    `https://api.yespunks.xyz/api/punks/${tokenId}/pixels`
  )) as PaletteApiPayload;

  return parsePalettePayload(payload);
}

async function fetchYesPunkPixels(tokenId: number): Promise<GridPayload> {
  const payload = (await fetchJson(
    `https://api.yespunks.xyz/api/yespunks/${tokenId}/pixels`
  )) as PaletteApiPayload;

  return parsePalettePayload(payload);
}

export default function YesDripsStage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hiddenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activePaintRef = useRef<{
    sourceX: number;
    sourceY: number;
    lane: number;
  } | null>(null);

  const dragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);

  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const [tokenId, setTokenId] = useState<number | null>(null);
  const [imageUrl, setImageUrl] = useState<string>("");
  const [loadingImg, setLoadingImg] = useState<boolean>(false);
  const [imgError, setImgError] = useState<string>("");

  const [drips, setDrips] = useState<Record<string, DripCell>>({});
  const [background, setBackground] = useState<string>("#FFFFFF");
  const [punkSize, setPunkSize] = useState<number>(113);
  const [useOriginalPixels, setUseOriginalPixels] = useState(false);
  const [toolMode, setToolMode] = useState<ToolMode>("paint");
  const [dripsPerPixel, setDripsPerPixel] = useState<number>(1);

  const [offsetX, setOffsetX] = useState<number>(
    Math.floor((STAGE_GRID - 113) / 2)
  );
  const [offsetY, setOffsetY] = useState<number>(
    Math.floor((STAGE_GRID - 113) / 2)
  );

  useEffect(() => {
    setTokenId(randomInt(SUPPLY));
  }, []);

  const cellSize = useMemo(() => punkSize / SOURCE_GRID, [punkSize]);

  const hasImage = imageUrl.length > 0;
  const showInitialLoader = loadingImg && !hasImage;
  const stageBackground = hasImage ? background : "transparent";

  useEffect(() => {
    setOffsetX((prev) => clamp(prev, 0, STAGE_GRID - punkSize));
    setOffsetY((prev) => clamp(prev, 0, STAGE_GRID - punkSize));
  }, [punkSize]);

  async function loadPunk(id: number, useOriginal: boolean) {
    const grid = useOriginal
      ? await fetchPunkPixels(id)
      : await fetchYesPunkPixels(id);

    return { url: gridToTransparentSvgDataUrl(grid, SCALE) };
  }

  useEffect(() => {
    if (tokenId === null) return;

    let cancelled = false;
    const currentTokenId = tokenId;

    async function run() {
      setLoadingImg(true);
      setImgError("");
      setDrips({});
      setImageUrl("");

      try {
        const result = await loadPunk(currentTokenId, useOriginalPixels);
        if (cancelled) return;
        setImageUrl(result.url);
      } catch (e: unknown) {
        if (cancelled) return;
        setImgError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        if (!cancelled) {
          setLoadingImg(false);
        }
      }
    }

    run();

    return () => {
      cancelled = true;
    };
  }, [tokenId, useOriginalPixels]);

  useEffect(() => {
    if (!imageUrl) return;

    const canvas = hiddenCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new window.Image();

    img.onload = () => {
      canvas.width = STAGE_GRID;
      canvas.height = STAGE_GRID;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, offsetX, offsetY, punkSize, punkSize);
    };

    img.src = imageUrl;
  }, [imageUrl, punkSize, offsetX, offsetY]);

  function getStagePixelFromPointer(clientX: number, clientY: number) {
    if (!containerRef.current) return null;

    const rect = containerRef.current.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;

    return {
      x: clamp(Math.floor((relX / rect.width) * STAGE_GRID), 0, STAGE_GRID - 1),
      y: clamp(Math.floor((relY / rect.height) * STAGE_GRID), 0, STAGE_GRID - 1),
    };
  }

  function getColorAtStagePixel(x: number, y: number): string | null {
    const canvas = hiddenCanvasRef.current;
    if (!canvas) return null;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const data = ctx.getImageData(x, y, 1, 1).data;
    const [r, g, b, a] = data;
    if (a === 0) return null;

    return rgbaToHex(r, g, b);
  }

  function getSourcePixelFromStagePixel(stageX: number, stageY: number) {
    const relX = stageX - offsetX;
    const relY = stageY - offsetY;

    if (relX < 0 || relY < 0 || relX >= punkSize || relY >= punkSize) {
      return null;
    }

    return {
      sourceX: clamp(Math.floor((relX / punkSize) * SOURCE_GRID), 0, SOURCE_GRID - 1),
      sourceY: clamp(Math.floor((relY / punkSize) * SOURCE_GRID), 0, SOURCE_GRID - 1),
    };
  }

  function getLaneFromStagePixel(stageX: number, sourceX: number) {
    const relX = stageX - offsetX;
    const localInSource = relX - sourceX * cellSize;
    const laneWidth = cellSize / dripsPerPixel;

    return clamp(Math.floor(localInSource / laneWidth), 0, dripsPerPixel - 1);
  }

  function getColorAtSourcePixel(sourceX: number, sourceY: number): string | null {
    const sampleX = clamp(
      Math.floor(offsetX + sourceX * cellSize + cellSize / 2),
      0,
      STAGE_GRID - 1
    );
    const sampleY = clamp(
      Math.floor(offsetY + sourceY * cellSize + cellSize / 2),
      0,
      STAGE_GRID - 1
    );

    return getColorAtStagePixel(sampleX, sampleY);
  }

  function maxLengthForSourceY(sourceY: number, laneCount: number) {
    const stepHeight = cellSize / laneCount;
    return Math.max(
      1,
      Math.floor((STAGE_GRID - (offsetY + cellSize * (sourceY + 1))) / stepHeight)
    );
  }

  function paintLane(sourceX: number, sourceY: number, lane: number) {
    const color = getColorAtSourcePixel(sourceX, sourceY);
    if (!color) return;
    if (isBlockedDripColor(color, background)) return;

    const key = `${sourceX},${sourceY}`;

    setDrips((prev) => {
      const existing = prev[key];
      const laneCount = existing?.laneCount ?? dripsPerPixel;
      const lanes = [...(existing?.lanes ?? [])];

      const existingLane = lanes.find((l) => l.lane === lane);
      if (!existingLane) {
        lanes.push({
          lane,
          length: 1,
          speed: rand(0.55, 1.35),
          progress: 0,
        });
      }

      return {
        ...prev,
        [key]: {
          sourceX,
          sourceY,
          color,
          laneCount,
          lanes: lanes.sort((a, b) => a.lane - b.lane),
        },
      };
    });
  }

  function growActiveLane() {
    const active = activePaintRef.current;
    if (!active) return;

    const { sourceX, sourceY, lane } = active;
    const color = getColorAtSourcePixel(sourceX, sourceY);
    if (!color) return;
    if (isBlockedDripColor(color, background)) return;

    const key = `${sourceX},${sourceY}`;

    setDrips((prev) => {
      const existing = prev[key];
      if (!existing) return prev;

      const maxLength = maxLengthForSourceY(sourceY, existing.laneCount);

      const nextLanes = existing.lanes.map((item) => {
        if (item.lane !== lane) return item;
        if (item.length >= maxLength) return item;

        const nextProgress = item.progress + item.speed * rand(0.75, 1.15);

        if (nextProgress < 1) {
          return { ...item, progress: nextProgress };
        }

        const growBy = Math.floor(nextProgress);

        return {
          ...item,
          progress: nextProgress - growBy,
          length: clamp(item.length + growBy, 1, maxLength),
        };
      });

      return {
        ...prev,
        [key]: {
          ...existing,
          color,
          lanes: nextLanes,
        },
      };
    });
  }

  const stopPaint = useCallback(() => {
    activePaintRef.current = null;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastTickRef.current = 0;
  }, []);

  const stopAllInteraction = useCallback(() => {
    stopPaint();
    dragRef.current = null;
  }, [stopPaint]);

  function loop(ts: number) {
    if (!activePaintRef.current) {
      rafRef.current = null;
      return;
    }

    if (!lastTickRef.current) {
      lastTickRef.current = ts;
    }

    if (ts - lastTickRef.current >= DRIP_TICK_MS) {
      growActiveLane();
      lastTickRef.current = ts;
    }

    rafRef.current = window.requestAnimationFrame(loop);
  }

  function startPaint(sourceX: number, sourceY: number, lane: number) {
    activePaintRef.current = { sourceX, sourceY, lane };
    paintLane(sourceX, sourceY, lane);

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }

    lastTickRef.current = 0;
    rafRef.current = window.requestAnimationFrame(loop);
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (loadingImg || !imageUrl) return;

    const stagePixel = getStagePixelFromPointer(e.clientX, e.clientY);
    if (!stagePixel) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    if (toolMode === "drag") {
      dragRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startOffsetX: offsetX,
        startOffsetY: offsetY,
      };
      return;
    }

    const sourcePixel = getSourcePixelFromStagePixel(stagePixel.x, stagePixel.y);
    if (!sourcePixel) return;

    const lane = getLaneFromStagePixel(stagePixel.x, sourcePixel.sourceX);
    startPaint(sourcePixel.sourceX, sourcePixel.sourceY, lane);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!imageUrl) return;

    if (toolMode === "drag" && dragRef.current) {
      if (!containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const deltaX =
        ((e.clientX - dragRef.current.startClientX) / rect.width) * STAGE_GRID;
      const deltaY =
        ((e.clientY - dragRef.current.startClientY) / rect.height) * STAGE_GRID;

      setOffsetX(
        clamp(Math.round(dragRef.current.startOffsetX + deltaX), 0, STAGE_GRID - punkSize)
      );
      setOffsetY(
        clamp(Math.round(dragRef.current.startOffsetY + deltaY), 0, STAGE_GRID - punkSize)
      );
      return;
    }

    if (toolMode !== "paint" || !activePaintRef.current) return;

    const stagePixel = getStagePixelFromPointer(e.clientX, e.clientY);
    if (!stagePixel) return;

    const sourcePixel = getSourcePixelFromStagePixel(stagePixel.x, stagePixel.y);
    if (!sourcePixel) return;

    const lane = getLaneFromStagePixel(stagePixel.x, sourcePixel.sourceX);

    if (
      sourcePixel.sourceX === activePaintRef.current.sourceX &&
      sourcePixel.sourceY === activePaintRef.current.sourceY &&
      lane === activePaintRef.current.lane
    ) {
      return;
    }

    startPaint(sourcePixel.sourceX, sourcePixel.sourceY, lane);
  }

  function regenerate() {
    setTokenId(randomInt(SUPPLY));
  }

  const dripOverlayUrl = useMemo(() => {
    const svg = buildDripOverlaySvg({
      drips,
      stageGrid: STAGE_GRID,
      sourceGrid: SOURCE_GRID,
      punkSize,
      offsetX,
      offsetY,
      scale: SCALE,
    });

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [drips, punkSize, offsetX, offsetY]);

  const exportUrl = useMemo(() => {
    if (!imageUrl) return "";

    return buildCompositeSvgDataUrl({
      baseImageUrl: imageUrl,
      drips,
      background,
      stageGrid: STAGE_GRID,
      sourceGrid: SOURCE_GRID,
      punkSize,
      offsetX,
      offsetY,
      scale: SCALE,
    });
  }, [imageUrl, drips, background, punkSize, offsetX, offsetY]);

  async function onDownload() {
    if (!exportUrl || tokenId === null) return;
    await downloadPngFromSvgDataUrl(exportUrl, `yes-drips-${tokenId}.png`);
  }

  useEffect(() => {
    return () => stopAllInteraction();
  }, [stopAllInteraction]);

  const buttonClass =
    "h-8 border px-3 text-[8px] font-display uppercase tracking-[0.14em] transition sm:text-[9px]";

  return (
    <section className="mx-auto max-w-[980px] px-3 pt-2 pb-5 sm:pt-4 sm:pb-6">
      <style jsx>{`
        .pixel-slider {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 12px;
          background:
            linear-gradient(to bottom, #d9d9d9 0, #d9d9d9 2px, #f4f4f4 2px, #f4f4f4 10px, #b5b5b5 10px, #b5b5b5 12px);
          border: 2px solid #000;
          image-rendering: pixelated;
          cursor: pointer;
        }

        .pixel-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 14px;
          height: 18px;
          background: #000;
          border: 2px solid #fff;
          box-shadow: 2px 2px 0 #000;
          cursor: pointer;
          margin-top: -4px;
        }

        .pixel-slider::-moz-range-thumb {
          width: 14px;
          height: 18px;
          background: #000;
          border: 2px solid #fff;
          box-shadow: 2px 2px 0 #000;
          cursor: pointer;
        }

        .pixel-slider::-moz-range-track {
          height: 12px;
          background:
            linear-gradient(to bottom, #d9d9d9 0, #d9d9d9 2px, #f4f4f4 2px, #f4f4f4 10px, #b5b5b5 10px, #b5b5b5 12px);
          border: 2px solid #000;
        }
      `}</style>

      <canvas ref={hiddenCanvasRef} className="hidden" />

      <div className="mx-auto max-w-[900px]">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5 sm:mb-4 sm:gap-2">
          {(["paint", "drag"] as ToolMode[]).map((mode) => {
            const active = toolMode === mode;

            return (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  stopAllInteraction();
                  setToolMode(mode);
                }}
                className={[
                  buttonClass,
                  active
                    ? "border-black bg-black text-white"
                    : "border-black/15 bg-white text-black/80 hover:border-black",
                ].join(" ")}
              >
                {mode}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setUseOriginalPixels((prev) => !prev)}
            className={[
              buttonClass,
              useOriginalPixels
                ? "border-black bg-black text-white"
                : "border-black/15 bg-white text-black/80 hover:border-black",
            ].join(" ")}
          >
            {useOriginalPixels ? "OG" : "YES"}
          </button>

          <button
            type="button"
            onClick={regenerate}
            disabled={loadingImg}
            className="h-8 border border-black bg-black px-3 text-[8px] font-display uppercase tracking-[0.14em] text-white transition hover:opacity-90 disabled:opacity-40 sm:text-[9px]"
          >
            Generate
          </button>

          <button
            type="button"
            onClick={onDownload}
            disabled={!imageUrl || loadingImg || tokenId === null}
            className="flex h-8 w-8 items-center justify-center border border-black/15 text-black/80 transition hover:border-black disabled:opacity-40"
            aria-label="Export PNG"
            title="Export PNG"
          >
            <Download size={14} strokeWidth={2.25} />
          </button>

          <button
            type="button"
            onClick={() => setDrips({})}
            disabled={Object.keys(drips).length === 0}
            className="h-8 border border-black/15 px-3 text-[8px] font-display uppercase tracking-[0.14em] text-black/80 transition hover:border-black disabled:opacity-40 sm:text-[9px]"
          >
            Clear
          </button>
        </div>

        <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-start sm:justify-center sm:gap-3">
          <div className="flex flex-row gap-2 sm:flex-col sm:gap-2 sm:pt-2">
            {BACKGROUNDS.map((bg) => {
              const active = normalizeHex(background) === normalizeHex(bg.value);

              return (
                <button
                  key={bg.value}
                  type="button"
                  onClick={() => setBackground(bg.value)}
                  aria-label={`Background ${bg.value}`}
                  className={[
                    "h-7 w-7 border-2 transition",
                    active
                      ? "border-black scale-110 shadow-[2px_2px_0_0_#000]"
                      : "border-black/30 hover:border-black",
                  ].join(" ")}
                  style={{ backgroundColor: bg.value }}
                />
              );
            })}
          </div>

          <div className="flex w-full flex-col items-center">
            <div
              ref={containerRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={stopAllInteraction}
              onPointerCancel={stopAllInteraction}
              onPointerLeave={stopAllInteraction}
              onContextMenu={(e) => e.preventDefault()}
              className={`relative aspect-square w-full max-w-[700px] select-none touch-none border border-black/15 ${
                toolMode === "drag" ? "cursor-grab" : "cursor-crosshair"
              }`}
              style={{
                backgroundColor: stageBackground,
                WebkitTouchCallout: "none",
                WebkitUserSelect: "none",
                userSelect: "none",
              }}
            >
              {imageUrl && (
                <Image
                  src={imageUrl}
                  alt={tokenId !== null ? `YES DRIPS #${tokenId}` : "YES DRIPS"}
                  unoptimized
                  width={STAGE_GRID}
                  height={STAGE_GRID}
                  priority
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="absolute"
                  style={{
                    left: `${(offsetX / STAGE_GRID) * 100}%`,
                    top: `${(offsetY / STAGE_GRID) * 100}%`,
                    width: `${(punkSize / STAGE_GRID) * 100}%`,
                    height: `${(punkSize / STAGE_GRID) * 100}%`,
                    imageRendering: "pixelated",
                    WebkitTouchCallout: "none",
                    WebkitUserSelect: "none",
                    userSelect: "none",
                    pointerEvents: "none",
                  }}
                />
              )}

              {imageUrl && Object.keys(drips).length > 0 && (
                <Image
                  src={dripOverlayUrl}
                  alt=""
                  unoptimized
                  width={STAGE_GRID}
                  height={STAGE_GRID}
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  style={{
                    imageRendering: "pixelated",
                    WebkitTouchCallout: "none",
                    WebkitUserSelect: "none",
                    userSelect: "none",
                  }}
                />
              )}

              {showInitialLoader && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="font-display text-[10px] uppercase tracking-[0.22em] text-black/45">
                    Loading
                  </div>
                </div>
              )}

              {loadingImg && imageUrl && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/10">
                  <div className="border border-white/10 bg-black/70 px-3 py-1.5 font-display text-[9px] uppercase tracking-[0.16em] text-white/80">
                    Loading
                  </div>
                </div>
              )}

              {imgError && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/40 px-6">
                  <div className="max-w-[360px] border border-white/10 bg-black px-4 py-3 text-center text-sm leading-6 text-white/80">
                    {imgError}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3 flex w-full justify-center sm:mt-4">
              <div className="flex w-full max-w-[700px] flex-col gap-3">
                <div className="border border-black bg-white px-3 py-2 shadow-[2px_2px_0_0_#000]">
                  <label className="mb-1 block text-center font-display text-[8px] uppercase tracking-[0.18em] text-black/80 sm:text-[9px]">
                    Punk Size: {punkSize}px
                  </label>
                  <input
                    className="pixel-slider"
                    type="range"
                    min={MIN_PUNK_SIZE}
                    max={MAX_PUNK_SIZE}
                    step={1}
                    value={punkSize}
                    onChange={(e) => setPunkSize(Number(e.target.value))}
                  />
                </div>

                <div className="border border-black bg-white px-3 py-2 shadow-[2px_2px_0_0_#000]">
                  <label className="mb-1 block text-center font-display text-[8px] uppercase tracking-[0.18em] text-black/80 sm:text-[9px]">
                    Drips Per Pixel: {dripsPerPixel}
                  </label>
                  <input
                    className="pixel-slider"
                    type="range"
                    min={MIN_DRIPS_PER_PIXEL}
                    max={MAX_DRIPS_PER_PIXEL}
                    step={1}
                    value={dripsPerPixel}
                    onChange={(e) => setDripsPerPixel(Number(e.target.value))}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}