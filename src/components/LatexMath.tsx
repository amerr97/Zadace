import React, { useMemo } from "react";
import katex from "katex";
import { Matrix, fmtNum } from "../geodesy/matrix";

interface LatexMathProps {
  tex: string;
  display?: boolean;
  className?: string;
}

export const LatexMath: React.FC<LatexMathProps> = ({
  tex,
  display = false,
  className = "",
}) => {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      return tex;
    }
  }, [tex, display]);

  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export function escapeTexText(s: string): string {
  return s
    .replace(/\\/g, "\\textbackslash ")
    .replace(/([_{}%$&#])/g, "\\$1")
    .replace(/−/g, "-")
    .replace(/″/g, "''")
    .replace(/°/g, "^\\circ ");
}

/** Converts a numerical matrix into textbook LaTeX `\begin{bmatrix}` source */
export function matrixToLatex(
  mat: Matrix,
  options?: {
    symbol?: string;
    decimals?: number;
    alwaysSci?: boolean;
    sciIfSmall?: boolean;
    dimZeros?: boolean;
    cellFormatter?: (val: number, r: number, c: number) => string;
    includeLabels?: boolean;
    rowLabels?: string[];
    colLabels?: string[];
  }
): string {
  const {
    symbol,
    decimals = 3,
    alwaysSci = false,
    sciIfSmall = false,
    dimZeros = false,
    cellFormatter,
    includeLabels = false,
    rowLabels,
    colLabels,
  } = options ?? {};

  const rows = mat.length;
  const cols = rows > 0 ? mat[0].length : 0;

  const fmtCell = (v: number, r: number, c: number): string => {
    if (cellFormatter) {
      return `\\text{${escapeTexText(cellFormatter(v, r, c))}}`;
    }
    if (alwaysSci) {
      if (Math.abs(v) < 1e-18) return "0";
      const [m, e] = v.toExponential(2).split("e");
      return `${m}\\cdot 10^{${Number(e)}}`;
    }
    if (dimZeros && Math.abs(v) < 1e-15) return "0";
    const s = fmtNum(v, decimals, sciIfSmall);
    if (s.includes("e") || s.includes("E")) {
      const [m, e] = s.toLowerCase().split("e");
      return `${m}\\cdot 10^{${Number(e)}}`;
    }
    return s;
  };

  const bodyLines = mat.map((row, r) =>
    row.map((v, c) => fmtCell(v, r, c)).join(" & ")
  );

  const symPrefix = symbol ? `${symbol} ` : "";

  if (!includeLabels || (!rowLabels && !colLabels)) {
    return `${symPrefix}\\begin{bmatrix}\n${bodyLines.join(" \\\\\n")}\n\\end{bmatrix}`;
  }

  // Render aligned textbook row/column labels beside pure LaTeX bmatrix
  const alignCols = "r".repeat(cols);
  const colHdr =
    colLabels && colLabels.length === cols
      ? colLabels
          .map((lbl) => `\\scriptstyle \\text{${escapeTexText(lbl)}}`)
          .join(" & ")
      : "";

  const rowArr =
    rowLabels && rowLabels.length === rows
      ? `\\begin{array}{r}${colHdr ? " \\\\ " : ""}${rowLabels
          .map((lbl) => `\\scriptstyle \\text{${escapeTexText(lbl)}}`)
          .join(" \\\\ ")}\\end{array}\\;`
      : "";

  if (colHdr) {
    return `${symPrefix}${rowArr}\\begin{array}{c}\\begin{array}{${alignCols}}${colHdr}\\end{array} \\\\[-2pt] \\left[\\begin{array}{${alignCols}}${bodyLines.join(" \\\\ ")}\\end{array}\\right]\\end{array}`;
  }

  return `${symPrefix}${rowArr}\\left[\\begin{array}{${alignCols}}${bodyLines.join(" \\\\ ")}\\end{array}\\right]`;
}

/** Convert simple Unicode math formulas to crisp LaTeX for KaTeX display */
export function formulaToLatex(raw: string): string {
  // If caller already passed real LaTeX commands, return as-is
  if (raw.includes("\\")) return raw;
  return raw
    .replace(/vᵀPv/g, "\\mathbf{v}^T \\mathbf{P} \\mathbf{v}")
    .replace(/Aᵀ/g, "\\mathbf{A}^T")
    .replace(/Gᵀ/g, "\\mathbf{G}^T")
    .replace(/·/g, " \\cdot ")
    .replace(/−/g, "-")
    .replace(/×/g, "\\times ")
    .replace(/≤/g, "\\le ")
    .replace(/≥/g, "\\ge ")
    .replace(/√\(([^)]+)\)/g, "\\sqrt{$1}")
    .replace(/Σ/g, "\\Sigma ")
    .replace(/σ₀²/g, "\\sigma_0^2")
    .replace(/σ₀/g, "\\sigma_0")
    .replace(/σᵢ²/g, "\\sigma_i^2")
    .replace(/σᵢ/g, "\\sigma_i")
    .replace(/δᵢ/g, "\\delta_i")
    .replace(/δ/g, "\\boldsymbol{\\delta}")
    .replace(/Qₓ/g, "\\mathbf{Q}_x")
    .replace(/Q_vv/g, "\\mathbf{Q}_{vv}")
    .replace(/Q_δ/g, "\\mathbf{Q}_{\\delta}")
    .replace(/s_δ/g, "s_{\\delta}")
    .replace(/s₀/g, "s_0")
    .replace(/⁻¹/g, "^{-1}")
    .replace(/ᵀ/g, "^T")
    .replace(/²/g, "^2")
    .replace(/₁/g, "_1")
    .replace(/₂/g, "_2")
    .replace(/ₙ/g, "_n")
    .replace(/ᵢ/g, "_i")
    .replace(/ⱼ/g, "_j");
}
