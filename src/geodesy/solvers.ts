import {
  Matrix,
  RHO,
  degToDms,
  directionRad,
  inv3Analytical,
  inverse,
  matAdd,
  matSub,
  matmul,
  maxAbs,
  normalizeRad,
  transpose,
  zenithDeg,
  zeros,
} from "./matrix";
import { GNSSPoint, GNSSVector, TerrestrialDataset } from "./datasets";

export type DatumMode = "prisila" | "slobodna";

export interface ApproxObsRow {
  idx: number;
  kind: "pravac" | "zenitna d." | "kosa dužina" | "visinska razl.";
  from: number;
  to: number;
  measuredLabel: string;
  dx: number;
  dy: number;
  dh: number;
  d: number;
  s: number;
  nu0Deg: number;
  z0Deg: number;
  sigma: number;
  p: number;
  w: number;
  unit: '"' | "m";
}

export interface ObsAssessmentRow {
  idx: number;
  label: string;
  unit: '"' | "m";
  v: number;
  qvv: number;
  r: number;
  sv: number;
  vBar: number;
  slHat: number;
}

export interface AdjustedCoordRow {
  id: number;
  name: string;
  status: "data" | "približna";
  y0: number;
  x0: number;
  h0: number;
  dyMm: number;
  dxMm: number;
  dhMm: number;
  yHat: number;
  xHat: number;
  hHat: number;
  syMm: number;
  sxMm: number;
  shMm: number;
}

export interface StationOrientationRow {
  stationId: number;
  o0Deg: number;
  o0Dms: string;
  doSec: number;
  sDoSec: number;
  oHatDeg: number;
  oHatDms: string;
}

export interface AdjustmentCoreResult {
  n: number;
  u: number;
  uFull: number;
  d: number;
  f: number;
  vTPv: number;
  s0: number;
  sumR: number;
  datumMode: DatumMode;
  obsLabels: string[];
  obsUnits: ('"' | "m")[];
  colLabelsFull: string[];
  colLabels: string[];
  gLabels: string[];
  Afull: Matrix;
  A: Matrix;
  w: Matrix;
  Q: Matrix;
  P: Matrix;
  N: Matrix;
  uVec: Matrix;
  G: Matrix | null;
  M: Matrix | null;
  Minv: Matrix | null;
  maxAG: number;
  Qx: Matrix;
  QxFull: Matrix;
  delta: Matrix;
  deltaFull: Matrix;
  sDelta: Matrix;
  v: Matrix;
  Qvv: Matrix;
  assessment: ObsAssessmentRow[];
}

function solveCore(params: {
  Afull: Matrix;
  Q: Matrix;
  P: Matrix;
  w: Matrix;
  obsLabels: string[];
  obsUnits: ('"' | "m")[];
  colLabelsFull: string[];
  fixedCols: number[];
  datumMode: DatumMode;
  G: Matrix | null;
  gLabels: string[];
  isFullQ?: boolean;
}): AdjustmentCoreResult {
  const {
    Afull,
    Q,
    P,
    w,
    obsLabels,
    obsUnits,
    colLabelsFull,
    fixedCols,
    datumMode,
    G,
    gLabels,
    isFullQ = false,
  } = params;

  const n = Afull.length;
  const uFull = colLabelsFull.length;
  const fixedSet = new Set(fixedCols);

  let A: Matrix;
  let colLabels: string[];
  let activeCols: number[];
  let N: Matrix;
  let uVec: Matrix;
  let M: Matrix | null = null;
  let Minv: Matrix | null = null;
  let Qx: Matrix;
  let QxFull: Matrix;
  let delta: Matrix;
  let deltaFull: Matrix;
  let d = 0;
  let maxAG = 0;

  if (datumMode === "prisila") {
    activeCols = [];
    colLabels = [];
    for (let j = 0; j < uFull; j++) {
      if (!fixedSet.has(j)) {
        activeCols.push(j);
        colLabels.push(colLabelsFull[j]);
      }
    }
    A = Afull.map((row) => activeCols.map((j) => row[j]));
    const AT = transpose(A);
    N = matmul(matmul(AT, P), A);
    uVec = matmul(matmul(AT, P), w);
    Qx = inverse(N);
    delta = matmul(Qx, uVec).map((r) => [-r[0]]);

    QxFull = zeros(uFull, uFull);
    deltaFull = zeros(uFull, 1);
    for (let j = 0; j < activeCols.length; j++) {
      const colOrig = activeCols[j];
      deltaFull[colOrig][0] = delta[j][0];
      for (let i = 0; i < activeCols.length; i++) {
        QxFull[activeCols[i]][colOrig] = Qx[i][j];
      }
    }
  } else {
    if (!G) throw new Error("Nedostaje matrica datuma G za slobodnu mrežu.");
    activeCols = Array.from({ length: uFull }, (_, j) => j);
    colLabels = [...colLabelsFull];
    A = Afull;
    d = G[0].length;
    maxAG = maxAbs(matmul(A, G));
    const AT = transpose(A);
    N = matmul(matmul(AT, P), A);
    uVec = matmul(matmul(AT, P), w);
    M = matAdd(N, matmul(G, transpose(G)));
    Minv = inverse(M);
    Qx = matmul(matmul(Minv, N), Minv);
    QxFull = Qx;
    delta = matmul(Qx, uVec).map((r) => [-r[0]]);
    deltaFull = delta;
  }

  const u = activeCols.length;
  const f = n - u + d;
  const v = matAdd(matmul(A, delta), w);
  const vTPv = matmul(matmul(transpose(v), P), v)[0][0];
  const s0 = f > 0 ? Math.sqrt(Math.max(0, vTPv) / f) : 0;
  const s0k = s0 > 0 ? s0 : 1;

  const sDelta = Qx.map((_, i) => [s0k * Math.sqrt(Math.max(0, Qx[i][i]))]);
  const Qvv = matSub(Q, matmul(matmul(A, Qx), transpose(A)));
  const Rmat = isFullQ ? matmul(P, Qvv) : null;

  let sumR = 0;
  const assessment: ObsAssessmentRow[] = [];
  for (let i = 0; i < n; i++) {
    let qvv = Qvv[i][i];
    if (qvv < 0 && Math.abs(qvv) < 1e-12) qvv = 0;
    const r = Rmat ? Rmat[i][i] : P[i][i] * qvv;
    const sv = qvv > 0 ? s0k * Math.sqrt(qvv) : 0;
    const vVal = v[i][0];
    const vBar = sv > 1e-12 ? Math.abs(vVal) / sv : 0;
    const qHat = Q[i][i] - qvv;
    const slHat = qHat > 0 ? s0k * Math.sqrt(qHat) : 0;
    sumR += r;
    assessment.push({
      idx: i + 1,
      label: obsLabels[i],
      unit: obsUnits[i],
      v: vVal,
      qvv,
      r,
      sv,
      vBar,
      slHat,
    });
  }

  return {
    n,
    u,
    uFull,
    d,
    f,
    vTPv,
    s0,
    sumR,
    datumMode,
    obsLabels,
    obsUnits,
    colLabelsFull,
    colLabels,
    gLabels,
    Afull,
    A,
    w,
    Q,
    P,
    N,
    uVec,
    G,
    M,
    Minv,
    maxAG,
    Qx,
    QxFull,
    delta,
    deltaFull,
    sDelta,
    v,
    Qvv,
    assessment,
  };
}

export interface Terrestrial3DResult extends AdjustmentCoreResult {
  approxRows: ApproxObsRow[];
  stationIds: number[];
  orientations: StationOrientationRow[];
  coords: AdjustedCoordRow[];
  unknownTable: {
    label: string;
    unit: "m" | '"';
    x0: number;
    delta: number;
    sDelta: number;
    xHat: number;
  }[];
}

export function solve3DTerrestrial(
  ds: TerrestrialDataset,
  datumMode: DatumMode,
  fixedPointIds: number[] = ds.defaultFixed
): Terrestrial3DResult {
  const ptMap = new Map(ds.points.map((p, idx) => [p.id, { p, idx }]));
  const brPt = ds.points.length;

  const stationIds: number[] = [];
  for (const obs of ds.directions) {
    if (!stationIds.includes(obs.from)) stationIds.push(obs.from);
  }
  const nSt = stationIds.length;

  const orij0 = new Map<number, number>();
  for (const obs of ds.directions) {
    if (!orij0.has(obs.from)) {
      const p1 = ptMap.get(obs.from)!.p;
      const p2 = ptMap.get(obs.to)!.p;
      const nu = directionRad(p1.y, p1.x, p2.y, p2.x);
      orij0.set(obs.from, normalizeRad(nu - (obs.deg * Math.PI) / 180));
    }
  }

  const uFull = 3 * brPt + nSt;
  const nObs = ds.directions.length + ds.zeniths.length + ds.distances.length + ds.heightDiffs.length;

  const colLabelsFull: string[] = [];
  for (const p of ds.points) {
    colLabelsFull.push(`x${p.name}`, `y${p.name}`, `H${p.name}`);
  }
  for (const sid of stationIds) {
    colLabelsFull.push(`o${ptMap.get(sid)!.p.name}`);
  }

  const Afull = zeros(nObs, uFull);
  const Q = zeros(nObs, nObs);
  const P = zeros(nObs, nObs);
  const w = zeros(nObs, 1);
  const obsLabels: string[] = [];
  const obsUnits: ('"' | "m")[] = [];
  const approxRows: ApproxObsRow[] = [];

  let idx = 0;

  for (const obs of ds.directions) {
    const { p: p1, idx: i1 } = ptMap.get(obs.from)!;
    const { p: p2, idx: i2 } = ptMap.get(obs.to)!;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dh = p2.h - p1.h;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2);
    const s = Math.sqrt(d2 + dh * dh);
    const a12 = (-RHO * dy) / d2;
    const b12 = (RHO * dx) / d2;

    Afull[idx][3 * i1] = -a12;
    Afull[idx][3 * i1 + 1] = -b12;
    Afull[idx][3 * i2] = a12;
    Afull[idx][3 * i2 + 1] = b12;
    const stCol = 3 * brPt + stationIds.indexOf(obs.from);
    Afull[idx][stCol] = -1;

    const nu = directionRad(p1.y, p1.x, p2.y, p2.x);
    const o0 = orij0.get(obs.from)!;
    const wVal = normalizeRad(nu - o0 - (obs.deg * Math.PI) / 180) * RHO;
    const sig = obs.sigmaSec;
    const pVal = 1 / (sig * sig);

    w[idx][0] = wVal;
    Q[idx][idx] = sig * sig;
    P[idx][idx] = pVal;
    obsLabels.push(`α ${p1.name}–${p2.name}`);
    obsUnits.push('"');
    approxRows.push({
      idx: idx + 1,
      kind: "pravac",
      from: p1.id,
      to: p2.id,
      measuredLabel: degToDms(obs.deg, 0),
      dx,
      dy,
      dh,
      d,
      s,
      nu0Deg: (nu * 180) / Math.PI,
      z0Deg: zenithDeg(dx, dy, dh),
      sigma: sig,
      p: pVal,
      w: wVal,
      unit: '"',
    });
    idx++;
  }

  for (const obs of ds.zeniths) {
    const { p: p1, idx: i1 } = ptMap.get(obs.from)!;
    const { p: p2, idx: i2 } = ptMap.get(obs.to)!;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dh = p2.h - p1.h;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2);
    const s2 = d2 + dh * dh;
    const s = Math.sqrt(s2);
    const z0 = zenithDeg(dx, dy, dh);

    const a12 = (RHO * dx * dh) / (d * s2);
    const b12 = (RHO * dy * dh) / (d * s2);
    const c12 = (-RHO * d) / s2;

    Afull[idx][3 * i1] = -a12;
    Afull[idx][3 * i1 + 1] = -b12;
    Afull[idx][3 * i1 + 2] = -c12;
    Afull[idx][3 * i2] = a12;
    Afull[idx][3 * i2 + 1] = b12;
    Afull[idx][3 * i2 + 2] = c12;

    const wVal = (z0 - obs.deg) * 3600;
    const sig = obs.sigmaSec;
    const pVal = 1 / (sig * sig);
    const nu = directionRad(p1.y, p1.x, p2.y, p2.x);

    w[idx][0] = wVal;
    Q[idx][idx] = sig * sig;
    P[idx][idx] = pVal;
    obsLabels.push(`Z ${p1.name}–${p2.name}`);
    obsUnits.push('"');
    approxRows.push({
      idx: idx + 1,
      kind: "zenitna d.",
      from: p1.id,
      to: p2.id,
      measuredLabel: degToDms(obs.deg, 0),
      dx,
      dy,
      dh,
      d,
      s,
      nu0Deg: (nu * 180) / Math.PI,
      z0Deg: z0,
      sigma: sig,
      p: pVal,
      w: wVal,
      unit: '"',
    });
    idx++;
  }

  for (const obs of ds.distances) {
    const { p: p1, idx: i1 } = ptMap.get(obs.from)!;
    const { p: p2, idx: i2 } = ptMap.get(obs.to)!;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dh = p2.h - p1.h;
    const d = Math.hypot(dx, dy);
    const s = Math.sqrt(dx * dx + dy * dy + dh * dh);

    Afull[idx][3 * i1] = -dx / s;
    Afull[idx][3 * i1 + 1] = -dy / s;
    Afull[idx][3 * i1 + 2] = -dh / s;
    Afull[idx][3 * i2] = dx / s;
    Afull[idx][3 * i2 + 1] = dy / s;
    Afull[idx][3 * i2 + 2] = dh / s;

    const wVal = s - obs.s;
    const varS = (obs.aMm * 1e-3) ** 2 + (obs.bPpm * 1e-6 * obs.s) ** 2;
    const sig = Math.sqrt(varS);
    const pVal = 1 / varS;
    const nu = directionRad(p1.y, p1.x, p2.y, p2.x);

    w[idx][0] = wVal;
    Q[idx][idx] = varS;
    P[idx][idx] = pVal;
    obsLabels.push(`s ${p1.name}–${p2.name}`);
    obsUnits.push("m");
    approxRows.push({
      idx: idx + 1,
      kind: "kosa dužina",
      from: p1.id,
      to: p2.id,
      measuredLabel: `${obs.s.toFixed(3)} m`,
      dx,
      dy,
      dh,
      d,
      s,
      nu0Deg: (nu * 180) / Math.PI,
      z0Deg: zenithDeg(dx, dy, dh),
      sigma: sig,
      p: pVal,
      w: wVal,
      unit: "m",
    });
    idx++;
  }

  for (const obs of ds.heightDiffs) {
    const { p: p1, idx: i1 } = ptMap.get(obs.from)!;
    const { p: p2, idx: i2 } = ptMap.get(obs.to)!;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dh = p2.h - p1.h;
    const d = Math.hypot(dx, dy);
    const s = Math.sqrt(dx * dx + dy * dy + dh * dh);

    Afull[idx][3 * i1 + 2] = -1;
    Afull[idx][3 * i2 + 2] = 1;

    const wVal = dh - obs.dh;
    const sig = obs.sigmaMm / 1000;
    const pVal = 1 / (sig * sig);
    const nu = directionRad(p1.y, p1.x, p2.y, p2.x);

    w[idx][0] = wVal;
    Q[idx][idx] = sig * sig;
    P[idx][idx] = pVal;
    obsLabels.push(`Δh ${p1.name}–${p2.name}`);
    obsUnits.push("m");
    approxRows.push({
      idx: idx + 1,
      kind: "visinska razl.",
      from: p1.id,
      to: p2.id,
      measuredLabel: `${obs.dh.toFixed(3)} m`,
      dx,
      dy,
      dh,
      d,
      s,
      nu0Deg: (nu * 180) / Math.PI,
      z0Deg: zenithDeg(dx, dy, dh),
      sigma: sig,
      p: pVal,
      w: wVal,
      unit: "m",
    });
    idx++;
  }

  const fixedCols: number[] = [];
  for (const pid of fixedPointIds) {
    const entry = ptMap.get(pid);
    if (entry) {
      fixedCols.push(3 * entry.idx, 3 * entry.idx + 1, 3 * entry.idx + 2);
    }
  }

  // Free network datum matrix G (d=4: tx, ty, tH, rH)
  const yG = ds.points.reduce((a, p) => a + p.y, 0) / brPt;
  const xG = ds.points.reduce((a, p) => a + p.x, 0) / brPt;
  const G = zeros(uFull, 4);
  for (let i = 0; i < brPt; i++) {
    const dxG = ds.points[i].x - xG;
    const dyG = ds.points[i].y - yG;
    G[3 * i][0] = 1;
    G[3 * i + 1][1] = 1;
    G[3 * i + 2][2] = 1;
    G[3 * i][3] = dyG;
    G[3 * i + 1][3] = -dxG;
  }
  for (let k = 0; k < nSt; k++) {
    G[3 * brPt + k][3] = -1;
  }

  const core = solveCore({
    Afull,
    Q,
    P,
    w,
    obsLabels,
    obsUnits,
    colLabelsFull,
    fixedCols,
    datumMode,
    G: datumMode === "slobodna" ? G : null,
    gLabels: ["tx", "ty", "tH", "rH"],
  });

  const s0k = core.s0 > 0 ? core.s0 : 1;
  const coords: AdjustedCoordRow[] = ds.points.map((p, i) => {
    const dx = core.deltaFull[3 * i][0];
    const dy = core.deltaFull[3 * i + 1][0];
    const dh = core.deltaFull[3 * i + 2][0];
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      y0: p.y,
      x0: p.x,
      h0: p.h,
      dyMm: dy * 1000,
      dxMm: dx * 1000,
      dhMm: dh * 1000,
      yHat: p.y + dy,
      xHat: p.x + dx,
      hHat: p.h + dh,
      syMm: s0k * Math.sqrt(Math.max(0, core.QxFull[3 * i + 1][3 * i + 1])) * 1000,
      sxMm: s0k * Math.sqrt(Math.max(0, core.QxFull[3 * i][3 * i])) * 1000,
      shMm: s0k * Math.sqrt(Math.max(0, core.QxFull[3 * i + 2][3 * i + 2])) * 1000,
    };
  });

  const orientations: StationOrientationRow[] = stationIds.map((sid, k) => {
    let o0Deg = (orij0.get(sid)! * 180) / Math.PI;
    if (o0Deg < 0) o0Deg += 360;
    const doSec = core.deltaFull[3 * brPt + k][0];
    const sDoSec = s0k * Math.sqrt(Math.max(0, core.QxFull[3 * brPt + k][3 * brPt + k]));
    let oHatDeg = o0Deg + doSec / 3600;
    oHatDeg = ((oHatDeg % 360) + 360) % 360;
    return {
      stationId: sid,
      o0Deg,
      o0Dms: degToDms(o0Deg, 1),
      doSec,
      sDoSec,
      oHatDeg,
      oHatDms: degToDms(oHatDeg, 1),
    };
  });

  const unknownTable = core.colLabels.map((lbl, idxU) => {
    const isOrij = lbl.startsWith("o");
    const deltaVal = core.delta[idxU][0];
    const sdVal = core.sDelta[idxU][0];
    let x0 = 0;
    let xHat = 0;
    if (isOrij) {
      const stName = lbl.slice(1);
      const st = orientations.find((o) => String(o.stationId) === stName)!;
      x0 = st.o0Deg;
      xHat = st.oHatDeg;
    } else {
      const ptName = lbl.slice(1);
      const c = coords.find((cc) => cc.name === ptName)!;
      if (lbl.startsWith("x")) {
        x0 = c.x0;
        xHat = c.xHat;
      } else if (lbl.startsWith("y")) {
        x0 = c.y0;
        xHat = c.yHat;
      } else {
        x0 = c.h0;
        xHat = c.hHat;
      }
    }
    return {
      label: lbl,
      unit: isOrij ? ('"' as const) : ("m" as const),
      x0,
      delta: deltaVal,
      sDelta: sdVal,
      xHat,
    };
  });

  return {
    ...core,
    approxRows,
    stationIds,
    orientations,
    coords,
    unknownTable,
  };
}

export interface ReductionRow {
  from: number;
  to: number;
  s: number;
  zDeg: number;
  sigmaS: number;
  sigmaZSec: number;
  d: number;
  sigmaD: number;
  dh: number;
  sigmaDh: number;
}

export interface ComparisonRow {
  label: string;
  v3dMm: number;
  v12dMm: number;
  diffMm: number;
  s3dMm: number;
  s12dMm: number;
}

export interface Split1D2DResult {
  reductionRows: ReductionRow[];
  useErrorProp: boolean;
  res2D: AdjustmentCoreResult & {
    coords2D: { id: number; name: string; status: string; y0: number; x0: number; dyMm: number; dxMm: number; yHat: number; xHat: number; syMm: number; sxMm: number }[];
    orientations2D: StationOrientationRow[];
  };
  res1DTG: AdjustmentCoreResult & { heights: { id: number; name: string; status: string; h0: number; dhMm: number; hHat: number; shMm: number }[] };
  res1DT: AdjustmentCoreResult & { heights: { id: number; name: string; status: string; h0: number; dhMm: number; hHat: number; shMm: number }[] };
  res1DG: AdjustmentCoreResult & { heights: { id: number; name: string; status: string; h0: number; dhMm: number; hHat: number; shMm: number }[] };
  comparison: ComparisonRow[];
  accuracySummary: { variant: string; n: number; u: number; f: number; vTPv: number; s0: number }[];
}

export function solve3DTo1D2D(
  ds: TerrestrialDataset,
  datumMode: DatumMode,
  useErrorProp: boolean,
  res3D: Terrestrial3DResult,
  fixedPointIds: number[] = ds.defaultFixed
): Split1D2DResult {
  const ptMap = new Map(ds.points.map((p, idx) => [p.id, { p, idx }]));
  const brPt = ds.points.length;

  const reductionRows: ReductionRow[] = [];
  for (const dist of ds.distances) {
    let zDeg = 90;
    let sigZ = 5;
    let found = false;
    for (const z of ds.zeniths) {
      if (z.from === dist.from && z.to === dist.to) {
        zDeg = z.deg;
        sigZ = z.sigmaSec;
        found = true;
        break;
      }
      if (z.from === dist.to && z.to === dist.from) {
        zDeg = 180 - z.deg;
        sigZ = z.sigmaSec;
        found = true;
        break;
      }
    }
    if (!found) continue;
    const zRad = (zDeg * Math.PI) / 180;
    const sinZ = Math.sin(zRad);
    const cosZ = Math.cos(zRad);
    const sigS = Math.sqrt((dist.aMm * 1e-3) ** 2 + (dist.bPpm * 1e-6 * dist.s) ** 2);
    const d = dist.s * sinZ;
    const sigmaD = useErrorProp
      ? Math.sqrt((sigS * sinZ) ** 2 + ((dist.s * cosZ * sigZ) / RHO) ** 2)
      : sigS;
    const dh = dist.s * cosZ;
    const sigmaDh = Math.sqrt((sigS * cosZ) ** 2 + ((dist.s * sinZ * sigZ) / RHO) ** 2);
    reductionRows.push({
      from: dist.from,
      to: dist.to,
      s: dist.s,
      zDeg,
      sigmaS: sigS,
      sigmaZSec: sigZ,
      d,
      sigmaD,
      dh,
      sigmaDh,
    });
  }

  // 2D sub-network
  const stationIds: number[] = [];
  for (const obs of ds.directions) {
    if (!stationIds.includes(obs.from)) stationIds.push(obs.from);
  }
  const nSt = stationIds.length;
  const orij0 = new Map<number, number>();
  for (const obs of ds.directions) {
    if (!orij0.has(obs.from)) {
      const p1 = ptMap.get(obs.from)!.p;
      const p2 = ptMap.get(obs.to)!.p;
      const nu = directionRad(p1.y, p1.x, p2.y, p2.x);
      orij0.set(obs.from, normalizeRad(nu - (obs.deg * Math.PI) / 180));
    }
  }

  const n2 = ds.directions.length + reductionRows.length;
  const u2Full = 2 * brPt + nSt;
  const A2 = zeros(n2, u2Full);
  const Q2 = zeros(n2, n2);
  const P2 = zeros(n2, n2);
  const w2 = zeros(n2, 1);
  const obs2Labels: string[] = [];
  const obs2Units: ('"' | "m")[] = [];
  const col2LabelsFull: string[] = [];
  for (const p of ds.points) col2LabelsFull.push(`x${p.name}`, `y${p.name}`);
  for (const sid of stationIds) col2LabelsFull.push(`o${ptMap.get(sid)!.p.name}`);

  let idx = 0;
  for (const obs of ds.directions) {
    const { p: p1, idx: i1 } = ptMap.get(obs.from)!;
    const { p: p2, idx: i2 } = ptMap.get(obs.to)!;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const d2 = dx * dx + dy * dy;
    const a12 = (-RHO * dy) / d2;
    const b12 = (RHO * dx) / d2;
    A2[idx][2 * i1] = -a12;
    A2[idx][2 * i1 + 1] = -b12;
    A2[idx][2 * i2] = a12;
    A2[idx][2 * i2 + 1] = b12;
    A2[idx][2 * brPt + stationIds.indexOf(obs.from)] = -1;
    const nu = directionRad(p1.y, p1.x, p2.y, p2.x);
    w2[idx][0] = normalizeRad(nu - orij0.get(obs.from)! - (obs.deg * Math.PI) / 180) * RHO;
    Q2[idx][idx] = obs.sigmaSec ** 2;
    P2[idx][idx] = 1 / obs.sigmaSec ** 2;
    obs2Labels.push(`α ${p1.name}–${p2.name}`);
    obs2Units.push('"');
    idx++;
  }
  for (const red of reductionRows) {
    const { p: p1, idx: i1 } = ptMap.get(red.from)!;
    const { p: p2, idx: i2 } = ptMap.get(red.to)!;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const d0 = Math.hypot(dx, dy);
    A2[idx][2 * i1] = -dx / d0;
    A2[idx][2 * i1 + 1] = -dy / d0;
    A2[idx][2 * i2] = dx / d0;
    A2[idx][2 * i2 + 1] = dy / d0;
    w2[idx][0] = d0 - red.d;
    Q2[idx][idx] = red.sigmaD ** 2;
    P2[idx][idx] = 1 / red.sigmaD ** 2;
    obs2Labels.push(`d ${p1.name}–${p2.name}`);
    obs2Units.push("m");
    idx++;
  }

  const fixed2Cols: number[] = [];
  for (const pid of fixedPointIds) {
    const e = ptMap.get(pid);
    if (e) fixed2Cols.push(2 * e.idx, 2 * e.idx + 1);
  }
  const yG = ds.points.reduce((a, p) => a + p.y, 0) / brPt;
  const xG = ds.points.reduce((a, p) => a + p.x, 0) / brPt;
  const G2 = zeros(u2Full, 3);
  for (let i = 0; i < brPt; i++) {
    G2[2 * i][0] = 1;
    G2[2 * i + 1][1] = 1;
    G2[2 * i][2] = ds.points[i].y - yG;
    G2[2 * i + 1][2] = -(ds.points[i].x - xG);
  }
  for (let k = 0; k < nSt; k++) G2[2 * brPt + k][2] = -1;

  const core2 = solveCore({
    Afull: A2,
    Q: Q2,
    P: P2,
    w: w2,
    obsLabels: obs2Labels,
    obsUnits: obs2Units,
    colLabelsFull: col2LabelsFull,
    fixedCols: fixed2Cols,
    datumMode,
    G: datumMode === "slobodna" ? G2 : null,
    gLabels: ["tx", "ty", "r"],
  });

  const s0k2 = core2.s0 > 0 ? core2.s0 : 1;
  const coords2D = ds.points.map((p, i) => {
    const dx = core2.deltaFull[2 * i][0];
    const dy = core2.deltaFull[2 * i + 1][0];
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      y0: p.y,
      x0: p.x,
      dyMm: dy * 1000,
      dxMm: dx * 1000,
      yHat: p.y + dy,
      xHat: p.x + dx,
      syMm: s0k2 * Math.sqrt(Math.max(0, core2.QxFull[2 * i + 1][2 * i + 1])) * 1000,
      sxMm: s0k2 * Math.sqrt(Math.max(0, core2.QxFull[2 * i][2 * i])) * 1000,
    };
  });
  const orientations2D: StationOrientationRow[] = stationIds.map((sid, k) => {
    let o0Deg = (orij0.get(sid)! * 180) / Math.PI;
    if (o0Deg < 0) o0Deg += 360;
    const doSec = core2.deltaFull[2 * brPt + k][0];
    const sDoSec = s0k2 * Math.sqrt(Math.max(0, core2.QxFull[2 * brPt + k][2 * brPt + k]));
    const oHatDeg = (((o0Deg + doSec / 3600) % 360) + 360) % 360;
    return { stationId: sid, o0Deg, o0Dms: degToDms(o0Deg, 1), doSec, sDoSec, oHatDeg, oHatDms: degToDms(oHatDeg, 1) };
  });

  // 1D helper
  const col1Labels = ds.points.map((p) => `H${p.name}`);
  const fixed1Cols = fixedPointIds
    .map((pid) => ptMap.get(pid)?.idx)
    .filter((v): v is number => v !== undefined);
  const G1 = Array.from({ length: brPt }, () => [1]);

  const solve1DSub = (
    items: { label: string; from: number; to: number; dh: number; sigma: number }[]
  ) => {
    const n1 = items.length;
    const A1 = zeros(n1, brPt);
    const Q1 = zeros(n1, n1);
    const P1 = zeros(n1, n1);
    const w1 = zeros(n1, 1);
    items.forEach((it, r) => {
      const { p: p1, idx: i1 } = ptMap.get(it.from)!;
      const { p: p2, idx: i2 } = ptMap.get(it.to)!;
      A1[r][i1] = -1;
      A1[r][i2] = 1;
      w1[r][0] = p2.h - p1.h - it.dh;
      Q1[r][r] = it.sigma ** 2;
      P1[r][r] = 1 / it.sigma ** 2;
    });
    const core1 = solveCore({
      Afull: A1,
      Q: Q1,
      P: P1,
      w: w1,
      obsLabels: items.map((x) => x.label),
      obsUnits: items.map(() => "m"),
      colLabelsFull: col1Labels,
      fixedCols: fixed1Cols,
      datumMode,
      G: datumMode === "slobodna" ? G1 : null,
      gLabels: ["tH"],
    });
    const s0k1 = core1.s0 > 0 ? core1.s0 : 1;
    const heights = ds.points.map((p, i) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      h0: p.h,
      dhMm: core1.deltaFull[i][0] * 1000,
      hHat: p.h + core1.deltaFull[i][0],
      shMm: s0k1 * Math.sqrt(Math.max(0, core1.QxFull[i][i])) * 1000,
    }));
    return { ...core1, heights };
  };

  const trigItems = reductionRows.map((r) => ({
    label: `trig ${ptMap.get(r.from)!.p.name}–${ptMap.get(r.to)!.p.name}`,
    from: r.from,
    to: r.to,
    dh: r.dh,
    sigma: r.sigmaDh,
  }));
  const geomItems = ds.heightDiffs.map((h) => ({
    label: `nivel. ${ptMap.get(h.from)!.p.name}–${ptMap.get(h.to)!.p.name}`,
    from: h.from,
    to: h.to,
    dh: h.dh,
    sigma: h.sigmaMm / 1000,
  }));

  const res1DTG = solve1DSub([...trigItems, ...geomItems]);
  const res1DT = solve1DSub(trigItems);
  const res1DG = solve1DSub(geomItems);

  // Comparison table for free points (or all points in free network)
  const targetPts =
    datumMode === "prisila"
      ? ds.points.filter((p) => !fixedPointIds.includes(p.id))
      : ds.points;

  const comparison: ComparisonRow[] = [];
  for (const p of targetPts) {
    const c3 = res3D.coords.find((c) => c.id === p.id)!;
    const c2 = coords2D.find((c) => c.id === p.id)!;
    const c1 = res1DTG.heights.find((c) => c.id === p.id)!;
    comparison.push(
      { label: `x${p.name}`, v3dMm: c3.dxMm, v12dMm: c2.dxMm, diffMm: c3.dxMm - c2.dxMm, s3dMm: c3.sxMm, s12dMm: c2.sxMm },
      { label: `y${p.name}`, v3dMm: c3.dyMm, v12dMm: c2.dyMm, diffMm: c3.dyMm - c2.dyMm, s3dMm: c3.syMm, s12dMm: c2.syMm },
      { label: `H${p.name}`, v3dMm: c3.dhMm, v12dMm: c1.dhMm, diffMm: c3.dhMm - c1.dhMm, s3dMm: c3.shMm, s12dMm: c1.shMm }
    );
  }

  const accuracySummary = [
    { variant: "3D model", n: res3D.n, u: res3D.u, f: res3D.f, vTPv: res3D.vTPv, s0: res3D.s0 },
    { variant: "2D dio", n: core2.n, u: core2.u, f: core2.f, vTPv: core2.vTPv, s0: core2.s0 },
    { variant: "1D: T + G", n: res1DTG.n, u: res1DTG.u, f: res1DTG.f, vTPv: res1DTG.vTPv, s0: res1DTG.s0 },
    { variant: "1D: samo T", n: res1DT.n, u: res1DT.u, f: res1DT.f, vTPv: res1DT.vTPv, s0: res1DT.s0 },
    { variant: "1D: samo G", n: res1DG.n, u: res1DG.u, f: res1DG.f, vTPv: res1DG.vTPv, s0: res1DG.s0 },
  ];

  return {
    reductionRows,
    useErrorProp,
    res2D: { ...core2, coords2D, orientations2D },
    res1DTG,
    res1DT,
    res1DG,
    comparison,
    accuracySummary,
  };
}

export interface VectorInversionDetail {
  label: string;
  Qmm: Matrix;
  Qm: Matrix;
  detMm6: number;
  P: Matrix;
  cofactors: { pX: number; pY: number; pZ: number; pXY: number; pXZ: number; pYZ: number };
}

export interface GNSSResult extends AdjustmentCoreResult {
  vectorInversions: VectorInversionDetail[];
  coords: {
    id: number;
    name: string;
    status: string;
    x0: number;
    y0: number;
    z0: number;
    dxMm: number;
    dyMm: number;
    dzMm: number;
    sxMm: number;
    syMm: number;
    szMm: number;
    xHat: number;
    yHat: number;
    zHat: number;
  }[];
}

export function solve3DGNSS(
  points: GNSSPoint[],
  vectors: GNSSVector[],
  fixedPointIds: number[],
  datumMode: DatumMode
): GNSSResult {
  const ptMap = new Map(points.map((p, idx) => [p.id, { p, idx }]));
  const brPt = points.length;
  const nObs = 3 * vectors.length;
  const uFull = 3 * brPt;

  const Afull = zeros(nObs, uFull);
  const Q = zeros(nObs, nObs);
  const P = zeros(nObs, nObs);
  const w = zeros(nObs, 1);
  const obsLabels: string[] = [];
  const obsUnits: ('"' | "m")[] = [];
  const colLabelsFull: string[] = [];
  for (const p of points) colLabelsFull.push(`X${p.name}`, `Y${p.name}`, `Z${p.name}`);

  const vectorInversions: VectorInversionDetail[] = [];

  vectors.forEach((v, k) => {
    const { p: p1, idx: i1 } = ptMap.get(v.from)!;
    const { p: p2, idx: i2 } = ptMap.get(v.to)!;
    const b0 = 3 * k;

    Afull[b0][3 * i1] = -1;
    Afull[b0][3 * i2] = 1;
    Afull[b0 + 1][3 * i1 + 1] = -1;
    Afull[b0 + 1][3 * i2 + 1] = 1;
    Afull[b0 + 2][3 * i1 + 2] = -1;
    Afull[b0 + 2][3 * i2 + 2] = 1;

    w[b0][0] = p2.x - p1.x - v.dx;
    w[b0 + 1][0] = p2.y - p1.y - v.dy;
    w[b0 + 2][0] = p2.z - p1.z - v.dz;

    const Qmm: Matrix = [
      [v.sx2, v.sxy, v.sxz],
      [v.sxy, v.sy2, v.syz],
      [v.sxz, v.syz, v.sz2],
    ];
    const Qm = Qmm.map((row) => row.map((val) => val * 1e-6));
    const { detMm6, P: Pk, cofactors } = inv3Analytical(Qmm);
    vectorInversions.push({
      label: `${p1.name}–${p2.name}`,
      Qmm,
      Qm,
      detMm6,
      P: Pk,
      cofactors,
    });
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        Q[b0 + r][b0 + c] = Qm[r][c];
        P[b0 + r][b0 + c] = Pk[r][c];
      }
    }
    obsLabels.push(`ΔX${p1.name}–${p2.name}`, `ΔY${p1.name}–${p2.name}`, `ΔZ${p1.name}–${p2.name}`);
    obsUnits.push("m", "m", "m");
  });

  const fixedCols: number[] = [];
  for (const pid of fixedPointIds) {
    const e = ptMap.get(pid);
    if (e) fixedCols.push(3 * e.idx, 3 * e.idx + 1, 3 * e.idx + 2);
  }

  const G = zeros(uFull, 3);
  for (let i = 0; i < brPt; i++) {
    G[3 * i][0] = 1;
    G[3 * i + 1][1] = 1;
    G[3 * i + 2][2] = 1;
  }

  const core = solveCore({
    Afull,
    Q,
    P,
    w,
    obsLabels,
    obsUnits,
    colLabelsFull,
    fixedCols,
    datumMode,
    G: datumMode === "slobodna" ? G : null,
    gLabels: ["tX", "tY", "tZ"],
    isFullQ: true,
  });

  const s0k = core.s0 > 0 ? core.s0 : 1;
  const coords = points.map((p, i) => {
    const dx = core.deltaFull[3 * i][0];
    const dy = core.deltaFull[3 * i + 1][0];
    const dz = core.deltaFull[3 * i + 2][0];
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      x0: p.x,
      y0: p.y,
      z0: p.z,
      dxMm: dx * 1000,
      dyMm: dy * 1000,
      dzMm: dz * 1000,
      sxMm: s0k * Math.sqrt(Math.max(0, core.QxFull[3 * i][3 * i])) * 1000,
      syMm: s0k * Math.sqrt(Math.max(0, core.QxFull[3 * i + 1][3 * i + 1])) * 1000,
      szMm: s0k * Math.sqrt(Math.max(0, core.QxFull[3 * i + 2][3 * i + 2])) * 1000,
      xHat: p.x + dx,
      yHat: p.y + dy,
      zHat: p.z + dz,
    };
  });

  return {
    ...core,
    vectorInversions,
    coords,
  };
}
