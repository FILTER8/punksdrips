export type GridPayload = {
  w: number;
  h: number;
  palette: string[];
  idx: number[];
};

export type YesPunkMetadata = {
  id: number;
  name: string;
  sourcePunkId: number;
  attributesText: string;
  pixelsUrl: string;
  svgUrl: string;
  transform: {
    mode: string;
    background: string;
    blackTo: string;
  };
};

export const YESPUNKS_API_BASE = "https://api.yespunks.xyz";

export async function getYesPunkPixels(id: number): Promise<GridPayload> {
  const res = await fetch(`${YESPUNKS_API_BASE}/api/yespunks/${id}/pixels`, {
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch YesPunk pixels (${res.status})`);
  }

  return res.json();
}

export async function getYesPunkMetadata(id: number): Promise<YesPunkMetadata> {
  const res = await fetch(`${YESPUNKS_API_BASE}/api/yespunks/${id}`, {
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch YesPunk metadata (${res.status})`);
  }

  return res.json();
}