import {
  Matrix,
  RHO,
  matAdd,
  matScale,
  matSub,
  degToDms,
  dmsToDeg,
  inverse,
  matmul,
  roundTo,
  transpose,
  zeros,
} from "./matrix";
import { AdjustmentCoreResult, ObsAssessmentRow, DatumMode } from "./solvers";

// ============================================================================
// ZADATAK 7-1: 1D nivelmanska mreža
// ============================================================================

export interface LevPoint {
  id: string; // "A", "B", "C", "D", "E"
  h: number;
}

export interface LevObs {
  from: string;
  to: string;
  dh: number;   // [m]
  dKm: number;  // [km]
}

export interface Transform71Params {
  scaleBase: number; // 1
  divisorH: number;  // 150
  divisorD: number;  // 200
}

export const DEFAULT_TRANSFORM_71: Transform71Params = {
  scaleBase: 1,
  divisorH: 150,
  divisorD: 200,
};

export const VJEZBA_7_1_RAW: {
  points: LevPoint[];
  obs: LevObs[];
  sDhMmPerKm: number;
} = {
  sDhMmPerKm: 2.0,
  points: [
    { id: "A", h: 507.084 },
    { id: "B", h: 504.825 },
    { id: "C", h: 507.215 },
    { id: "D", h: 502.787 },
    { id: "E", h: 507.298 },
  ],
  obs: [
    { from: "A", to: "B", dh: -2.262, dKm: 1.81 },
    { from: "A", to: "D", dh: -4.304, dKm: 1.59 },
    { from: "B", to: "E", dh: 2.472, dKm: 1.9 },
    { from: "C", to: "E", dh: 0.089, dKm: 1.53 },
    { from: "B", to: "D", dh: -2.033, dKm: 1.54 },
    { from: "A", to: "C", dh: 0.124, dKm: 1.42 },
    { from: "D", to: "C", dh: 4.424, dKm: 1.23 },
  ],
};

export function transform71(
  k: number,
  params: Transform71Params = DEFAULT_TRANSFORM_71
): { points: LevPoint[]; obs: LevObs[]; fH: number; fD: number } {
  const safeH = params.divisorH === 0 ? 1 : params.divisorH;
  const safeD = params.divisorD === 0 ? 1 : params.divisorD;
  const fH = params.scaleBase + k / safeH;
  const fD = params.scaleBase + k / safeD;
  return {
    fH,
    fD,
    points: VJEZBA_7_1_RAW.points.map((p) => ({
      id: p.id,
      h: roundTo(fH * p.h, 3),
    })),
    obs: VJEZBA_7_1_RAW.obs.map((o) => ({
      from: o.from,
      to: o.to,
      dh: roundTo(fH * o.dh, 3),
      dKm: roundTo(fD * o.dKm, 2),
    })),
  };
}

export type LevVariantKey = "tezine" | "prisilaB" | "parcijalniAD" | "slobodna";

export interface LevModelResult extends AdjustmentCoreResult {
  key: LevVariantKey;
  title: string;
  datumDesc: string;
  hHat: { id: string; h0: number; dHmm: number; sHmm: number; hHat: number }[];
  loops: { label: string; sumDhMm: number; sigmaMm: number; limitMm: number; passed: boolean }[];
}

function buildAssessment(
  obsLabels: string[],
  obsUnits: ('"' | "m")[],
  P: Matrix,
  v: Matrix,
  Qvv: Matrix,
  s0: number,
  isFullQ = false
): { assessment: ObsAssessmentRow[]; sumR: number } {
  const n = obsLabels.length;
  const assessment: ObsAssessmentRow[] = [];
  let sumR = 0;
  for (let i = 0; i < n; i++) {
    const vi = v[i][0];
    const qvvi = Math.max(0, Qvv[i][i]);
    let ri = 0;
    if (isFullQ) {
      for (let k = 0; k < n; k++) ri += P[i][k] * Qvv[k][i];
    } else {
      ri = P[i][i] * qvvi;
    }
    sumR += ri;
    const sv = s0 * Math.sqrt(qvvi);
    const vBar = sv > 1e-12 ? Math.abs(vi) / sv : 0;
    const qi = P[i][i] > 0 ? 1 / P[i][i] : 0;
    const slHat = s0 * Math.sqrt(Math.max(0, qi - qvvi));
    assessment.push({
      idx: i + 1,
      label: obsLabels[i],
      v: vi,
      unit: obsUnits[i],
      qvv: qvvi,
      r: ri,
      sv,
      vBar,
      slHat,
    });
  }
  return { assessment, sumR };
}

function computeLevLoops(obs: LevObs[], sDhMmPerKm: number) {
  const find = (a: string, b: string): { dh: number; dKm: number } => {
    const fwd = obs.find((o) => o.from === a && o.to === b);
    if (fwd) return { dh: fwd.dh, dKm: fwd.dKm };
    const rev = obs.find((o) => o.from === b && o.to === a);
    if (rev) return { dh: -rev.dh, dKm: rev.dKm };
    return { dh: 0, dKm: 0 };
  };
  const loopDefs: [string, string[]][] = [
    ["A–B–D–A", ["A", "B", "D", "A"]],
    ["A–D–C–A", ["A", "D", "C", "A"]],
    ["B–D–C–E–B", ["B", "D", "C", "E", "B"]],
  ];
  return loopDefs.map(([label, path]) => {
    let sumDh = 0;
    let sumD = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const seg = find(path[i], path[i + 1]);
      sumDh += seg.dh;
      sumD += seg.dKm;
    }
    const sumDhMm = sumDh * 1000;
    const sigmaMm = sDhMmPerKm * Math.sqrt(Math.max(sumD, 1e-6));
    const limitMm = 2.5 * sigmaMm;
    return {
      label,
      sumDhMm,
      sigmaMm,
      limitMm,
      passed: Math.abs(sumDhMm) <= limitMm,
    };
  });
}

export function solve71Variant(
  points: LevPoint[],
  obs: LevObs[],
  variant: LevVariantKey,
  datumSigmaMm = 1.0,
  sDhMmPerKm = 2.0
): LevModelResult {
  const ptIdx = new Map(points.map((p, i) => [p.id, i]));
  const loops = computeLevLoops(obs, sDhMmPerKm);

  let colPoints: LevPoint[] = points;
  let datumMode: DatumMode = "prisila";
  let title = "";
  let datumDesc = "";
  let d = 0;

  if (variant === "tezine") {
    title = "Model s težinama za date tačke (A i D)";
    datumDesc = `A, D sa težinama (s_H = ${datumSigmaMm} mm)`;
    datumMode = "prisila";
  } else if (variant === "prisilaB") {
    title = "a) Minimalna prisila — datum tačka B";
    datumDesc = "H_B = const (minimalna prisila)";
    colPoints = points.filter((p) => p.id !== "B");
    datumMode = "prisila";
  } else if (variant === "parcijalniAD") {
    title = "b) Parcijalni trag — datum tačke A i D";
    datumDesc = "Gᵀδ = 0 samo na A i D (δH_A + δH_D = 0)";
    datumMode = "slobodna";
    d = 1;
  } else {
    title = "c) Slobodna mreža (minimalni trag)";
    datumDesc = "Gᵀδ = 0 na svim tačkama (ΣδHᵢ = 0)";
    datumMode = "slobodna";
    d = 1;
  }

  const colMap = new Map(colPoints.map((p, i) => [p.id, i]));
  const colLabels = colPoints.map((p) => `H_${p.id}`);
  const u = colPoints.length;

  const extraCount = variant === "tezine" ? 2 : 0; // A and D weighted pseudo-obs
  const n = obs.length + extraCount;

  const A = zeros(n, u);
  const w = zeros(n, 1);
  const Q = zeros(n, n);
  const P = zeros(n, n);
  const obsLabels: string[] = [];
  const obsUnits: ('"' | "m")[] = [];

  for (let i = 0; i < obs.length; i++) {
    const o = obs[i];
    const pFrom = points[ptIdx.get(o.from)!];
    const pTo = points[ptIdx.get(o.to)!];
    const cFrom = colMap.get(o.from);
    const cTo = colMap.get(o.to);
    if (cFrom !== undefined) A[i][cFrom] = -1;
    if (cTo !== undefined) A[i][cTo] = 1;
    w[i][0] = pTo.h - pFrom.h - o.dh;
    const sigmaM = (sDhMmPerKm / 1000) * Math.sqrt(Math.max(o.dKm, 1e-6));
    Q[i][i] = sigmaM * sigmaM;
    P[i][i] = 1 / (sigmaM * sigmaM);
    obsLabels.push(`Δh ${o.from}–${o.to}`);
    obsUnits.push("m");
  }

  if (variant === "tezine") {
    const datumPts = ["A", "D"];
    const sigM = Math.max(datumSigmaMm, 0.01) / 1000;
    datumPts.forEach((id, k) => {
      const r = obs.length + k;
      const c = colMap.get(id)!;
      A[r][c] = 1;
      w[r][0] = 0;
      Q[r][r] = sigM * sigM;
      P[r][r] = 1 / (sigM * sigM);
      obsLabels.push(`H ${id}`);
      obsUnits.push("m");
    });
  }

  const AT = transpose(A);
  const ATP = matmul(AT, P);
  const N = matmul(ATP, A);
  const uVec = matmul(ATP, w);

  let G: Matrix | null = null;
  let gLabels: string[] = [];
  let M: Matrix | null = null;
  let Minv: Matrix | null = null;
  let Qx: Matrix;
  let maxAG = 0;

  if (datumMode === "slobodna") {
    G = zeros(u, 1);
    gLabels = ["tH"];
    if (variant === "parcijalniAD") {
      G[colMap.get("A")!][0] = 1 / Math.SQRT2;
      G[colMap.get("D")!][0] = 1 / Math.SQRT2;
    } else {
      const invSqrt = 1 / Math.sqrt(u);
      for (let i = 0; i < u; i++) G[i][0] = invSqrt;
    }
    const AG = matmul(A, G);
    for (let i = 0; i < AG.length; i++) {
      maxAG = Math.max(maxAG, Math.abs(AG[i][0]));
    }
    M = matAdd(N, matmul(G, transpose(G)));
    Minv = inverse(M);
    Qx = matmul(matmul(Minv, N), Minv);
  } else {
    Qx = inverse(N);
  }

  const delta = matScale(matmul(Qx, uVec), -1);
  const v = matAdd(matmul(A, delta), w);
  const vTPv = matmul(matmul(transpose(v), P), v)[0][0];
  const f = n - u + d;
  const s0 = f > 0 ? Math.sqrt(Math.max(0, vTPv / f)) : 0;

  const sDelta = delta.map((_, i) => [s0 * Math.sqrt(Math.max(0, Qx[i][i]))]);
  const Qvv = matSub(Q, matmul(matmul(A, Qx), AT));
  const { assessment, sumR } = buildAssessment(obsLabels, obsUnits, P, v, Qvv, s0);

  const hHat = points.map((p) => {
    const ci = colMap.get(p.id);
    const dh = ci !== undefined ? delta[ci][0] : 0;
    const sh = ci !== undefined ? sDelta[ci][0] : 0;
    return {
      id: p.id,
      h0: p.h,
      dHmm: dh * 1000,
      sHmm: sh * 1000,
      hHat: p.h + dh,
    };
  });

  return {
    key: variant,
    title,
    datumDesc,
    datumMode,
    n,
    u,
    uFull: u,
    d,
    f,
    colLabels,
    colLabelsFull: colLabels,
    obsLabels,
    obsUnits,
    A,
    Afull: A,
    w,
    Q,
    P,
    N,
    uVec,
    G,
    gLabels,
    M,
    Minv,
    Qx,
    QxFull: Qx,
    delta,
    deltaFull: delta,
    sDelta,
    v,
    Qvv,
    vTPv,
    s0,
    maxAG,
    sumR,
    assessment,
    hHat,
    loops,
  };
}

// ============================================================================
// ZADATAK 7-2: 2D mreža (dužine + horizontalni uglovi)
// ============================================================================

export interface Pt2D {
  id: number;
  y: number;
  x: number;
}

export interface Dist2DObs {
  from: number;
  to: number;
  d: number; // [m]
}

export interface Angle2DObs {
  station: number; // i
  left: number;    // j
  right: number;   // k
  deg: number;     // [°]
}

export interface Transform72Params {
  offsetX: number;    // 1000
  offsetY: number;    // 1000
  scaleBase: number;  // 1
  divisor: number;    // 150
  angleScale: number; // 1
}

export const DEFAULT_TRANSFORM_72: Transform72Params = {
  offsetX: 1000,
  offsetY: 1000,
  scaleBase: 1,
  divisor: 150,
  angleScale: 1,
};

export const VJEZBA_7_2_RAW: {
  points: Pt2D[];
  dists: Dist2DObs[];
  angles: Angle2DObs[];
  sAngleSec: number;
  sDistAMm: number;
  sDistBPpm: number;
  datumSigM: number; // 0.003 for points 1 and 4
} = {
  sAngleSec: 5.0,
  sDistAMm: 5.0,
  sDistBPpm: 5.0,
  datumSigM: 0.003,
  points: [
    { id: 1, y: 20.0, x: 251.134 },
    { id: 2, y: 286.624, x: 634.479 },
    { id: 3, y: 610.992, x: 447.09 },
    { id: 4, y: 422.131, x: 25.0 },
  ],
  dists: [
    { from: 1, to: 3, d: 622.619 },
    { from: 1, to: 4, d: 461.353 },
    { from: 2, to: 3, d: 374.603 },
    { from: 2, to: 4, d: 624.373 },
    { from: 3, to: 4, d: 462.427 },
  ],
  angles: [
    { station: 1, left: 2, right: 3, deg: dmsToDeg(36, 50, 18) },
    { station: 2, left: 3, right: 4, deg: dmsToDeg(47, 27, 7) },
    { station: 3, left: 4, right: 1, deg: dmsToDeg(47, 32, 55) },
    { station: 4, left: 1, right: 2, deg: dmsToDeg(48, 6, 45) },
  ],
};

export function transform72(
  k: number,
  params: Transform72Params = DEFAULT_TRANSFORM_72
): { points: Pt2D[]; dists: Dist2DObs[]; angles: Angle2DObs[]; fk: number; angleDeg: number } {
  const safeDiv = params.divisor === 0 ? 1 : params.divisor;
  const fk = params.scaleBase + k / safeDiv;
  const angleDeg = k * params.angleScale;
  const rad = (angleDeg * Math.PI) / 180;
  const ck = Math.cos(rad);
  const sk = Math.sin(rad);

  return {
    fk,
    angleDeg,
    points: VJEZBA_7_2_RAW.points.map((p) => ({
      id: p.id,
      x: roundTo(params.offsetX + fk * p.x * ck - fk * p.y * sk, 3),
      y: roundTo(params.offsetY + fk * p.x * sk + fk * p.y * ck, 3),
    })),
    dists: VJEZBA_7_2_RAW.dists.map((d) => ({
      ...d,
      d: roundTo(fk * d.d, 3),
    })),
    angles: VJEZBA_7_2_RAW.angles.map((a) => ({ ...a })),
  };
}

function azimuthRad(p1: Pt2D, p2: Pt2D): number {
  const dy = p2.y - p1.y;
  const dx = p2.x - p1.x;
  let ang = Math.atan2(dy, dx);
  if (ang < 0) ang += 2 * Math.PI;
  return ang;
}

function normAngleDeg(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

export type Net2DVariantKey = "tezine14" | "prisila12" | "parcijalni12" | "slobodna";

export interface Net2DModelResult extends AdjustmentCoreResult {
  key: Net2DVariantKey;
  title: string;
  datumDesc: string;
  coords: {
    id: number;
    x0: number;
    y0: number;
    dxMm: number;
    dyMm: number;
    sxMm: number;
    syMm: number;
    xHat: number;
    yHat: number;
  }[];
  approxRows: {
    idx: number;
    kind: string;
    label: string;
    measured: string;
    approx: string;
    sigma: string;
    p: number;
    w: string;
  }[];
}

export function solve72Variant(
  points: Pt2D[],
  dists: Dist2DObs[],
  angles: Angle2DObs[],
  variant: Net2DVariantKey,
  useQuadraticDistError = true
): Net2DModelResult {
  const ptMap = new Map(points.map((p) => [p.id, p]));

  let activePts: Pt2D[] = points;
  let datumMode: DatumMode = "prisila";
  let title = "";
  let datumDesc = "";
  let d = 0;

  if (variant === "tezine14") {
    title = "2) Model s težinama za date tačke (1 i 4)";
    datumDesc = `s_y = s_x = 0.003 m za tačke 1 i 4`;
    datumMode = "prisila";
  } else if (variant === "prisila12") {
    title = "3a) Prisila — datum tačke 1 i 2";
    datumDesc = "x₁, y₁, x₂, y₂ = const";
    activePts = points.filter((p) => p.id !== 1 && p.id !== 2);
    datumMode = "prisila";
  } else if (variant === "parcijalni12") {
    title = "3b) Parcijalni trag — datum tačke 1 i 2";
    datumDesc = "Gᵀδ = 0 samo na tačkama 1 i 2 (d = 3)";
    datumMode = "slobodna";
    d = 3;
  } else {
    title = "3c) Slobodna mreža (minimalni trag)";
    datumDesc = "Gᵀδ = 0 na svim tačkama (d = 3)";
    datumMode = "slobodna";
    d = 3;
  }

  const colLabels: string[] = [];
  const xCol = new Map<number, number>();
  const yCol = new Map<number, number>();
  for (const p of activePts) {
    xCol.set(p.id, colLabels.length);
    colLabels.push(`x${p.id}`);
    yCol.set(p.id, colLabels.length);
    colLabels.push(`y${p.id}`);
  }
  const u = colLabels.length;
  const extraCount = variant === "tezine14" ? 4 : 0; // x1, y1, x4, y4
  const n = dists.length + angles.length + extraCount;

  const A = zeros(n, u);
  const w = zeros(n, 1);
  const Q = zeros(n, n);
  const P = zeros(n, n);
  const obsLabels: string[] = [];
  const obsUnits: ('"' | "m")[] = [];
  const approxRows: Net2DModelResult["approxRows"] = [];

  let row = 0;

  // Distances
  for (const dst of dists) {
    const p1 = ptMap.get(dst.from)!;
    const p2 = ptMap.get(dst.to)!;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const d0 = Math.hypot(dx, dy);

    const xi = xCol.get(dst.from);
    const yi = yCol.get(dst.from);
    const xj = xCol.get(dst.to);
    const yj = yCol.get(dst.to);

    if (xi !== undefined) A[row][xi] = -dx / d0;
    if (yi !== undefined) A[row][yi] = -dy / d0;
    if (xj !== undefined) A[row][xj] = dx / d0;
    if (yj !== undefined) A[row][yj] = dy / d0;

    const wVal = d0 - dst.d;
    w[row][0] = wVal;

    const aM = VJEZBA_7_2_RAW.sDistAMm / 1000;
    const bTerm = (VJEZBA_7_2_RAW.sDistBPpm / 1e6) * dst.d;
    const sigmaD = useQuadraticDistError
      ? Math.sqrt(aM * aM + bTerm * bTerm)
      : aM + bTerm;
    Q[row][row] = sigmaD * sigmaD;
    P[row][row] = 1 / (sigmaD * sigmaD);

    const lbl = `d ${dst.from}–${dst.to}`;
    obsLabels.push(lbl);
    obsUnits.push("m");
    approxRows.push({
      idx: row + 1,
      kind: "dužina",
      label: lbl,
      measured: `${dst.d.toFixed(3)} m`,
      approx: `${d0.toFixed(3)} m`,
      sigma: `${(sigmaD * 1000).toFixed(2)} mm`,
      p: P[row][row],
      w: `${wVal.toFixed(4)} m`,
    });
    row++;
  }

  // Horizontal angles: β_ijk = ν_i^k - ν_i^j (eq 7-4, 7-5)
  for (const ang of angles) {
    const pi = ptMap.get(ang.station)!;
    const pj = ptMap.get(ang.left)!;
    const pk = ptMap.get(ang.right)!;

    const dxJ = pj.x - pi.x;
    const dyJ = pj.y - pi.y;
    const dIJ = Math.hypot(dxJ, dyJ);
    const nuJ = azimuthRad(pi, pj);

    const dxK = pk.x - pi.x;
    const dyK = pk.y - pi.y;
    const dIK = Math.hypot(dxK, dyK);
    const nuK = azimuthRad(pi, pk);

    const beta0Deg = normAngleDeg(((nuK - nuJ) * 180) / Math.PI);
    let diffDeg = beta0Deg - ang.deg;
    if (diffDeg > 180) diffDeg -= 360;
    if (diffDeg < -180) diffDeg += 360;
    const wSec = diffDeg * 3600;

    // Derivatives in "/m from eq (7-5)
    const sinJ = Math.sin(nuJ);
    const cosJ = Math.cos(nuJ);
    const sinK = Math.sin(nuK);
    const cosK = Math.cos(nuK);

    const xi = xCol.get(ang.station);
    const yi = yCol.get(ang.station);
    const xj = xCol.get(ang.left);
    const yj = yCol.get(ang.left);
    const xk = xCol.get(ang.right);
    const yk = yCol.get(ang.right);

    if (xi !== undefined) A[row][xi] = RHO * (sinK / dIK - sinJ / dIJ);
    if (yi !== undefined) A[row][yi] = RHO * (-cosK / dIK + cosJ / dIJ);
    if (xj !== undefined) A[row][xj] = RHO * (sinJ / dIJ);
    if (yj !== undefined) A[row][yj] = RHO * (-cosJ / dIJ);
    if (xk !== undefined) A[row][xk] = RHO * (-sinK / dIK);
    if (yk !== undefined) A[row][yk] = RHO * (cosK / dIK);

    w[row][0] = wSec;
    const sig = VJEZBA_7_2_RAW.sAngleSec;
    Q[row][row] = sig * sig;
    P[row][row] = 1 / (sig * sig);

    const lbl = `β ${ang.left}–${ang.station}–${ang.right}`;
    obsLabels.push(lbl);
    obsUnits.push('"');
    approxRows.push({
      idx: row + 1,
      kind: "ugao",
      label: lbl,
      measured: degToDms(ang.deg, 0),
      approx: degToDms(beta0Deg, 1),
      sigma: `${sig.toFixed(1)}"`,
      p: P[row][row],
      w: `${wSec.toFixed(2)}"`,
    });
    row++;
  }

  // Weighted datum pseudo-observations for points 1 and 4
  if (variant === "tezine14") {
    const sig = VJEZBA_7_2_RAW.datumSigM;
    const wt = 1 / (sig * sig);
    for (const pid of [1, 4]) {
      const xc = xCol.get(pid)!;
      const yc = yCol.get(pid)!;
      A[row][xc] = 1;
      w[row][0] = 0;
      Q[row][row] = sig * sig;
      P[row][row] = wt;
      obsLabels.push(`x_${pid}`);
      obsUnits.push("m");
      approxRows.push({
        idx: row + 1,
        kind: "težina",
        label: `x_${pid}`,
        measured: `${ptMap.get(pid)!.x.toFixed(3)} m`,
        approx: `${ptMap.get(pid)!.x.toFixed(3)} m`,
        sigma: `${(sig * 1000).toFixed(1)} mm`,
        p: wt,
        w: "0.0000 m",
      });
      row++;

      A[row][yc] = 1;
      w[row][0] = 0;
      Q[row][row] = sig * sig;
      P[row][row] = wt;
      obsLabels.push(`y_${pid}`);
      obsUnits.push("m");
      approxRows.push({
        idx: row + 1,
        kind: "težina",
        label: `y_${pid}`,
        measured: `${ptMap.get(pid)!.y.toFixed(3)} m`,
        approx: `${ptMap.get(pid)!.y.toFixed(3)} m`,
        sigma: `${(sig * 1000).toFixed(1)} mm`,
        p: wt,
        w: "0.0000 m",
      });
      row++;
    }
  }

  const AT = transpose(A);
  const ATP = matmul(AT, P);
  const N = matmul(ATP, A);
  const uVec = matmul(ATP, w);

  let G: Matrix | null = null;
  let gLabels: string[] = [];
  let M: Matrix | null = null;
  let Minv: Matrix | null = null;
  let Qx: Matrix;
  let maxAG = 0;

  if (datumMode === "slobodna") {
    const datumPts =
      variant === "parcijalni12"
        ? activePts.filter((p) => p.id === 1 || p.id === 2)
        : activePts;
    const datumSet = new Set(datumPts.map((p) => p.id));
    const xc = datumPts.reduce((s, p) => s + p.x, 0) / datumPts.length;
    const yc = datumPts.reduce((s, p) => s + p.y, 0) / datumPts.length;

    G = zeros(u, 3);
    gLabels = ["tx", "ty", "rz"];
    let rNormSq = 0;
    for (const p of datumPts) {
      const xr = p.x - xc;
      const yr = p.y - yc;
      rNormSq += xr * xr + yr * yr;
    }
    const rNorm = Math.sqrt(Math.max(rNormSq, 1e-12));
    const tNorm = 1 / Math.sqrt(datumPts.length);

    for (const p of activePts) {
      if (!datumSet.has(p.id)) continue;
      const ix = xCol.get(p.id)!;
      const iy = yCol.get(p.id)!;
      G[ix][0] = tNorm;
      G[iy][1] = tNorm;
      // Rotation in (x, y): dx = -yr, dy = xr
      G[ix][2] = -(p.y - yc) / rNorm;
      G[iy][2] = (p.x - xc) / rNorm;
    }

    const AG = matmul(A, G);
    for (let i = 0; i < AG.length; i++) {
      for (let j = 0; j < AG[i].length; j++) {
        maxAG = Math.max(maxAG, Math.abs(AG[i][j]));
      }
    }

    M = matAdd(N, matmul(G, transpose(G)));
    Minv = inverse(M);
    Qx = matmul(matmul(Minv, N), Minv);
  } else {
    Qx = inverse(N);
  }

  const delta = matScale(matmul(Qx, uVec), -1);
  const v = matAdd(matmul(A, delta), w);
  const vTPv = matmul(matmul(transpose(v), P), v)[0][0];
  const f = n - u + d;
  const s0 = f > 0 ? Math.sqrt(Math.max(0, vTPv / f)) : 0;

  const sDelta = delta.map((_, i) => [s0 * Math.sqrt(Math.max(0, Qx[i][i]))]);
  const Qvv = matSub(Q, matmul(matmul(A, Qx), AT));
  const { assessment, sumR } = buildAssessment(obsLabels, obsUnits, P, v, Qvv, s0);

  const coords = points.map((p) => {
    const ix = xCol.get(p.id);
    const iy = yCol.get(p.id);
    const dx = ix !== undefined ? delta[ix][0] : 0;
    const dy = iy !== undefined ? delta[iy][0] : 0;
    const sx = ix !== undefined ? sDelta[ix][0] : 0;
    const sy = iy !== undefined ? sDelta[iy][0] : 0;
    return {
      id: p.id,
      x0: p.x,
      y0: p.y,
      dxMm: dx * 1000,
      dyMm: dy * 1000,
      sxMm: sx * 1000,
      syMm: sy * 1000,
      xHat: p.x + dx,
      yHat: p.y + dy,
    };
  });

  return {
    key: variant,
    title,
    datumDesc,
    datumMode,
    n,
    u,
    uFull: u,
    d,
    f,
    colLabels,
    colLabelsFull: colLabels,
    obsLabels,
    obsUnits,
    A,
    Afull: A,
    w,
    Q,
    P,
    N,
    uVec,
    G,
    gLabels,
    M,
    Minv,
    Qx,
    QxFull: Qx,
    delta,
    deltaFull: delta,
    sDelta,
    v,
    Qvv,
    vTPv,
    s0,
    maxAG,
    sumR,
    assessment,
    coords,
    approxRows,
  };
}

export interface TraceInfo {
  totalTerms: { label: string; value: number }[];
  total: number;
  subsetTerms: { label: string; value: number }[];
  subsetTotal: number;
}

export function computeTraceInfo(
  Qx: Matrix,
  colLabels: string[],
  subsetLabels: string[]
): TraceInfo {
  const subsetSet = new Set(subsetLabels);
  const totalTerms: { label: string; value: number }[] = [];
  const subsetTerms: { label: string; value: number }[] = [];
  let total = 0;
  let subsetTotal = 0;
  for (let i = 0; i < colLabels.length; i++) {
    const val = Qx[i]?.[i] ?? 0;
    totalTerms.push({ label: colLabels[i], value: val });
    total += val;
    if (subsetSet.has(colLabels[i])) {
      subsetTerms.push({ label: colLabels[i], value: val });
      subsetTotal += val;
    }
  }
  return { totalTerms, total, subsetTerms, subsetTotal };
}
