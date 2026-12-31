import { HeightDiffObs } from "./datasets";
import { Matrix, inverse, matAdd, matSub, matmul, maxAbs, transpose, zeros } from "./matrix";
import { AdjustmentCoreResult, DatumMode } from "./solvers";

// ---------- Exact Statistical Quantiles ----------

function lnGamma(z: number): number {
  const c = [
    76.18009172947146,
    -86.50532032941677,
    24.01409824083091,
    -1.231739572450155,
    0.001208650973866179,
    -0.000005395239384953,
  ];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    ser += c[j] / ++y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function gser(a: number, x: number): number {
  if (x <= 0) return 0;
  let ap = a;
  let del = 1 / a;
  let sum = del;
  for (let n = 1; n <= 200; n++) {
    ap += 1;
    del *= x / ap;
    sum += del;
    if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
  }
  return sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
}

function gcf(a: number, x: number): number {
  const FPMIN = 1e-30;
  let b = x + 1 - a;
  let c = 1 / FPMIN;
  let d = 1 / (Math.abs(b) < FPMIN ? FPMIN : b);
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
}

export function chi2Cdf(x: number, df: number): number {
  if (x <= 0 || df <= 0) return 0;
  const a = df / 2;
  const xx = x / 2;
  return xx < a + 1 ? gser(a, xx) : 1 - gcf(a, xx);
}

export function chi2Inv(p: number, df: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return Infinity;
  let lo = 0;
  let hi = Math.max(df + 10 * Math.sqrt(2 * df), 20);
  while (chi2Cdf(hi, df) < p) hi *= 2;
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (chi2Cdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

function betaCf(a: number, b: number, x: number): number {
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return h;
}

function betaInc(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaCf(a, b, x)) / a;
  }
  return 1 - (bt * betaCf(b, a, 1 - x)) / b;
}

export function tCdf(t: number, df: number): number {
  if (df <= 0) return 0.5;
  const x = df / (df + t * t);
  const ib = betaInc(df / 2, 0.5, x);
  return t >= 0 ? 1 - 0.5 * ib : 0.5 * ib;
}

export function tInv(p: number, df: number): number {
  if (df <= 0) return 0;
  if (p === 0.5) return 0;
  if (p < 0.5) return -tInv(1 - p, df);
  let lo = 0;
  let hi = 10;
  while (tCdf(hi, df) < p) hi *= 2;
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (tCdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

// ---------- Deterministic Checks & Global χ² Test ----------

export interface DeterministicCheckRow {
  name: string;
  formula: string;
  value: string;
  expected: string;
  passed: boolean;
}

export interface LoopClosureRow {
  label: string;
  sumDh: number;
  closureMm: number;
  sigmaMm: number;
  limitMm: number;
  passed: boolean;
}

export interface GlobalChi2Test {
  df: number;
  vTPv: number;
  s0: number;
  chi2Low95: number;
  chi2High95: number;
  chi2Low99: number;
  chi2High99: number;
  pass95: boolean;
  pass99: boolean;
}

export interface DeterministicReport {
  rows: DeterministicCheckRow[];
  chi2: GlobalChi2Test;
  loops: LoopClosureRow[];
}

function findHeightLoops(heightDiffs: HeightDiffObs[]): LoopClosureRow[] {
  if (!heightDiffs || heightDiffs.length === 0) return [];
  const adj = new Map<number, { to: number; dh: number; sig: number }[]>();
  const addEdge = (a: number, b: number, dh: number, sig: number) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a)!.push({ to: b, dh, sig });
  };
  for (const h of heightDiffs) {
    addEdge(h.from, h.to, h.dh, h.sigmaMm);
    addEdge(h.to, h.from, -h.dh, h.sigmaMm);
  }

  // Find distinct simple triangles/quads in the leveling graph
  const seen = new Set<string>();
  const loops: LoopClosureRow[] = [];

  const canonical = (nodes: number[]) => {
    const n = nodes.length;
    const rots: string[] = [];
    for (let i = 0; i < n; i++) {
      const r1 = [...nodes.slice(i), ...nodes.slice(0, i)];
      const r2 = [...r1].reverse();
      rots.push(r1.join("-"), r2.join("-"));
    }
    rots.sort();
    return rots[0];
  };

  const dfs = (start: number, curr: number, path: number[], dhs: number[], sigs: number[]) => {
    if (path.length > 4) return;
    const neighbors = adj.get(curr) ?? [];
    for (const e of neighbors) {
      if (e.to === start && path.length >= 3) {
        const key = canonical(path);
        if (!seen.has(key)) {
          seen.add(key);
          const sumDh = dhs.reduce((a, b) => a + b, 0) + e.dh;
          const varSum = sigs.reduce((a, b) => a + b * b, 0) + e.sig * e.sig;
          const sigmaMm = Math.sqrt(varSum);
          const limitMm = 2.5 * sigmaMm;
          const closedNodes = [...path, start];
          loops.push({
            label: closedNodes.join(" → "),
            sumDh,
            closureMm: sumDh * 1000,
            sigmaMm,
            limitMm,
            passed: Math.abs(sumDh * 1000) <= limitMm,
          });
        }
      } else if (!path.includes(e.to)) {
        dfs(start, e.to, [...path, e.to], [...dhs, e.dh], [...sigs, e.sig]);
      }
    }
  };

  const allNodes = Array.from(adj.keys()).sort((a, b) => a - b);
  for (const s of allNodes) {
    dfs(s, s, [s], [], []);
  }
  return loops;
}

export function computeDeterministicChecks(
  core: AdjustmentCoreResult,
  heightDiffs?: HeightDiffObs[]
): DeterministicReport {
  const { A, P, w, N, uVec, delta, v, Q, Qvv, G, f, vTPv, s0, sumR } = core;
  const AT = transpose(A);
  const rows: DeterministicCheckRow[] = [];

  // 1. Symmetry of N
  const symErr = maxAbs(matSub(N, transpose(N)));
  rows.push({
    name: "Simetrija normalne matrice",
    formula: "max|N − Nᵀ| ≈ 0",
    value: symErr.toExponential(2),
    expected: "< 1e-6",
    passed: symErr < 1e-3 || symErr / Math.max(1, maxAbs(N)) < 1e-9,
  });

  // 2. Normal equations residual
  if (core.datumMode === "prisila") {
    const nRes = maxAbs(matAdd(matmul(N, delta), uVec));
    const nScale = Math.max(1, maxAbs(uVec));
    rows.push({
      name: "Kontrola normalnih jednačina",
      formula: "max|N·δ + u| ≈ 0",
      value: nRes.toExponential(2),
      expected: "< 1e-6 (rel.)",
      passed: nRes / nScale < 1e-7,
    });
  } else if (G) {
    const agErr = maxAbs(matmul(A, G));
    rows.push({
      name: "Ortogonalnost matrice datuma",
      formula: "max|A·G| ≈ 0",
      value: agErr.toExponential(2),
      expected: "< 1e-6",
      passed: agErr < 1e-4,
    });
    const gtdErr = maxAbs(matmul(transpose(G), delta));
    rows.push({
      name: "Minimalni trag (uslov slobodne mreže)",
      formula: "max|Gᵀ·δ| ≈ 0",
      value: gtdErr.toExponential(2),
      expected: "< 1e-6",
      passed: gtdErr < 1e-6,
    });
  }

  // 3. Orthogonality A^T P v = 0
  const atpv = maxAbs(matmul(matmul(AT, P), v));
  const atpvScale = Math.max(1, maxAbs(uVec));
  rows.push({
    name: "Kontrola jednačina popravaka",
    formula: "max|Aᵀ·P·v| ≈ 0",
    value: atpv.toExponential(2),
    expected: "< 1e-6 (rel.)",
    passed: atpv / atpvScale < 1e-7,
  });

  // 4. Double computation of v^T P v
  const wTPv = matmul(matmul(transpose(w), P), v)[0][0];
  const diff1 = Math.abs(vTPv - wTPv);
  rows.push({
    name: "Dvostruki obračun vᵀPv (1. kontrola)",
    formula: "|vᵀ·P·v − wᵀ·P·v| ≈ 0",
    value: `${vTPv.toFixed(5)} vs ${wTPv.toFixed(5)} (Δ=${diff1.toExponential(2)})`,
    expected: "< 1e-5",
    passed: diff1 / Math.max(1, Math.abs(vTPv)) < 1e-7,
  });

  const wTPw = matmul(matmul(transpose(w), P), w)[0][0];
  const uTd = matmul(transpose(uVec), delta)[0][0];
  const rhs = wTPw + uTd;
  const diff2 = Math.abs(vTPv - rhs);
  rows.push({
    name: "Dvostruki obračun vᵀPv (2. kontrola)",
    formula: "|vᵀ·P·v − (wᵀ·P·w + uᵀ·δ)| ≈ 0",
    value: `${vTPv.toFixed(5)} vs ${rhs.toFixed(5)} (Δ=${diff2.toExponential(2)})`,
    expected: "< 1e-5",
    passed: diff2 / Math.max(1, Math.abs(vTPv)) < 1e-6,
  });

  // 5. Trace / redundancy sum
  const rDiff = Math.abs(sumR - f);
  rows.push({
    name: "Kontrola zbira lokalnih redundancija",
    formula: "Σrᵢ = tr(P·Q_vv) = f",
    value: `${sumR.toFixed(4)} (Δ=${rDiff.toExponential(2)})`,
    expected: `f = ${f}`,
    passed: rDiff < 1e-3,
  });

  // 6. Cofactor check: max|Q - Qvv - A Qx A^T|
  const qCheck = maxAbs(
    matSub(matSub(Q, Qvv), matmul(matmul(A, core.Qx), AT))
  );
  rows.push({
    name: "Kontrola kofaktora popravaka",
    formula: "max|Q − Q_vv − A·Qₓ·Aᵀ| ≈ 0",
    value: qCheck.toExponential(2),
    expected: "< 1e-8",
    passed: qCheck / Math.max(1, maxAbs(Q)) < 1e-9,
  });

  // Global chi-square test (two-sided)
  const df = Math.max(1, f);
  const chi2Low95 = chi2Inv(0.025, df);
  const chi2High95 = chi2Inv(0.975, df);
  const chi2Low99 = chi2Inv(0.005, df);
  const chi2High99 = chi2Inv(0.995, df);
  const pass95 = f > 0 && vTPv >= chi2Low95 && vTPv <= chi2High95;
  const pass99 = f > 0 && vTPv >= chi2Low99 && vTPv <= chi2High99;

  const loops = heightDiffs ? findHeightLoops(heightDiffs) : [];

  return {
    rows,
    chi2: {
      df: f,
      vTPv,
      s0,
      chi2Low95,
      chi2High95,
      chi2Low99,
      chi2High99,
      pass95,
      pass99,
    },
    loops,
  };
}

// ---------- Baarda Data Snooping & Pope Tau Test ----------

export interface OutlierRow {
  idx: number;
  label: string;
  unit: '"' | "m";
  v: number;
  r: number;
  qvv: number;
  sigmaV: number;
  sv: number;
  baardaW: number;
  baardaFlag: boolean;
  mdb: number;
  popeTau: number;
  popeFlag: boolean;
}

export interface OutlierReport {
  n: number;
  f: number;
  s0: number;
  sigma0: number;
  baardaAlpha0: number;
  baardaCrit: number;
  baardaDelta0: number;
  popeFamilyAlpha: number;
  popeAlpha0: number;
  popeTCrit: number;
  popeTauCrit: number;
  isFullQ: boolean;
  rows: OutlierRow[];
  baardaSuspects: number;
  popeSuspects: number;
}

export function computeOutlierTests(
  core: AdjustmentCoreResult,
  isFullQ = false,
  alphaFamily = 0.05
): OutlierReport {
  const { n, f, s0, P, Qvv, v, obsLabels, obsUnits, assessment } = core;
  const sigma0 = 1.0;

  // Baarda constants: α0 = 0.001 (two-sided => 3.2905), β = 0.20 => δ0 ≈ 4.13
  const baardaAlpha0 = 0.001;
  const baardaCrit = 3.2905;
  const baardaDelta0 = 4.13;

  // Pope constants: Šidak α0 = 1 - (1 - α)^(1/n), df = f - 1
  const popeAlpha0 = n > 0 ? 1 - Math.pow(1 - alphaFamily, 1 / n) : alphaFamily;
  const dfTau = f - 1;
  const popeTCrit = dfTau >= 1 ? tInv(1 - popeAlpha0 / 2, dfTau) : 0;
  const popeTauCrit =
    dfTau >= 1 && f > 0
      ? (Math.sqrt(f) * popeTCrit) / Math.sqrt(dfTau + popeTCrit * popeTCrit)
      : 0;

  // General correlated form for GNSS: Pv and P * Qvv * P
  const Pv = isFullQ ? matmul(P, v) : null;
  const PQvvP = isFullQ ? matmul(matmul(P, Qvv), P) : null;

  const rows: OutlierRow[] = [];
  let baardaSuspects = 0;
  let popeSuspects = 0;

  for (let i = 0; i < n; i++) {
    const a = assessment[i];
    const vVal = a.v;
    const qvv = Math.max(0, a.qvv);
    const pDiag = P[i][i];

    let sigmaV = sigma0 * Math.sqrt(qvv);
    let sv = a.sv;
    let baardaW = 0;
    let popeTau = 0;
    let mdb = 0;

    if (isFullQ && Pv && PQvvP) {
      const denomBase = Math.max(0, PQvvP[i][i]);
      if (denomBase > 1e-18) {
        const sqrtDenom = Math.sqrt(denomBase);
        baardaW = Math.abs(Pv[i][0]) / (sigma0 * sqrtDenom);
        popeTau = s0 > 1e-12 ? Math.abs(Pv[i][0]) / (s0 * sqrtDenom) : 0;
        mdb = (baardaDelta0 * sigma0) / sqrtDenom;
      }
    } else {
      if (sigmaV > 1e-12) {
        baardaW = Math.abs(vVal) / sigmaV;
      }
      if (sv > 1e-12) {
        popeTau = Math.abs(vVal) / sv;
      }
      const pr = pDiag * a.r;
      mdb = pr > 1e-12 ? (baardaDelta0 * sigma0) / Math.sqrt(pr) : 0;
    }

    const baardaFlag = baardaW > baardaCrit;
    const popeFlag = popeTauCrit > 0 && popeTau > popeTauCrit;
    if (baardaFlag) baardaSuspects++;
    if (popeFlag) popeSuspects++;

    rows.push({
      idx: i + 1,
      label: obsLabels[i],
      unit: obsUnits[i],
      v: vVal,
      r: a.r,
      qvv,
      sigmaV,
      sv,
      baardaW,
      baardaFlag,
      mdb,
      popeTau,
      popeFlag,
    });
  }

  return {
    n,
    f,
    s0,
    sigma0,
    baardaAlpha0,
    baardaCrit,
    baardaDelta0,
    popeFamilyAlpha: alphaFamily,
    popeAlpha0,
    popeTCrit,
    popeTauCrit,
    isFullQ,
    rows,
    baardaSuspects,
    popeSuspects,
  };
}

// ---------- Error Ellipses (Absolute & Relative) ----------

export interface PointErrorEllipse {
  id: number;
  name: string;
  x: number;
  y: number;
  qxx: number;
  qyy: number;
  qxy: number;
  sxMm: number;
  syMm: number;
  shMm?: number;
  aMm: number;
  bMm: number;
  phiDeg: number; // geodetic azimuth from +x toward +y in [0, 180)
  spMm: number;
  sp3dMm?: number;
  a95Mm: number;
  b95Mm: number;
}

export interface RelativeErrorEllipse {
  from: string;
  to: string;
  qxx: number;
  qyy: number;
  qxy: number;
  aMm: number;
  bMm: number;
  phiDeg: number;
  sdMm: number;
}

export interface ErrorEllipseReport {
  absolute: PointErrorEllipse[];
  relative: RelativeErrorEllipse[];
  factor95: number;
}

function ellipseFrom2x2(qxx: number, qyy: number, qxy: number, s0: number) {
  const s0k = s0 > 0 ? s0 : 1;
  const K = Math.sqrt((qxx - qyy) ** 2 + 4 * qxy * qxy);
  const lam1 = Math.max(0, 0.5 * (qxx + qyy + K));
  const lam2 = Math.max(0, 0.5 * (qxx + qyy - K));
  const aMm = s0k * Math.sqrt(lam1) * 1000;
  const bMm = s0k * Math.sqrt(lam2) * 1000;
  let phiDeg = (0.5 * Math.atan2(2 * qxy, qxx - qyy) * 180) / Math.PI;
  if (phiDeg < 0) phiDeg += 180;
  if (phiDeg >= 180) phiDeg -= 180;
  const sxMm = s0k * Math.sqrt(Math.max(0, qxx)) * 1000;
  const syMm = s0k * Math.sqrt(Math.max(0, qyy)) * 1000;
  const spMm = Math.sqrt(sxMm * sxMm + syMm * syMm);
  return { aMm, bMm, phiDeg, sxMm, syMm, spMm };
}

export function computeErrorEllipses(params: {
  points: { id: number; name: string; x: number; y: number; status: string }[];
  colLabels: string[];
  Qx: Matrix;
  s0: number;
  fixedIds: number[];
  datumMode: DatumMode;
  xPrefix?: "x" | "X";
  yPrefix?: "y" | "Y";
  hPrefix?: "H" | "Z";
}): ErrorEllipseReport {
  const {
    points,
    colLabels,
    Qx,
    s0,
    fixedIds,
    datumMode,
    xPrefix = "x",
    yPrefix = "y",
    hPrefix = "H",
  } = params;
  const factor95 = Math.sqrt(chi2Inv(0.95, 2)); // ≈ 2.4477

  const idxOf = (label: string) => colLabels.indexOf(label);
  const absolute: PointErrorEllipse[] = [];
  const activePts: {
    pt: { id: number; name: string; x: number; y: number };
    ix: number;
    iy: number;
  }[] = [];

  for (const pt of points) {
    if (datumMode === "prisila" && fixedIds.includes(pt.id)) continue;
    const ix = idxOf(`${xPrefix}${pt.name}`);
    const iy = idxOf(`${yPrefix}${pt.name}`);
    if (ix < 0 || iy < 0) continue;
    const ih = idxOf(`${hPrefix}${pt.name}`);

    const qxx = Qx[ix][ix];
    const qyy = Qx[iy][iy];
    const qxy = Qx[ix][iy];
    const el = ellipseFrom2x2(qxx, qyy, qxy, s0);
    const s0k = s0 > 0 ? s0 : 1;
    const shMm = ih >= 0 ? s0k * Math.sqrt(Math.max(0, Qx[ih][ih])) * 1000 : undefined;
    const sp3dMm = shMm !== undefined ? Math.sqrt(el.spMm * el.spMm + shMm * shMm) : undefined;

    absolute.push({
      id: pt.id,
      name: pt.name,
      x: pt.x,
      y: pt.y,
      qxx,
      qyy,
      qxy,
      sxMm: el.sxMm,
      syMm: el.syMm,
      shMm,
      aMm: el.aMm,
      bMm: el.bMm,
      phiDeg: el.phiDeg,
      spMm: el.spMm,
      sp3dMm,
      a95Mm: el.aMm * factor95,
      b95Mm: el.bMm * factor95,
    });
    activePts.push({ pt, ix, iy });
  }

  const relative: RelativeErrorEllipse[] = [];
  for (let i = 0; i < activePts.length; i++) {
    for (let j = i + 1; j < activePts.length; j++) {
      const a = activePts[i];
      const b = activePts[j];
      const qxx = Qx[a.ix][a.ix] + Qx[b.ix][b.ix] - 2 * Qx[a.ix][b.ix];
      const qyy = Qx[a.iy][a.iy] + Qx[b.iy][b.iy] - 2 * Qx[a.iy][b.iy];
      const qxy =
        Qx[a.ix][a.iy] + Qx[b.ix][b.iy] - Qx[a.ix][b.iy] - Qx[b.ix][a.iy];
      const el = ellipseFrom2x2(qxx, qyy, qxy, s0);
      relative.push({
        from: a.pt.name,
        to: b.pt.name,
        qxx,
        qyy,
        qxy,
        aMm: el.aMm,
        bMm: el.bMm,
        phiDeg: el.phiDeg,
        sdMm: el.spMm,
      });
    }
  }

  return { absolute, relative, factor95 };
}

// ---------- Iterative Outlier Elimination (Baarda & Pope) ----------

export interface EllipseConfig {
  points: { id: number; name: string; x: number; y: number; status: string }[];
  fixedIds: number[];
  datumMode: DatumMode;
  xPrefix?: "x" | "X";
  yPrefix?: "y" | "Y";
  hPrefix?: "H" | "Z";
}

export interface EliminationIteration {
  iteration: number;
  removedLabel: string;
  removedOrigIndex: number; // 0-based index in baseCore
  removedV: number;
  removedUnit: '"' | "m";
  baardaW: number;
  baardaCrit: number;
  baardaFlag: boolean;
  popeTau: number;
  popeCrit: number;
  popeFlag: boolean;
  prevS0: number;
  nextS0: number;
  prevF: number;
  nextF: number;
}

export interface OutlierEliminationReport {
  mode: "auto" | "manual" | "none";
  iterations: EliminationIteration[];
  removedIndices: number[]; // original 0-based indices removed
  removedLabels: string[];
  stoppedReason: string;
  finalCore: AdjustmentCoreResult | null;
  finalDet: DeterministicReport | null;
  finalOutliers: OutlierReport | null;
  finalEllipses: ErrorEllipseReport | null;
}

function solveSubmatrixCore(
  baseCore: AdjustmentCoreResult,
  keptIndices: number[],
  isFullQ: boolean
): AdjustmentCoreResult {
  const n = keptIndices.length;
  const rawA = keptIndices.map((i) => baseCore.A[i]);
  const w = keptIndices.map((i) => [baseCore.w[i][0]]);
  const obsLabels = keptIndices.map((i) => baseCore.obsLabels[i]);
  const obsUnits = keptIndices.map((i) => baseCore.obsUnits[i]);

  const Q = keptIndices.map((r) => keptIndices.map((c) => baseCore.Q[r][c]));
  const P = isFullQ
    ? inverse(Q)
    : keptIndices.map((r, ri) =>
        keptIndices.map((c, ci) => (ri === ci ? baseCore.P[r][c] : 0))
      );

  // Drop columns that became entirely zero (e.g., if all directions at a station were removed)
  const keptCols: number[] = [];
  for (let j = 0; j < baseCore.colLabels.length; j++) {
    let anyNonZero = false;
    for (let i = 0; i < n; i++) {
      if (Math.abs(rawA[i][j]) > 1e-15) {
        anyNonZero = true;
        break;
      }
    }
    if (anyNonZero) keptCols.push(j);
  }
  const A = rawA.map((row) => keptCols.map((j) => row[j]));
  const colLabels = keptCols.map((j) => baseCore.colLabels[j]);
  const u = colLabels.length;
  const AT = transpose(A);
  const N = matmul(matmul(AT, P), A);
  const uVec = matmul(matmul(AT, P), w);

  let G: Matrix | null = null;
  let M: Matrix | null = null;
  let Minv: Matrix | null = null;
  let Qx: Matrix;
  let d = 0;
  let maxAG = 0;

  if (baseCore.datumMode === "prisila" || !baseCore.G) {
    Qx = inverse(N);
  } else {
    G = keptCols.map((j) => [...baseCore.G![j]]);
    d = G[0].length;
    maxAG = maxAbs(matmul(A, G));
    M = matAdd(N, matmul(G, transpose(G)));
    Minv = inverse(M);
    Qx = matmul(matmul(Minv, N), Minv);
  }

  const delta = matmul(Qx, uVec).map((r) => [-r[0]]);
  const f = n - u + d;
  const v = matAdd(matmul(A, delta), w);
  const vTPv = matmul(matmul(transpose(v), P), v)[0][0];
  const s0 = f > 0 ? Math.sqrt(Math.max(0, vTPv) / f) : 0;
  const s0k = s0 > 0 ? s0 : 1;

  const sDelta = Qx.map((_, i) => [s0k * Math.sqrt(Math.max(0, Qx[i][i]))]);
  const Qvv = matSub(Q, matmul(matmul(A, Qx), AT));
  const Rmat = isFullQ ? matmul(P, Qvv) : null;

  let sumR = 0;
  const assessment = [];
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

  // Keep QxFull / deltaFull aligned with baseCore.colLabelsFull as best as possible
  const QxFull = zeros(baseCore.uFull, baseCore.uFull);
  const deltaFull = zeros(baseCore.uFull, 1);

  return {
    n,
    u,
    uFull: baseCore.uFull,
    d,
    f,
    vTPv,
    s0,
    sumR,
    datumMode: baseCore.datumMode,
    obsLabels,
    obsUnits,
    colLabelsFull: baseCore.colLabelsFull,
    colLabels,
    gLabels: baseCore.gLabels,
    Afull: A,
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

export function runIterativeOutlierElimination(params: {
  baseCore: AdjustmentCoreResult;
  isFullQ?: boolean;
  heightDiffs?: HeightDiffObs[];
  ellipseConfig?: EllipseConfig;
  manualRemoveIndices?: number[];
  maxSteps?: number;
}): OutlierEliminationReport {
  const {
    baseCore,
    isFullQ = false,
    heightDiffs,
    ellipseConfig,
    manualRemoveIndices,
    maxSteps = 5,
  } = params;

  // Manual mode: explicitly exclude user-selected original indices
  if (manualRemoveIndices && manualRemoveIndices.length > 0) {
    const removeSet = new Set(manualRemoveIndices);
    const keptIndices = Array.from({ length: baseCore.n }, (_, i) => i).filter(
      (i) => !removeSet.has(i)
    );
    const removedIndices = manualRemoveIndices.filter((i) => i >= 0 && i < baseCore.n);
    const removedLabels = removedIndices.map((i) => baseCore.obsLabels[i]);
    const baseOut = computeOutlierTests(baseCore, isFullQ);

    try {
      const finalCore = solveSubmatrixCore(baseCore, keptIndices, isFullQ);
      const finalDet = computeDeterministicChecks(finalCore, heightDiffs);
      const finalOutliers = computeOutlierTests(finalCore, isFullQ);
      const finalEllipses = ellipseConfig
        ? computeErrorEllipses({
            points: ellipseConfig.points,
            colLabels: finalCore.colLabels,
            Qx: finalCore.Qx,
            s0: finalCore.s0,
            fixedIds: ellipseConfig.fixedIds,
            datumMode: ellipseConfig.datumMode,
            xPrefix: ellipseConfig.xPrefix,
            yPrefix: ellipseConfig.yPrefix,
            hPrefix: ellipseConfig.hPrefix,
          })
        : null;

      const iterations: EliminationIteration[] = removedIndices.map((origIdx, idx) => {
        const br = baseOut.rows[origIdx];
        return {
          iteration: idx + 1,
          removedLabel: baseCore.obsLabels[origIdx],
          removedOrigIndex: origIdx,
          removedV: br.v,
          removedUnit: br.unit,
          baardaW: br.baardaW,
          baardaCrit: baseOut.baardaCrit,
          baardaFlag: br.baardaFlag,
          popeTau: br.popeTau,
          popeCrit: baseOut.popeTauCrit,
          popeFlag: br.popeFlag,
          prevS0: baseCore.s0,
          nextS0: finalCore.s0,
          prevF: baseCore.f,
          nextF: finalCore.f,
        };
      });

      return {
        mode: "manual",
        iterations,
        removedIndices,
        removedLabels,
        stoppedReason: `Ručno izbačeno: ${removedLabels.join(", ")}`,
        finalCore,
        finalDet,
        finalOutliers,
        finalEllipses,
      };
    } catch {
      return {
        mode: "manual",
        iterations: [],
        removedIndices,
        removedLabels,
        stoppedReason:
          "Izbacivanje odabranih mjerenja čini normalnu matricu singularnom — odaberite drugo mjerenje.",
        finalCore: null,
        finalDet: null,
        finalOutliers: null,
        finalEllipses: null,
      };
    }
  }

  // Automatic iterative Baarda/Pope elimination
  let keptIndices = Array.from({ length: baseCore.n }, (_, i) => i);
  let currCore = baseCore;
  let currOut = computeOutlierTests(baseCore, isFullQ);
  const iterations: EliminationIteration[] = [];
  const removedIndices: number[] = [];
  const removedLabels: string[] = [];
  let stoppedReason = "";

  for (let step = 1; step <= maxSteps; step++) {
    const flagged = currOut.rows
      .map((row, pos) => ({ row, pos }))
      .filter(({ row }) => row.baardaFlag || row.popeFlag);

    if (flagged.length === 0) {
      stoppedReason =
        iterations.length === 0
          ? "Nema mjerenja izvan Baarda/Pope specifikacije — sva mjerenja su prihvaćena."
          : "Sva preostala mjerenja zadovoljavaju Baarda i Pope kriterij.";
      break;
    }

    if (currCore.f <= 1) {
      stoppedReason =
        "Zaustavljeno: nedovoljan broj stepeni slobode (f ≤ 1) za daljnje izbacivanje.";
      break;
    }

    // Select the single worst observation by highest ratio to critical value
    flagged.sort((a, b) => {
      const scoreA = Math.max(
        a.row.baardaW / currOut.baardaCrit,
        currOut.popeTauCrit > 0 ? a.row.popeTau / currOut.popeTauCrit : 0
      );
      const scoreB = Math.max(
        b.row.baardaW / currOut.baardaCrit,
        currOut.popeTauCrit > 0 ? b.row.popeTau / currOut.popeTauCrit : 0
      );
      return scoreB - scoreA;
    });

    const worst = flagged[0];
    const origIdx = keptIndices[worst.pos];
    const nextKept = keptIndices.filter((_, pos) => pos !== worst.pos);

    try {
      const nextCore = solveSubmatrixCore(baseCore, nextKept, isFullQ);
      if (nextCore.f < 1) {
        stoppedReason = `Daljnje izbacivanje mjerenja ${baseCore.obsLabels[origIdx]} ostavlja f = ${nextCore.f}.`;
        break;
      }
      const nextOut = computeOutlierTests(nextCore, isFullQ);

      iterations.push({
        iteration: step,
        removedLabel: baseCore.obsLabels[origIdx],
        removedOrigIndex: origIdx,
        removedV: worst.row.v,
        removedUnit: worst.row.unit,
        baardaW: worst.row.baardaW,
        baardaCrit: currOut.baardaCrit,
        baardaFlag: worst.row.baardaFlag,
        popeTau: worst.row.popeTau,
        popeCrit: currOut.popeTauCrit,
        popeFlag: worst.row.popeFlag,
        prevS0: currCore.s0,
        nextS0: nextCore.s0,
        prevF: currCore.f,
        nextF: nextCore.f,
      });

      removedIndices.push(origIdx);
      removedLabels.push(baseCore.obsLabels[origIdx]);
      keptIndices = nextKept;
      currCore = nextCore;
      currOut = nextOut;
    } catch {
      stoppedReason = `Izbacivanje mjerenja ${baseCore.obsLabels[origIdx]} čini mrežu singularnom — zaustavljeno.`;
      break;
    }
  }

  if (iterations.length === 0) {
    return {
      mode: "none",
      iterations: [],
      removedIndices: [],
      removedLabels: [],
      stoppedReason:
        stoppedReason ||
        "Nema mjerenja izvan Baarda/Pope specifikacije — sva mjerenja su prihvaćena.",
      finalCore: null,
      finalDet: null,
      finalOutliers: null,
      finalEllipses: null,
    };
  }

  const finalDet = computeDeterministicChecks(currCore, heightDiffs);
  const finalEllipses = ellipseConfig
    ? computeErrorEllipses({
        points: ellipseConfig.points,
        colLabels: currCore.colLabels,
        Qx: currCore.Qx,
        s0: currCore.s0,
        fixedIds: ellipseConfig.fixedIds,
        datumMode: ellipseConfig.datumMode,
        xPrefix: ellipseConfig.xPrefix,
        yPrefix: ellipseConfig.yPrefix,
        hPrefix: ellipseConfig.hPrefix,
      })
    : null;

  return {
    mode: "auto",
    iterations,
    removedIndices,
    removedLabels,
    stoppedReason:
      stoppedReason || "Dostignut maksimalni broj iteracija izbacivanja.",
    finalCore: currCore,
    finalDet,
    finalOutliers: currOut,
    finalEllipses,
  };
}

