import React, { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Matrix, fmtNum } from "../geodesy/matrix";
import { LatexMath, formulaToLatex, matrixToLatex } from "./LatexMath";

export interface MatrixBlockProps {
  /** Schoolbook title shown directly above the matrix */
  title: string;
  /** Symbolic formula displayed directly above the matrix */
  formula: React.ReactNode;
  /** Optional explicit LaTeX formula override */
  latexFormula?: string;
  /** Optional note (kept minimal / ignored when compact layout prefers zero comments) */
  note?: React.ReactNode;
  /** Numerical matrix values */
  matrix: Matrix;
  /** Optional row labels */
  rowLabels?: string[];
  /** Optional column labels */
  colLabels?: string[];
  /** Optional decimal places globally */
  decimals?: number;
  /** Format small/large numbers in scientific notation */
  sciIfSmall?: boolean;
  /** Always format in scientific notation */
  alwaysSci?: boolean;
  /** Highlight main diagonal cells */
  highlightDiag?: boolean;
  /** Optional custom formatter per cell */
  cellFormatter?: (val: number, r: number, c: number) => string;
  /** Optional symbol shown before the opening bracket (e.g. "A =") */
  symbol?: string;
  /** Compact padding for dense or paired matrices */
  compact?: boolean;
  /** Emphasize zero entries subtly */
  dimZeros?: boolean;
  /** Header text for the top-left corner cell */
  cornerLabel?: string;
  /** Render compact diagonal representation (n×1 or 1×n) if matrix is square diagonal */
  forceTable?: boolean;
  /** Optional extra className for grid pairing */
  className?: string;
}

export const MatrixBlock: React.FC<MatrixBlockProps> = ({
  title,
  formula,
  latexFormula,
  matrix,
  rowLabels,
  colLabels,
  decimals = 3,
  sciIfSmall = false,
  alwaysSci = false,
  highlightDiag = false,
  cellFormatter,
  symbol,
  compact = false,
  dimZeros = false,
  cornerLabel = "",
  forceTable = false,
  className = "",
}) => {
  const [copiedCsv, setCopiedCsv] = useState(false);
  const [copiedTex, setCopiedTex] = useState(false);
  const rows = matrix.length;
  const cols = rows > 0 ? matrix[0].length : 0;

  // Use real KaTeX bmatrix rendering for vectors & matrices up to 10 cols
  const useKatexMatrix = !forceTable && cols > 0 && cols <= 10 && rows <= 28;

  const formatCell = (val: number, r: number, c: number): string => {
    if (cellFormatter) return cellFormatter(val, r, c);
    if (alwaysSci) {
      if (Math.abs(val) < 1e-18) return "0";
      return val.toExponential(2).toUpperCase();
    }
    if (dimZeros && Math.abs(val) < 1e-15) return "0";
    return fmtNum(val, decimals, sciIfSmall);
  };

  const renderedFormulaTex = useMemo(() => {
    if (latexFormula) return latexFormula;
    if (typeof formula === "string") return formulaToLatex(formula);
    return null;
  }, [latexFormula, formula]);

  const katexMatrixTex = useMemo(() => {
    if (!useKatexMatrix) return "";
    const cleanSym = symbol ? symbol.replace(/\s*=\s*$/, "").trim() : "";
    const symTex = cleanSym
      ? cleanSym.includes("\\") || cleanSym.includes("_") || cleanSym.includes("^")
        ? `${cleanSym} =`
        : `\\mathbf{${cleanSym}} =`
      : undefined;
    return matrixToLatex(matrix, {
      symbol: symTex,
      decimals,
      alwaysSci,
      sciIfSmall,
      dimZeros,
      cellFormatter,
      includeLabels: true,
      rowLabels,
      colLabels,
    });
  }, [
    useKatexMatrix,
    matrix,
    symbol,
    decimals,
    alwaysSci,
    sciIfSmall,
    dimZeros,
    cellFormatter,
    rowLabels,
    colLabels,
  ]);

  const handleCopyLatex = async () => {
    const tex = matrixToLatex(matrix, {
      symbol: symbol ? symbol.replace(/\s*=\s*$/, "") + " =" : undefined,
      decimals,
      alwaysSci,
      sciIfSmall,
      dimZeros,
      cellFormatter,
      includeLabels: false,
    });
    try {
      await navigator.clipboard.writeText(tex);
      setCopiedTex(true);
      window.setTimeout(() => setCopiedTex(false), 1600);
    } catch {
      // ignore clipboard errors in restricted iframes
    }
  };

  const handleCopyCsv = async () => {
    const lines: string[] = [];
    if (colLabels && colLabels.length === cols) {
      const header = rowLabels ? [cornerLabel, ...colLabels] : colLabels;
      lines.push(header.join(","));
    }
    for (let r = 0; r < rows; r++) {
      const vals = matrix[r].map((v) =>
        Number.isFinite(v) ? String(Number(v.toPrecision(10))) : ""
      );
      if (rowLabels) {
        lines.push([rowLabels[r] ?? "", ...vals].join(","));
      } else {
        lines.push(vals.join(","));
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedCsv(true);
      window.setTimeout(() => setCopiedCsv(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <section
      className={`bg-white border border-black rounded-sm overflow-hidden print-avoid-break min-w-0 ${className}`}
    >
      {/* Header: schoolbook name + dimension + LaTeX formula (no filler comments) */}
      <div className="px-3 py-2 border-b border-black bg-white flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="text-[12.5px] font-semibold text-black tracking-tight leading-snug">
              {title}
            </h3>
            <span className="num-tab text-[11px] text-black">
              [{rows} × {cols}]
            </span>
          </div>
          <div className="mt-0.5 text-[12px] leading-snug text-black overflow-x-auto scroll-clean">
            {renderedFormulaTex ? (
              <LatexMath tex={renderedFormulaTex} />
            ) : (
              <span className="math-formula">{formula}</span>
            )}
          </div>
        </div>

        <div className="no-print shrink-0 flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopyLatex}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium text-black bg-white border border-black rounded-sm hover:bg-neutral-100 transition-colors cursor-pointer"
            title="Kopiraj matricu kao LaTeX (bmatrix)"
          >
            {copiedTex ? <Check className="w-3 h-3 text-black" /> : <Copy className="w-3 h-3" />}
            <span>LaTeX</span>
          </button>
          <button
            type="button"
            onClick={handleCopyCsv}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium text-black bg-white border border-black rounded-sm hover:bg-neutral-100 transition-colors cursor-pointer"
            title="Kopiraj matricu kao CSV"
          >
            {copiedCsv ? <Check className="w-3 h-3 text-black" /> : <Copy className="w-3 h-3" />}
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Matrix body */}
      <div className={`${compact ? "p-2.5" : "p-3"} overflow-x-auto scroll-clean`}>
        {useKatexMatrix ? (
          <div className="text-[11.5px] leading-none text-black">
            <LatexMath tex={katexMatrixTex} />
          </div>
        ) : (
          <div className="inline-flex items-center gap-2">
            {symbol && (
              <span className="math-formula text-xs font-semibold text-black whitespace-nowrap select-none">
                {symbol}
              </span>
            )}
            <table className="border-collapse text-black">
              {colLabels && colLabels.length > 0 && (
                <thead>
                  <tr>
                    {rowLabels && (
                      <th className="pr-2 pb-1 text-left text-[10px] font-medium text-black whitespace-nowrap">
                        {cornerLabel}
                      </th>
                    )}
                    <th className="w-[7px] p-0" aria-hidden="true" />
                    {colLabels.map((lbl, c) => (
                      <th
                        key={`${lbl}-${c}`}
                        className="px-1 pb-1 text-[10px] text-right font-semibold text-black whitespace-nowrap"
                      >
                        {lbl}
                      </th>
                    ))}
                    <th className="w-[7px] p-0" aria-hidden="true" />
                  </tr>
                </thead>
              )}
              <tbody>
                {matrix.map((row, r) => {
                  const isFirst = r === 0;
                  const isLast = r === rows - 1;
                  return (
                    <tr key={r}>
                      {rowLabels && (
                        <td className="pr-2 py-0.5 text-[10px] text-left font-medium text-black whitespace-nowrap">
                          {rowLabels[r] ?? ""}
                        </td>
                      )}
                      <td
                        className="w-[7px] p-0 border-l-[1.5px] border-black"
                        style={{
                          borderTop: isFirst ? "1.5px solid #000000" : undefined,
                          borderBottom: isLast ? "1.5px solid #000000" : undefined,
                        }}
                        aria-hidden="true"
                      />
                      {row.map((val, c) => {
                        const isDiag = highlightDiag && r === c && rows === cols;
                        return (
                          <td
                            key={c}
                            className={`num-tab text-right whitespace-nowrap px-1 py-0.5 text-[10px] text-black ${
                              isDiag ? "font-bold" : "font-normal"
                            }`}
                          >
                            {formatCell(val, r, c)}
                          </td>
                        );
                      })}
                      <td
                        className="w-[7px] p-0 border-r-[1.5px] border-black"
                        style={{
                          borderTop: isFirst ? "1.5px solid #000000" : undefined,
                          borderBottom: isLast ? "1.5px solid #000000" : undefined,
                        }}
                        aria-hidden="true"
                      />
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
