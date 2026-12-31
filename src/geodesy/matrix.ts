export type Matrix = number[][];

export const RHO = 206264.806247;

export function zeros(rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, () => Array(cols).fill(0));
}

export function transpose(A: Matrix): Matrix {
  if (A.length === 0) return [];
  const rows = A.length;
  const cols = A[0].length;
  const T = zeros(cols, rows);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      T[j][i] = A[i][j];
    }
  }
  return T;
}

export function matmul(A: Matrix, B: Matrix): Matrix {
  const m = A.length;
  const k = A[0].length;
  const n = B[0].length;
  const C = zeros(m, n);
  for (let i = 0; i < m; i++) {
    for (let t = 0; t < k; t++) {
      const a = A[i][t];
      if (a === 0) continue;
      for (let j = 0; j < n; j++) {
        C[i][j] += a * B[t][j];
      }
    }
  }
  return C;
}

export function matAdd(A: Matrix, B: Matrix): Matrix {
  return A.map((row, i) => row.map((v, j) => v + B[i][j]));
}

export function matSub(A: Matrix, B: Matrix): Matrix {
  return A.map((row, i) => row.map((v, j) => v - B[i][j]));
}

export function matScale(A: Matrix, s: number): Matrix {
  return A.map((row) => row.map((v) => v * s));
}

export function maxAbs(A: Matrix): number {
  let mx = 0;
  for (let i = 0; i < A.length; i++) {
    for (let j = 0; j < A[i].length; j++) {
      const av = Math.abs(A[i][j]);
      if (av > mx) mx = av;
    }
  }
  return mx;
}

export function inverse(M: Matrix): Matrix {
  const n = M.length;
  const aug = M.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(aug[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-18) {
      throw new Error(`Matrica je singularna (kolona ${col + 1}).`);
    }
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }
    const diag = aug[col][col];
    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] /= diag;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) {
        aug[r][j] -= factor * aug[col][j];
      }
    }
  }

  return aug.map((row) => row.slice(n));
}

export function det3(Q: Matrix): number {
  const [[qx, qxy, qxz], [, qy, qyz], [, , qz]] = Q;
  return (
    qx * qy * qz +
    2 * qxy * qxz * qyz -
    qx * qyz * qyz -
    qy * qxz * qxz -
    qz * qxy * qxy
  );
}

export function inv3Analytical(Qmm: Matrix): { detMm6: number; P: Matrix; cofactors: { pX: number; pY: number; pZ: number; pXY: number; pXZ: number; pYZ: number } } {
  const [[qx, qxy, qxz], [, qy, qyz], [, , qz]] = Qmm;
  const detMm6 = det3(Qmm);
  const pX = ((qy * qz - qyz * qyz) / detMm6) * 1e6;
  const pY = ((qx * qz - qxz * qxz) / detMm6) * 1e6;
  const pZ = ((qx * qy - qxy * qxy) / detMm6) * 1e6;
  const pXY = ((qxz * qyz - qxy * qz) / detMm6) * 1e6;
  const pXZ = ((qxy * qyz - qxz * qy) / detMm6) * 1e6;
  const pYZ = ((qxy * qxz - qx * qyz) / detMm6) * 1e6;
  return {
    detMm6,
    P: [
      [pX, pXY, pXZ],
      [pXY, pY, pYZ],
      [pXZ, pYZ, pZ],
    ],
    cofactors: { pX, pY, pZ, pXY, pXZ, pYZ },
  };
}

export function roundTo(val: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * f) / f;
}

export function dmsToDeg(d: number, m: number, s: number): number {
  return d + m / 60 + s / 3600;
}

export function packedDmsToDeg(packed: number): number {
  const sign = packed < 0 ? -1 : 1;
  const abs = Math.abs(packed);
  const d = Math.floor(abs + 1e-9);
  const remMin = (abs - d) * 100;
  const m = Math.floor(remMin + 1e-9);
  const s = (remMin - m) * 100;
  return sign * (d + m / 60 + s / 3600);
}

export function degToDms(deg: number, secDecimals = 1): string {
  const sign = deg < 0 ? "-" : "";
  let v = Math.abs(deg);
  let d = Math.floor(v);
  const ost = (v - d) * 60;
  let m = Math.floor(ost);
  let s = roundTo((ost - m) * 60, secDecimals);
  if (s >= 60) {
    s -= 60;
    m += 1;
  }
  if (m >= 60) {
    m -= 60;
    d += 1;
  }
  const mm = String(m).padStart(2, "0");
  const ss = s.toFixed(secDecimals).padStart(secDecimals > 0 ? 3 + secDecimals : 2, "0");
  return `${sign}${d}°${mm}'${ss}"`;
}

export function normalizeRad(u: number): number {
  let r = u;
  const pi2 = 2 * Math.PI;
  while (r > Math.PI) r -= pi2;
  while (r < -Math.PI) r += pi2;
  return r;
}

export function directionRad(y1: number, x1: number, y2: number, x2: number): number {
  const dy = y2 - y1;
  const dx = x2 - x1;
  const ang = Math.atan2(dy, dx);
  return ang < 0 ? ang + 2 * Math.PI : ang;
}

export function zenithDeg(dx: number, dy: number, dH: number): number {
  const dHor = Math.hypot(dx, dy);
  if (dHor === 0) return dH >= 0 ? 0 : 180;
  return 90 - (Math.atan(dH / dHor) * 180) / Math.PI;
}

export function fmtNum(val: number, decimals = 3, sciIfSmall = false): string {
  if (!Number.isFinite(val)) return "—";
  if (Math.abs(val) === 0) return (0).toFixed(decimals);
  if (sciIfSmall && (Math.abs(val) < 1e-3 || Math.abs(val) >= 1e6)) {
    return val.toExponential(3).toUpperCase();
  }
  const fixed = val.toFixed(decimals);
  // Avoid displaying "-0.000"
  if (/^-0(\.0+)?$/.test(fixed)) return fixed.slice(1);
  return fixed;
}
