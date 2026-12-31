import React from "react";
import { AdjustmentCoreResult } from "../geodesy/solvers";
import { OutlierEliminationReport } from "../geodesy/statistics";
import {
  BaardaPopePanel,
  DeterministicChecksPanel,
  ErrorEllipsesPanel,
} from "./ControlsAndEllipses";
import { MatrixBlock } from "./MatrixBlock";

interface AfterEliminationPanelProps {
  title: string;
  baseCore: AdjustmentCoreResult;
  report: OutlierEliminationReport;
  suffix: string;
  isFullQ?: boolean;
  nSci?: boolean;
  compactMatrices?: boolean;
  allPoints?: { id: number; name: string; x: number; y: number; status: string }[];
  manualRemoved: number[];
  onChangeManualRemoved: (indices: number[]) => void;
}

export const AfterEliminationPanel: React.FC<AfterEliminationPanelProps> = ({
  title,
  baseCore,
  report,
  suffix,
  isFullQ = false,
  nSci = true,
  compactMatrices = false,
  allPoints,
  manualRemoved,
  onChangeManualRemoved,
}) => {
  const hasReRun = report.finalCore !== null;

  const handleAddManual = (val: string) => {
    const idx = Number(val);
    if (!Number.isInteger(idx) || idx < 0 || idx >= baseCore.n) return;
    if (!manualRemoved.includes(idx)) {
      onChangeManualRemoved([...manualRemoved, idx]);
    }
  };

  return (
    <div className="space-y-4 pt-2">
      {/* Compact header & manual control */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
        <div className="px-3 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-slate-900">
              {hasReRun
                ? `Nakon izbačenog mjerenja (${report.removedLabels.join(", ")}) — ${title}`
                : `Kontrola izbacivanja mjerenja — ${title}`}
            </h3>
            <p className="text-[11px] text-slate-600">{report.stoppedReason}</p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 text-xs">
            <select
              value=""
              onChange={(e) => handleAddManual(e.target.value)}
              className="px-2 py-1 border border-slate-300 rounded bg-white text-slate-700 cursor-pointer"
              aria-label="Ručno izbaci mjerenje"
            >
              <option value="">Ručno izbaci mjerenje…</option>
              {baseCore.obsLabels.map((lbl, idx) =>
                manualRemoved.includes(idx) ? null : (
                  <option key={idx} value={idx}>
                    {idx + 1}. {lbl}
                  </option>
                )
              )}
            </select>
            {manualRemoved.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeManualRemoved([])}
                className="px-2 py-1 border border-slate-300 rounded bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Vrati automatski
              </button>
            )}
          </div>
        </div>

        {report.iterations.length > 0 && (
          <div className="overflow-x-auto scroll-clean">
            <table className="w-full text-[11.5px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 px-2.5 text-left font-medium">Iter.</th>
                  <th className="py-1.5 px-2.5 text-left font-medium">Izbačeno</th>
                  <th className="py-1.5 px-2.5 text-right font-medium">v prije</th>
                  <th className="py-1.5 px-2.5 text-right font-medium">wᵢ</th>
                  <th className="py-1.5 px-2.5 text-right font-medium">τᵢ</th>
                  <th className="py-1.5 px-2.5 text-right font-medium">f</th>
                  <th className="py-1.5 px-2.5 text-right font-medium">s₀</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.iterations.map((it) => (
                  <tr key={`${it.iteration}-${it.removedOrigIndex}`} className="bg-amber-50/40">
                    <td className="py-1 px-2.5 num-tab font-semibold">{it.iteration}</td>
                    <td className="py-1 px-2.5 font-semibold text-amber-900">{it.removedLabel}</td>
                    <td className="py-1 px-2.5 text-right num-tab">
                      {it.removedUnit === '"'
                        ? `${it.removedV.toFixed(3)}″`
                        : `${it.removedV.toFixed(4)} m`}
                    </td>
                    <td className="py-1 px-2.5 text-right num-tab font-semibold">
                      {it.baardaW.toFixed(2)}
                    </td>
                    <td className="py-1 px-2.5 text-right num-tab font-semibold">
                      {it.popeTau.toFixed(2)}
                    </td>
                    <td className="py-1 px-2.5 text-right num-tab">
                      {it.prevF} → {it.nextF}
                    </td>
                    <td className="py-1 px-2.5 text-right num-tab font-semibold text-blue-900">
                      {it.prevS0.toFixed(3)} → {it.nextS0.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ONLY essential matrices after elimination, paired side-by-side */}
      {report.finalCore && report.finalDet && report.finalOutliers && (
        <div className="space-y-4">
          <div className="text-xs font-medium text-slate-700 num-tab bg-slate-100 border border-slate-200 rounded px-3 py-1.5 flex flex-wrap gap-x-4 gap-y-1">
            <span>n* = {report.finalCore.n}</span>
            <span>u* = {report.finalCore.u}</span>
            <span>f* = {report.finalCore.f}</span>
            <span>vᵀPv* = {report.finalCore.vTPv.toFixed(4)}</span>
            <span className="font-semibold text-blue-900">
              s₀* = {report.finalCore.s0.toFixed(3)}
            </span>
          </div>

          {/* Essential Row 1: N* and u* side-by-side */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 items-start">
            <MatrixBlock
              title={`Matrica normalnih jednačina — N${suffix}*`}
              symbol="N^*"
              formula="N^* = (A^*)^T P^* A^*"
              latexFormula={`\\mathbf{N}^* = (\\mathbf{A}^*)^T \\mathbf{P}^* \\mathbf{A}^*`}
              matrix={report.finalCore.N}
              rowLabels={report.finalCore.colLabels}
              colLabels={report.finalCore.colLabels}
              alwaysSci={nSci}
              decimals={isFullQ ? 0 : 2}
              highlightDiag
              compact={compactMatrices}
            />
            <MatrixBlock
              title={`Vektor — u${suffix}*`}
              symbol="u^*"
              latexFormula={`\\mathbf{u}^* = (\\mathbf{A}^*)^T \\mathbf{P}^* \\mathbf{w}^*`}
              formula="u* = (A*)ᵀ P* w*"
              matrix={report.finalCore.uVec}
              rowLabels={report.finalCore.colLabels}
              colLabels={[`u*`]}
              alwaysSci={nSci}
              decimals={2}
              compact
            />
          </div>

          {/* Essential Row 2: Qx*, δ*, s_δ* side-by-side */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_auto] gap-3 items-start">
            <MatrixBlock
              title={`Matrica kofaktora nepoznatih — Qₓ${suffix}*`}
              symbol={`Q_x^*`}
              formula={
                report.finalCore.datumMode === "prisila"
                  ? "\\mathbf{Q}_x^* = (\\mathbf{N}^*)^{-1}"
                  : "\\mathbf{Q}_x^* = (\\mathbf{M}^*)^{-1} \\mathbf{N}^* (\\mathbf{M}^*)^{-1}"
              }
              latexFormula={
                report.finalCore.datumMode === "prisila"
                  ? "\\mathbf{Q}_x^* = (\\mathbf{N}^*)^{-1}"
                  : "\\mathbf{Q}_x^* = (\\mathbf{M}^*)^{-1} \\mathbf{N}^* (\\mathbf{M}^*)^{-1}"
              }
              matrix={report.finalCore.Qx}
              rowLabels={report.finalCore.colLabels}
              colLabels={report.finalCore.colLabels}
              alwaysSci
              highlightDiag
              compact={compactMatrices}
            />
            <MatrixBlock
              title={`Priraštaji — δ${suffix}*`}
              symbol={`\\delta^*`}
              latexFormula={`\\boldsymbol{\\delta}^* = -\\mathbf{Q}_x^* \\mathbf{u}^*`}
              formula="δ* = −Qₓ* u*"
              matrix={report.finalCore.delta}
              rowLabels={report.finalCore.colLabels}
              colLabels={[`δ*`]}
              decimals={5}
              compact
            />
            <MatrixBlock
              title={`Std. dev. — s_δ${suffix}*`}
              symbol={`s_{\\delta}^*`}
              latexFormula={`s_{\\delta_i}^* = s_0^* \\sqrt{q_{x,ii}^*}`}
              formula="s_δ* = s₀* √q_x*"
              matrix={report.finalCore.sDelta}
              rowLabels={report.finalCore.colLabels}
              colLabels={[`s_δ*`]}
              decimals={5}
              compact
            />
          </div>

          {/* Essential Row 3: v* paired beside Baarda/Pope or controls */}
          <div className="grid grid-cols-1 xl:grid-cols-[auto_1fr] gap-3 items-start">
            <MatrixBlock
              title={`Vektor popravaka — v${suffix}*`}
              symbol={`v^*`}
              latexFormula={`\\mathbf{v}^* = \\mathbf{A}^* \\boldsymbol{\\delta}^* + \\mathbf{w}^*`}
              formula="v* = A* δ* + w*"
              matrix={report.finalCore.v}
              rowLabels={report.finalCore.obsLabels}
              colLabels={[`v*`]}
              cellFormatter={(val, r) =>
                report.finalCore!.obsUnits[r] === '"'
                  ? `${val.toFixed(3)}″`
                  : `${val.toFixed(4)} m`
              }
              compact
            />
            <div className="space-y-3 min-w-0">
              <DeterministicChecksPanel
                title={`${title} (nakon izbacivanja)`}
                report={report.finalDet}
              />
              <BaardaPopePanel
                title={`${title} (nakon izbacivanja)`}
                report={report.finalOutliers}
              />
            </div>
          </div>

          {report.finalEllipses && (
            <ErrorEllipsesPanel
              title={`${title} (nakon izbacivanja)`}
              report={report.finalEllipses}
              allPoints={allPoints}
              datumMode={report.finalCore.datumMode}
            />
          )}

          {/* Optional collapsed drawer for secondary matrices so page stays compact */}
          <details className="no-print border border-slate-200 rounded-md bg-white">
            <summary className="px-3 py-2 text-xs font-medium text-slate-600 cursor-pointer hover:bg-slate-50 select-none">
              Prikaži pomoćne matrice nakon izbacivanja (A*, w*, Q*, P*, Q_vv*)
            </summary>
            <div className="p-3 space-y-3 border-t border-slate-200">
              <div className="grid grid-cols-1 xl:grid-cols-[1fr_auto] gap-3 items-start">
                <MatrixBlock
                  title={`Matrica koeficijenata — A${suffix}*`}
                  symbol="A^*"
                  latexFormula="\mathbf{A}^* \text{ (bez izbačenih redova)}"
                  formula="A*"
                  matrix={report.finalCore.A}
                  rowLabels={report.finalCore.obsLabels}
                  colLabels={report.finalCore.colLabels}
                  decimals={isFullQ ? 0 : 3}
                  dimZeros
                  compact
                />
                <MatrixBlock
                  title={`Vektor slobodnih članova — w${suffix}*`}
                  symbol="w^*"
                  latexFormula="\mathbf{w}^* = f(\mathbf{x}^0) - \mathbf{l}^*"
                  formula="w*"
                  matrix={report.finalCore.w}
                  rowLabels={report.finalCore.obsLabels}
                  colLabels={["w*"]}
                  cellFormatter={(val, r) =>
                    report.finalCore!.obsUnits[r] === '"'
                      ? `${val.toFixed(4)}″`
                      : `${val.toFixed(5)} m`
                  }
                  compact
                />
              </div>
              <MatrixBlock
                title={`Matrica kofaktora popravaka — Q_vv${suffix}*`}
                symbol="Q_{vv}^*"
                latexFormula="\mathbf{Q}_{vv}^* = \mathbf{Q}^* - \mathbf{A}^* \mathbf{Q}_x^* (\mathbf{A}^*)^T"
                formula="Q_vv*"
                matrix={report.finalCore.Qvv}
                rowLabels={report.finalCore.obsLabels}
                colLabels={report.finalCore.obsLabels}
                alwaysSci
                highlightDiag
                compact
                forceTable
              />
            </div>
          </details>
        </div>
      )}
    </div>
  );
};
