import { dmsToDeg, packedDmsToDeg, roundTo } from "./matrix";

export interface Point3D {
  id: number;
  name: string;
  y: number;
  x: number;
  h: number;
  status: "data" | "približna";
}

export interface DirectionObs {
  from: number;
  to: number;
  deg: number;
  sigmaSec: number;
  label?: string;
}

export interface ZenithObs {
  from: number;
  to: number;
  deg: number;
  sigmaSec: number;
  rawPacked?: number;
}

export interface SlopeDistObs {
  from: number;
  to: number;
  s: number;
  aMm: number;
  bPpm: number;
}

export interface HeightDiffObs {
  from: number;
  to: number;
  dh: number;
  sigmaMm: number;
}

export interface TerrestrialDataset {
  id: "vjezba6" | "vjezba7" | "vjezba8";
  title: string;
  subtitle: string;
  description: string;
  points: Point3D[];
  directions: DirectionObs[];
  zeniths: ZenithObs[];
  distances: SlopeDistObs[];
  heightDiffs: HeightDiffObs[];
  defaultFixed: number[];
}

export interface TransformParams {
  offsetX: number;
  offsetY: number;
  scaleBase: number;
  divisor: number;
  angleScale: number;
}

export const DEFAULT_TRANSFORM_PARAMS: TransformParams = {
  offsetX: 1000,
  offsetY: 1000,
  scaleBase: 1,
  divisor: 125,
  angleScale: 1,
};

export const VJEZBA_6_RAW: TerrestrialDataset = {
  id: "vjezba6",
  title: "Vježba 6",
  subtitle: "Samostalna zadaća broj 6 — Kontrolna 3D mreža i prelaz 3D → 1D + 2D",
  description:
    "Izjednačiti datu kontrolnu 3D mrežu (datum: tačke 1, 2 i 3), izvršiti prelaz sa 3D na 1D i 2D mrežu, provesti kontrole i ocjenu tačnosti.",
  points: [
    { id: 1, name: "1", y: 1020.0, x: 1159.847, h: 500.077, status: "data" },
    { id: 2, name: "2", y: 2600.477, x: 1025.0, h: 494.808, status: "data" },
    { id: 3, name: "3", y: 1754.637, x: 2244.469, h: 500.0, status: "data" },
    { id: 4, name: "4", y: 1735.689, x: 1638.675, h: 702.773, status: "približna" },
    { id: 5, name: "5", y: 1900.382, x: 1217.694, h: 697.917, status: "približna" },
  ],
  directions: [
    { from: 1, to: 3, deg: dmsToDeg(0, 0, 0), sigmaSec: 2.0 },
    { from: 1, to: 4, deg: dmsToDeg(22, 6, 23), sigmaSec: 2.0 },
    { from: 1, to: 5, deg: dmsToDeg(52, 7, 59), sigmaSec: 2.0 },
    { from: 4, to: 3, deg: dmsToDeg(0, 0, 0), sigmaSec: 2.0 },
    { from: 4, to: 5, deg: dmsToDeg(156, 50, 33), sigmaSec: 2.0 },
    { from: 4, to: 1, deg: dmsToDeg(234, 25, 26), sigmaSec: 2.0 },
    { from: 5, to: 1, deg: dmsToDeg(0, 0, 0), sigmaSec: 2.0 },
    { from: 5, to: 4, deg: dmsToDeg(72, 23, 28), sigmaSec: 2.0 },
    { from: 5, to: 3, deg: dmsToDeg(85, 40, 44), sigmaSec: 2.0 },
    { from: 5, to: 2, deg: dmsToDeg(199, 8, 50), sigmaSec: 2.0 },
  ],
  zeniths: [
    { from: 1, to: 4, rawPacked: 76.4522, deg: packedDmsToDeg(76.4522), sigmaSec: 5.0 },
    { from: 1, to: 5, rawPacked: 77.2138, deg: packedDmsToDeg(77.2138), sigmaSec: 5.0 },
    { from: 4, to: 3, rawPacked: 108.2955, deg: packedDmsToDeg(108.2955), sigmaSec: 5.0 },
    { from: 4, to: 5, rawPacked: 90.3653, deg: packedDmsToDeg(90.3653), sigmaSec: 5.0 },
    { from: 2, to: 5, rawPacked: 74.2227, deg: packedDmsToDeg(74.2227), sigmaSec: 5.0 },
  ],
  distances: [
    { from: 1, to: 4, s: 884.638, aMm: 3, bPpm: 3 },
    { from: 1, to: 5, s: 904.209, aMm: 3, bPpm: 3 },
    { from: 4, to: 3, s: 639.092, aMm: 3, bPpm: 3 },
    { from: 4, to: 5, s: 452.108, aMm: 3, bPpm: 3 },
    { from: 2, to: 5, s: 753.977, aMm: 3, bPpm: 3 },
  ],
  heightDiffs: [
    { from: 4, to: 3, dh: -202.759, sigmaMm: 2 },
    { from: 4, to: 5, dh: -4.839, sigmaMm: 2 },
    { from: 4, to: 1, dh: -202.682, sigmaMm: 2 },
    { from: 5, to: 1, dh: -197.842, sigmaMm: 2 },
    { from: 5, to: 2, dh: -203.109, sigmaMm: 2 },
  ],
  defaultFixed: [1, 2, 3],
};

export function transformVjezba6(
  k: number,
  params: TransformParams = DEFAULT_TRANSFORM_PARAMS
): TerrestrialDataset {
  const safeDiv = params.divisor === 0 ? 1 : params.divisor;
  const fk = params.scaleBase + k / safeDiv;
  const angleDeg = k * params.angleScale;
  const rad = (angleDeg * Math.PI) / 180;
  const ck = Math.cos(rad);
  const sk = Math.sin(rad);

  return {
    ...VJEZBA_6_RAW,
    points: VJEZBA_6_RAW.points.map((p) => ({
      ...p,
      x: roundTo(params.offsetX + fk * p.x * ck - fk * p.y * sk, 3),
      y: roundTo(params.offsetY + fk * p.x * sk + fk * p.y * ck, 3),
      h: roundTo(fk * p.h, 3),
    })),
    distances: VJEZBA_6_RAW.distances.map((d) => ({
      ...d,
      s: roundTo(fk * d.s, 3),
    })),
    heightDiffs: VJEZBA_6_RAW.heightDiffs.map((dh) => ({
      ...dh,
      dh: roundTo(fk * dh.dh, 3),
    })),
    directions: VJEZBA_6_RAW.directions.map((p) => ({ ...p })),
    zeniths: VJEZBA_6_RAW.zeniths.map((z) => ({ ...z })),
  };
}

export const VJEZBA_7_PRIMJER1: TerrestrialDataset = {
  id: "vjezba7",
  title: "Vježba 7",
  subtitle: "Primjer 1 — Kombinovana 3D mreža (strme vizure, Z = 75°–109°)",
  description:
    "Mreža od pet tačaka iz poglavlja 7.3 (Tabela 7-2, 7-3, 7-4). Velike visinske razlike (do 208 m) pokazuju razliku od 2–4 mm između 3D i 1D+2D varijante.",
  points: [
    { id: 1, name: "1", y: 258.858, x: 166.255, h: 517.902, status: "data" },
    { id: 2, name: "2", y: 1832.835, x: 362.953, h: 512.089, status: "data" },
    { id: 3, name: "3", y: 751.936, x: 1379.916, h: 504.055, status: "data" },
    { id: 4, name: "4", y: 859.35, x: 783.42, h: 712.516, status: "približna" },
    { id: 5, name: "5", y: 1107.978, x: 405.885, h: 707.167, status: "približna" },
  ],
  directions: [
    { from: 1, to: 3, deg: dmsToDeg(0, 0, 0), sigmaSec: 3.0 },
    { from: 1, to: 4, deg: dmsToDeg(22, 6, 23), sigmaSec: 3.0 },
    { from: 1, to: 5, deg: dmsToDeg(52, 7, 53), sigmaSec: 3.0 },
    { from: 4, to: 3, deg: dmsToDeg(0, 0, 0), sigmaSec: 3.0 },
    { from: 4, to: 5, deg: dmsToDeg(156, 50, 29), sigmaSec: 3.0 },
    { from: 4, to: 1, deg: dmsToDeg(234, 25, 16), sigmaSec: 3.0 },
    { from: 5, to: 1, deg: dmsToDeg(0, 0, 0), sigmaSec: 3.0 },
    { from: 5, to: 4, deg: dmsToDeg(72, 23, 30), sigmaSec: 3.0 },
    { from: 5, to: 3, deg: dmsToDeg(85, 40, 39), sigmaSec: 3.0 },
    { from: 5, to: 2, deg: dmsToDeg(199, 8, 47), sigmaSec: 3.0 },
  ],
  zeniths: [
    { from: 1, to: 4, deg: dmsToDeg(77, 16, 3), sigmaSec: 5.0 },
    { from: 1, to: 5, deg: dmsToDeg(77, 53, 40), sigmaSec: 5.0 },
    { from: 4, to: 3, deg: dmsToDeg(108, 58, 51), sigmaSec: 5.0 },
    { from: 4, to: 5, deg: dmsToDeg(90, 40, 26), sigmaSec: 5.0 },
    { from: 2, to: 5, deg: dmsToDeg(74, 57, 38), sigmaSec: 5.0 },
  ],
  distances: [
    { from: 1, to: 4, s: 882.822, aMm: 3, bPpm: 3 },
    { from: 1, to: 5, s: 902.374, aMm: 3, bPpm: 3 },
    { from: 4, to: 3, s: 640.918, aMm: 3, bPpm: 3 },
    { from: 4, to: 5, s: 452.108, aMm: 3, bPpm: 3 },
    { from: 2, to: 5, s: 751.861, aMm: 3, bPpm: 3 },
  ],
  heightDiffs: [
    { from: 4, to: 3, dh: -208.442, sigmaMm: 2 },
    { from: 4, to: 5, dh: -5.336, sigmaMm: 2 },
    { from: 4, to: 1, dh: -194.602, sigmaMm: 2 },
    { from: 5, to: 1, dh: -189.267, sigmaMm: 2 },
    { from: 5, to: 2, dh: -195.079, sigmaMm: 2 },
  ],
  defaultFixed: [1, 2, 3],
};

export const VJEZBA_8_PRIMJER2: TerrestrialDataset = {
  id: "vjezba8",
  title: "Vježba 8",
  subtitle: "Primjer 2 — 3D mreža s gotovo horizontalnim vizurama (Z ≈ 90°)",
  description:
    "Mreža iste konfiguracije kao u Primjeru 1, ali s malim visinskim razlikama (Tabela 7-11, 7-12, 7-13). Razlike između 3D i 1D+2D su ispod 0.2 mm.",
  points: [
    { id: 1, name: "1", y: 267.7, x: 195.332, h: 535.683, status: "data" },
    { id: 2, name: "2", y: 1853.734, x: 171.063, h: 546.161, status: "data" },
    { id: 3, name: "3", y: 924.888, x: 1328.558, h: 515.911, status: "data" },
    { id: 4, name: "4", y: 948.243, x: 722.918, h: 522.135, status: "približna" },
    { id: 5, name: "5", y: 1141.904, x: 314.453, h: 538.006, status: "približna" },
  ],
  directions: [
    { from: 1, to: 3, deg: dmsToDeg(0, 0, 0), sigmaSec: 3.0 },
    { from: 1, to: 4, deg: dmsToDeg(22, 6, 6), sigmaSec: 3.0 },
    { from: 1, to: 5, deg: dmsToDeg(52, 7, 51), sigmaSec: 3.0 },
    { from: 4, to: 3, deg: dmsToDeg(0, 0, 0), sigmaSec: 3.0 },
    { from: 4, to: 5, deg: dmsToDeg(156, 50, 39), sigmaSec: 3.0 },
    { from: 4, to: 1, deg: dmsToDeg(234, 25, 28), sigmaSec: 3.0 },
    { from: 5, to: 1, deg: dmsToDeg(0, 0, 0), sigmaSec: 3.0 },
    { from: 5, to: 4, deg: dmsToDeg(72, 23, 23), sigmaSec: 3.0 },
    { from: 5, to: 3, deg: dmsToDeg(85, 40, 35), sigmaSec: 3.0 },
    { from: 5, to: 2, deg: dmsToDeg(199, 8, 43), sigmaSec: 3.0 },
  ],
  zeniths: [
    { from: 1, to: 4, deg: dmsToDeg(90, 54, 13), sigmaSec: 5.0 },
    { from: 1, to: 5, deg: dmsToDeg(89, 50, 49), sigmaSec: 5.0 },
    { from: 4, to: 3, deg: dmsToDeg(90, 35, 9), sigmaSec: 5.0 },
    { from: 4, to: 5, deg: dmsToDeg(87, 59, 16), sigmaSec: 5.0 },
    { from: 2, to: 5, deg: dmsToDeg(90, 38, 35), sigmaSec: 5.0 },
  ],
  distances: [
    { from: 1, to: 4, s: 861.207, aMm: 3, bPpm: 3 },
    { from: 1, to: 5, s: 882.294, aMm: 3, bPpm: 3 },
    { from: 4, to: 3, s: 606.108, aMm: 3, bPpm: 3 },
    { from: 4, to: 5, s: 452.358, aMm: 3, bPpm: 3 },
    { from: 2, to: 5, s: 726.159, aMm: 3, bPpm: 3 },
  ],
  heightDiffs: [
    { from: 4, to: 3, dh: -6.209, sigmaMm: 2 },
    { from: 4, to: 5, dh: 15.889, sigmaMm: 2 },
    { from: 4, to: 1, dh: 13.565, sigmaMm: 2 },
    { from: 5, to: 1, dh: -2.322, sigmaMm: 2 },
    { from: 5, to: 2, dh: 8.159, sigmaMm: 2 },
  ],
  defaultFixed: [1, 2, 3],
};

export interface GNSSPoint {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  status: "data" | "približna";
}

export interface GNSSVector {
  from: number;
  to: number;
  dx: number;
  dy: number;
  dz: number;
  sx2: number;
  sxy: number;
  sxz: number;
  sy2: number;
  syz: number;
  sz2: number;
}

export const VJEZBA_9_GNSS = {
  id: "vjezba9" as const,
  title: "Vježba 9",
  subtitle: "Primjer 3 — 3D GNSS mreža (blok-dijagonalne kovarijanse 3×3)",
  description:
    "Izravnanje pet mjerenih GNSS vektora s punim 3×3 kovarijansnim matricama u dva datuma: prisila na tačke 1, 2 i 3 i slobodna mreža (datumski defekt: 3 translacije).",
  points: [
    { id: 1, name: "1", x: 4369415.556, y: 1455057.073, z: 4397568.581, status: "data" },
    { id: 2, name: "2", x: 4368716.0, y: 1456603.778, z: 4397782.346, status: "data" },
    { id: 3, name: "3", x: 4368406.79, y: 1455221.829, z: 4398538.219, status: "data" },
    { id: 4, name: "4", x: 4368775.096, y: 1455526.763, z: 4398080.929, status: "približna" },
    { id: 5, name: "5", x: 4368943.621, y: 1455860.501, z: 4397801.426, status: "približna" },
  ] as GNSSPoint[],
  vectors: [
    { from: 1, to: 4, dx: -640.457, dy: 469.702, dz: 512.339, sx2: 30.5, sxy: 5.3, sxz: -10.2, sy2: 22.2, syz: -5.2, sz2: 25.0 },
    { from: 1, to: 5, dx: -471.934, dy: 803.442, dz: 232.848, sx2: 18.6, sxy: 4.6, sxz: 7.2, sy2: 21.3, syz: 9.3, sz2: 27.2 },
    { from: 4, to: 3, dx: -368.307, dy: -304.957, dz: 457.29, sx2: 21.9, sxy: 3.4, sxz: -5.3, sy2: 20.6, syz: -6.7, sz2: 31.3 },
    { from: 4, to: 5, dx: 168.519, dy: 333.744, dz: -279.515, sx2: 19.0, sxy: -3.1, sxz: -1.1, sy2: 15.0, syz: -6.7, sz2: 33.3 },
    { from: 2, to: 5, dx: 227.627, dy: -743.275, dz: 19.074, sx2: 22.4, sxy: 9.6, sxz: -17.1, sy2: 25.2, syz: -3.8, sz2: 25.4 },
  ] as GNSSVector[],
  defaultFixed: [1, 2, 3],
};
