import React, { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_TRANSFORM_PARAMS,
  TerrestrialDataset,
  TransformParams,
  VJEZBA_6_RAW,
  transformVjezba6,
} from "../geodesy/datasets";
import { degToDms, fmtNum } from "../geodesy/matrix";
import {
  AdjustmentCoreResult,
  DatumMode,
  solve3DTerrestrial,
  solve3DTo1D2D,
} from "../geodesy/solvers";
import {
  computeDeterministicChecks,
  computeErrorEllipses,
  computeOutlierTests,
  runIterativeOutlierElimination,
} from "../geodesy/statistics";
import { export3DExerciseToWord } from "../utils/wordExport";
import { AfterEliminationPanel } from "./AfterEliminationPanel";
import {
  BaardaPopePanel,
  DeterministicChecksPanel,
  ErrorEllipsesPanel,
} from "./ControlsAndEllipses";
import { MatrixBlock } from "./MatrixBlock";
import { ComparisonBarChart, NetworkSketch } from "./NetworkSketch";
import { SideBySideVjezba6 } from "./SideBySideVjezba6";

type TabKey = "ulaz" | "m3d" | "p2d" | "p1d" | "analiza";

const TABS: { key: TabKey; label: string }[] = [
  { key: "ulaz", label: "Ulazni podaci" },
  { key: "m3d", label: "3D izravnanje" },
  { key: "p2d", label: "Prelaz 3D → 2D" },
  { key: "p1d", label: "Prelaz 3D → 1D" },
  { key: "analiza", label: "Poređenje & Analiza" },
];

interface Vjezba3DViewProps {
  datasetId: "vjezba6" | "vjezba7" | "vjezba8";
  baseDataset: TerrestrialDataset;
  kValue: number;
  onChangeK: (k: number) => void;
  transformParams?: TransformParams;
  onChangeTransformParams?: (p: TransformParams) => void;
  onRegisterExport: (fn: (() => void) | null) => void;
}

const AssessmentTable: React.FC<{
  core: AdjustmentCoreResult;
  title: string;
  formula: string;
}> = ({ core, title, formula }) => (
  <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
    <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <div className="num-tab text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>vᵀPv = {core.vTPv.toFixed(4)}</span>
          <span>n = {core.n}</span>
          <span>u = {core.u}</span>
          {core.d > 0 && <span>d = {core.d}</span>}
          <span>f = {core.f}</span>
          <span className="font-semibold text-blue-900">s₀ = {core.s0.toFixed(3)}</span>
        </div>
      </div>
      <div className="math-formula mt-1 text-[13px] text-slate-700">{formula}</div>
    </div>

    <div className="overflow-x-auto scroll-clean">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500 bg-white">
            <th className="py-2 px-3 text-left font-medium">Br.</th>
            <th className="py-2 px-3 text-left font-medium">Mjerenje</th>
            <th className="py-2 px-3 text-right font-medium">v</th>
            <th className="py-2 px-3 text-center font-medium">Jed.</th>
            <th className="py-2 px-3 text-right font-medium">q_vv</th>
            <th className="py-2 px-3 text-right font-medium">r_i = p_i·q_vv</th>
            <th className="py-2 px-3 text-right font-medium">s_v</th>
            <th className="py-2 px-3 text-right font-medium">v̄ = |v|/s_v</th>
            <th className="py-2 px-3 text-right font-medium">s_l̂</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {core.assessment.map((row) => (
            <tr key={row.idx} className="hover:bg-blue-50/40">
              <td className="py-1.5 px-3 num-tab text-slate-400">{row.idx}</td>
              <td className="py-1.5 px-3 font-medium text-slate-800 whitespace-nowrap">
                {row.label}
              </td>
              <td className="py-1.5 px-3 text-right num-tab text-slate-900">
                {row.unit === '"' ? row.v.toFixed(3) : row.v.toFixed(4)}
              </td>
              <td className="py-1.5 px-3 text-center text-slate-500">{row.unit}</td>
              <td className="py-1.5 px-3 text-right num-tab text-slate-700">
                {fmtNum(row.qvv, 3, true)}
              </td>
              <td className="py-1.5 px-3 text-right num-tab font-medium text-slate-800">
                {row.r.toFixed(3)}
              </td>
              <td className="py-1.5 px-3 text-right num-tab text-slate-700">
                {row.unit === '"' ? row.sv.toFixed(3) : row.sv.toFixed(4)}
              </td>
              <td
                className={`py-1.5 px-3 text-right num-tab ${
                  row.vBar > 2.5 ? "text-amber-700 font-semibold" : "text-slate-700"
                }`}
              >
                {row.vBar.toFixed(2)}
              </td>
              <td className="py-1.5 px-3 text-right num-tab text-slate-700">
                {row.unit === '"' ? row.slHat.toFixed(3) : row.slHat.toFixed(4)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-300 bg-slate-50 font-semibold text-slate-900">
            <td className="py-2 px-3" colSpan={5}>
              Kontrola redundancije: Σr_i = f
            </td>
            <td className="py-2 px-3 text-right num-tab text-blue-900">
              {core.sumR.toFixed(4)}
            </td>
            <td className="py-2 px-3 text-left text-xs text-slate-600 font-normal" colSpan={3}>
              (očekivano f = {core.f}, |Σr_i − f| = {Math.abs(core.sumR - core.f).toExponential(2)})
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
);

/** Renders ALL matrices of a sub-adjustment strictly one below the other */
const StackedCoreMatrices: React.FC<{
  core: AdjustmentCoreResult;
  suffix: string;
  aFormula: React.ReactNode;
  wFormula: string;
  nSci?: boolean;
  compactMatrices?: boolean;
}> = ({ core, suffix, aFormula, wFormula, nSci = true, compactMatrices = false }) => {
  const diagQ = core.Q.map((row, i) => [row[i]]);
  const diagP = core.P.map((row, i) => [row[i]]);

  return (
    <div className="space-y-4">
      {/* Row 1: A and w side-by-side */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_auto] gap-3 items-start">
        <MatrixBlock
          title={`Matrica koeficijenata jednačina popravaka — A${suffix}`}
          symbol="A"
          formula={aFormula}
          matrix={core.A}
          rowLabels={core.obsLabels}
          colLabels={core.colLabels}
          decimals={3}
          dimZeros
          compact={compactMatrices}
        />
        <MatrixBlock
          title={`Vektor slobodnih članova — w${suffix}`}
          symbol="w"
          formula={wFormula}
          matrix={core.w}
          rowLabels={core.obsLabels}
          colLabels={["w"]}
          cellFormatter={(val, r) =>
            core.obsUnits[r] === '"' ? `${val.toFixed(4)}″` : `${val.toFixed(5)} m`
          }
          compact
        />
      </div>

      {/* Row 2: Compact diagonal Q and P side-by-side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
        <MatrixBlock
          title={`Dijagonala matrice kofaktora — diag(Q${suffix})`}
          symbol="diag(Q)"
          latexFormula="\mathbf{Q} = \mathrm{diag}(\sigma_1^2, \dots, \sigma_n^2), \quad \sigma_0 = 1"
          formula="Q = diag(σ₁², …, σₙ²)"
          matrix={diagQ}
          rowLabels={core.obsLabels}
          colLabels={["qᵢ = σᵢ²"]}
          alwaysSci
          compact
        />
        <MatrixBlock
          title={`Dijagonala matrice težina — diag(P${suffix})`}
          symbol="diag(P)"
          latexFormula="\mathbf{P} = \mathbf{Q}^{-1} = \mathrm{diag}(p_1, \dots, p_n), \quad p_i = \sigma_0^2 / \sigma_i^2"
          formula="P = Q⁻¹ = diag(p₁, …, pₙ)"
          matrix={diagP}
          rowLabels={core.obsLabels}
          colLabels={["pᵢ"]}
          alwaysSci={nSci}
          decimals={2}
          compact
        />
      </div>

      {/* Row 3: N and u side-by-side */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 items-start">
        <MatrixBlock
          title={`Matrica normalnih jednačina — N${suffix}`}
          symbol="N"
          latexFormula="\mathbf{N} = \mathbf{A}^T \mathbf{P} \mathbf{A}"
          formula={`N = Aᵀ P A`}
          matrix={core.N}
          rowLabels={core.colLabels}
          colLabels={core.colLabels}
          alwaysSci={nSci}
          decimals={2}
          highlightDiag
          compact={compactMatrices}
        />
        <MatrixBlock
          title={`Vektor slobodnih članova — u${suffix}`}
          symbol="u"
          latexFormula="\mathbf{u} = \mathbf{A}^T \mathbf{P} \mathbf{w}"
          formula={`u = Aᵀ P w`}
          matrix={core.uVec}
          rowLabels={core.colLabels}
          colLabels={["u"]}
          alwaysSci={nSci}
          decimals={2}
          compact
        />
      </div>

      {/* Datum matrices when slobodna */}
      {core.datumMode === "slobodna" && core.G && core.M && core.Minv && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-3 items-start">
            <MatrixBlock
              title={`Matrica datuma — G${suffix}`}
              symbol="G"
              latexFormula={`\\mathbf{G}^T \\boldsymbol{\\delta} = \\mathbf{0}, \\; d = ${core.d}`}
              formula={`Gᵀδ = 0`}
              matrix={core.G}
              rowLabels={core.colLabels}
              colLabels={core.gLabels}
              decimals={2}
              dimZeros
              compact
            />
            <MatrixBlock
              title={`Proširena matrica — M${suffix}`}
              symbol="M"
              latexFormula="\mathbf{M} = \mathbf{N} + \mathbf{G}\mathbf{G}^T"
              formula="M = N + G Gᵀ"
              matrix={core.M}
              rowLabels={core.colLabels}
              colLabels={core.colLabels}
              alwaysSci
              highlightDiag
              compact
            />
          </div>
          <MatrixBlock
            title={`Inverzna proširena matrica — M${suffix}⁻¹`}
            symbol="M^{-1}"
            latexFormula="\mathbf{M}^{-1} = (\mathbf{N} + \mathbf{G}\mathbf{G}^T)^{-1}"
            formula="M⁻¹ = (N + G Gᵀ)⁻¹"
            matrix={core.Minv}
            rowLabels={core.colLabels}
            colLabels={core.colLabels}
            alwaysSci
            highlightDiag
            compact
          />
        </div>
      )}

      {/* Row 4: Qx, δ, s_δ side-by-side */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_auto] gap-3 items-start">
        <MatrixBlock
          title={`Matrica kofaktora nepoznatih — Qₓ${suffix}`}
          symbol="Q_x"
          latexFormula={
            core.datumMode === "prisila"
              ? "\\mathbf{Q}_x = \\mathbf{N}^{-1}"
              : "\\mathbf{Q}_x = \\mathbf{M}^{-1} \\mathbf{N} \\mathbf{M}^{-1}"
          }
          formula={core.datumMode === "prisila" ? "Qₓ = N⁻¹" : "Qₓ = M⁻¹ N M⁻¹"}
          matrix={core.Qx}
          rowLabels={core.colLabels}
          colLabels={core.colLabels}
          alwaysSci
          highlightDiag
          compact={compactMatrices}
        />
        <MatrixBlock
          title={`Priraštaji — δ${suffix}`}
          symbol="\delta"
          latexFormula="\boldsymbol{\delta} = -\mathbf{Q}_x \mathbf{u}"
          formula="δ = −Qₓ u"
          matrix={core.delta}
          rowLabels={core.colLabels}
          colLabels={["δ"]}
          decimals={5}
          compact
        />
        <MatrixBlock
          title={`Std. dev. — s_δ${suffix}`}
          symbol="s_{\delta}"
          latexFormula="s_{\delta_i} = s_0 \sqrt{q_{x,ii}}"
          formula="s_δ = s₀ √q_x"
          matrix={core.sDelta}
          rowLabels={core.colLabels}
          colLabels={["s_δ"]}
          decimals={5}
          compact
        />
      </div>

      {/* Row 5: v paired beside compact Q_vv (or diag Q_vv if large) */}
      <div className="grid grid-cols-1 xl:grid-cols-[auto_1fr] gap-3 items-start">
        <MatrixBlock
          title={`Vektor popravaka — v${suffix}`}
          symbol="v"
          latexFormula="\mathbf{v} = \mathbf{A}\boldsymbol{\delta} + \mathbf{w}"
          formula="v = Aδ + w"
          matrix={core.v}
          rowLabels={core.obsLabels}
          colLabels={["v"]}
          cellFormatter={(val, r) =>
            core.obsUnits[r] === '"' ? `${val.toFixed(3)}″` : `${val.toFixed(4)} m`
          }
          compact
        />
        <MatrixBlock
          title={`Matrica kofaktora popravaka — Q_vv${suffix}`}
          symbol="Q_{vv}"
          latexFormula="\mathbf{Q}_{vv} = \mathbf{Q} - \mathbf{A}\mathbf{Q}_x\mathbf{A}^T"
          formula="Q_vv = Q − A Qₓ Aᵀ"
          matrix={core.Qvv}
          rowLabels={core.obsLabels}
          colLabels={core.obsLabels}
          alwaysSci
          highlightDiag
          compact
          forceTable={core.Qvv.length > 10}
        />
      </div>
    </div>
  );
};

export const Vjezba3DView: React.FC<Vjezba3DViewProps> = ({
  datasetId,
  baseDataset,
  kValue,
  onChangeK,
  transformParams = DEFAULT_TRANSFORM_PARAMS,
  onChangeTransformParams,
  onRegisterExport,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>("ulaz");
  const [datumMode, setDatumMode] = useState<DatumMode>("prisila");
  const [useErrorProp, setUseErrorProp] = useState<boolean>(true);
  const [kDraft, setKDraft] = useState<string>(String(kValue));
  const [manualRem3D, setManualRem3D] = useState<number[]>([]);
  const [manualRem2D, setManualRem2D] = useState<number[]>([]);
  const [manualRem1DTG, setManualRem1DTG] = useState<number[]>([]);
  const [manualRem1DT, setManualRem1DT] = useState<number[]>([]);
  const [manualRem1DG, setManualRem1DG] = useState<number[]>([]);

  const isVjezba6 = datasetId === "vjezba6";
  const safeDiv = transformParams.divisor === 0 ? 1 : transformParams.divisor;
  const fk = transformParams.scaleBase + kValue / safeDiv;
  const angleDeg = kValue * transformParams.angleScale;
  const kRad = (angleDeg * Math.PI) / 180;
  const cosK = Math.cos(kRad);
  const sinK = Math.sin(kRad);

  const activeDataset = useMemo(
    () => (isVjezba6 ? transformVjezba6(kValue, transformParams) : baseDataset),
    [isVjezba6, kValue, transformParams, baseDataset]
  );

  const res3D = useMemo(
    () => solve3DTerrestrial(activeDataset, datumMode, activeDataset.defaultFixed),
    [activeDataset, datumMode]
  );

  const split1D2D = useMemo(
    () =>
      solve3DTo1D2D(
        activeDataset,
        datumMode,
        useErrorProp,
        res3D,
        activeDataset.defaultFixed
      ),
    [activeDataset, datumMode, useErrorProp, res3D]
  );

  const det3 = useMemo(
    () => computeDeterministicChecks(res3D, activeDataset.heightDiffs),
    [res3D, activeDataset.heightDiffs]
  );
  const out3 = useMemo(() => computeOutlierTests(res3D, false), [res3D]);
  const ell3 = useMemo(
    () =>
      computeErrorEllipses({
        points: activeDataset.points,
        colLabels: res3D.colLabels,
        Qx: res3D.Qx,
        s0: res3D.s0,
        fixedIds: activeDataset.defaultFixed,
        datumMode,
      }),
    [activeDataset.points, activeDataset.defaultFixed, res3D, datumMode]
  );

  const det2 = useMemo(
    () => computeDeterministicChecks(split1D2D.res2D),
    [split1D2D.res2D]
  );
  const out2 = useMemo(
    () => computeOutlierTests(split1D2D.res2D, false),
    [split1D2D.res2D]
  );
  const ell2 = useMemo(
    () =>
      computeErrorEllipses({
        points: activeDataset.points,
        colLabels: split1D2D.res2D.colLabels,
        Qx: split1D2D.res2D.Qx,
        s0: split1D2D.res2D.s0,
        fixedIds: activeDataset.defaultFixed,
        datumMode,
      }),
    [activeDataset.points, activeDataset.defaultFixed, split1D2D.res2D, datumMode]
  );

  const det1TG = useMemo(
    () => computeDeterministicChecks(split1D2D.res1DTG, activeDataset.heightDiffs),
    [split1D2D.res1DTG, activeDataset.heightDiffs]
  );
  const out1TG = useMemo(
    () => computeOutlierTests(split1D2D.res1DTG, false),
    [split1D2D.res1DTG]
  );
  const det1T = useMemo(
    () => computeDeterministicChecks(split1D2D.res1DT),
    [split1D2D.res1DT]
  );
  const out1T = useMemo(
    () => computeOutlierTests(split1D2D.res1DT, false),
    [split1D2D.res1DT]
  );
  const det1G = useMemo(
    () => computeDeterministicChecks(split1D2D.res1DG, activeDataset.heightDiffs),
    [split1D2D.res1DG, activeDataset.heightDiffs]
  );
  const out1G = useMemo(
    () => computeOutlierTests(split1D2D.res1DG, false),
    [split1D2D.res1DG]
  );

  const elim3 = useMemo(
    () =>
      runIterativeOutlierElimination({
        baseCore: res3D,
        isFullQ: false,
        heightDiffs: activeDataset.heightDiffs,
        ellipseConfig: {
          points: activeDataset.points,
          fixedIds: activeDataset.defaultFixed,
          datumMode,
        },
        manualRemoveIndices: manualRem3D.length > 0 ? manualRem3D : undefined,
      }),
    [res3D, activeDataset.heightDiffs, activeDataset.points, activeDataset.defaultFixed, datumMode, manualRem3D]
  );

  const elim2 = useMemo(
    () =>
      runIterativeOutlierElimination({
        baseCore: split1D2D.res2D,
        isFullQ: false,
        ellipseConfig: {
          points: activeDataset.points,
          fixedIds: activeDataset.defaultFixed,
          datumMode,
        },
        manualRemoveIndices: manualRem2D.length > 0 ? manualRem2D : undefined,
      }),
    [split1D2D.res2D, activeDataset.points, activeDataset.defaultFixed, datumMode, manualRem2D]
  );

  const elim1TG = useMemo(
    () =>
      runIterativeOutlierElimination({
        baseCore: split1D2D.res1DTG,
        isFullQ: false,
        heightDiffs: activeDataset.heightDiffs,
        manualRemoveIndices: manualRem1DTG.length > 0 ? manualRem1DTG : undefined,
      }),
    [split1D2D.res1DTG, activeDataset.heightDiffs, manualRem1DTG]
  );

  const elim1T = useMemo(
    () =>
      runIterativeOutlierElimination({
        baseCore: split1D2D.res1DT,
        isFullQ: false,
        manualRemoveIndices: manualRem1DT.length > 0 ? manualRem1DT : undefined,
      }),
    [split1D2D.res1DT, manualRem1DT]
  );

  const elim1G = useMemo(
    () =>
      runIterativeOutlierElimination({
        baseCore: split1D2D.res1DG,
        isFullQ: false,
        heightDiffs: activeDataset.heightDiffs,
        manualRemoveIndices: manualRem1DG.length > 0 ? manualRem1DG : undefined,
      }),
    [split1D2D.res1DG, activeDataset.heightDiffs, manualRem1DG]
  );

  // Register Word export handler with parent App top bar
  useEffect(() => {
    const fn = () =>
      export3DExerciseToWord({
        datasetId,
        rawDataset: baseDataset,
        activeDataset,
        kValue,
        res3D,
        split1D2D,
        elim3,
        elim2,
        elim1TG,
        elim1T,
        elim1G,
      });
    onRegisterExport(fn);
    return () => onRegisterExport(null);
  }, [datasetId, baseDataset, activeDataset, kValue, res3D, split1D2D, elim3, elim2, elim1TG, elim1T, elim1G, onRegisterExport]);

  const applyKInput = (val: string) => {
    setKDraft(val);
    const parsed = Number(val.replace(",", "."));
    if (Number.isFinite(parsed) && parsed >= -360 && parsed <= 360) {
      onChangeK(parsed);
    }
  };

  const maxHorDiff = useMemo(() => {
    const hor = split1D2D.comparison.filter((r) => !r.label.startsWith("H"));
    return hor.reduce((m, r) => Math.max(m, Math.abs(r.diffMm)), 0);
  }, [split1D2D.comparison]);

  const maxHDiff = useMemo(() => {
    const hs = split1D2D.comparison.filter((r) => r.label.startsWith("H"));
    return hs.reduce((m, r) => Math.max(m, Math.abs(r.diffMm)), 0);
  }, [split1D2D.comparison]);

  const zMin = Math.min(...activeDataset.zeniths.map((z) => z.deg));
  const zMax = Math.max(...activeDataset.zeniths.map((z) => z.deg));

  return (
    <div className="space-y-5">
      {/* Exercise header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="max-w-3xl">
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            {activeDataset.title}: {activeDataset.subtitle}
          </h1>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            {activeDataset.description}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex border border-slate-200 rounded bg-white p-0.5">
            <button
              type="button"
              onClick={() => setDatumMode("prisila")}
              className={`px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                datumMode === "prisila"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Prisila (1, 2, 3)
            </button>
            <button
              type="button"
              onClick={() => setDatumMode("slobodna")}
              className={`px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                datumMode === "slobodna"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Slobodna mreža (d = 4)
            </button>
          </div>

          <div className="inline-flex border border-slate-200 rounded bg-white p-0.5">
            <button
              type="button"
              onClick={() => setUseErrorProp(true)}
              className={`px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                useErrorProp
                  ? "bg-blue-700 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Zakon prenosa grešaka (Eq 7-24)"
            >
              σ_d: prenos grešaka
            </button>
            <button
              type="button"
              onClick={() => setUseErrorProp(false)}
              className={`px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                !useErrorProp
                  ? "bg-blue-700 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              σ_d = σ_s
            </button>
          </div>
        </div>
      </div>

      {/* Simple Excel-style k & editable transformation formula parameters */}
      {isVjezba6 && (
        <div className="bg-white border border-[#b4b4b4] p-3 print-avoid-break space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-black">
              <span>k =</span>
              <input
                type="number"
                step="any"
                value={kDraft}
                onChange={(e) => applyKInput(e.target.value)}
                className="num-tab w-20 px-1.5 py-0.5 text-xs font-semibold text-black border border-[#8c8c8c] bg-[#ffffe1] focus:outline-none focus:border-[#217346]"
              />
            </label>

            {onChangeTransformParams && (
              <>
                <label className="flex items-center gap-1 text-xs text-black">
                  <span>offset x:</span>
                  <input
                    type="number"
                    step="any"
                    value={transformParams.offsetX}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) onChangeTransformParams({ ...transformParams, offsetX: v });
                    }}
                    className="num-tab w-20 px-1.5 py-0.5 text-xs border border-[#8c8c8c] bg-white focus:outline-none focus:border-[#217346]"
                  />
                </label>
                <label className="flex items-center gap-1 text-xs text-black">
                  <span>offset y:</span>
                  <input
                    type="number"
                    step="any"
                    value={transformParams.offsetY}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) onChangeTransformParams({ ...transformParams, offsetY: v });
                    }}
                    className="num-tab w-20 px-1.5 py-0.5 text-xs border border-[#8c8c8c] bg-white focus:outline-none focus:border-[#217346]"
                  />
                </label>
                <label className="flex items-center gap-1 text-xs text-black">
                  <span>baza:</span>
                  <input
                    type="number"
                    step="any"
                    value={transformParams.scaleBase}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) onChangeTransformParams({ ...transformParams, scaleBase: v });
                    }}
                    className="num-tab w-14 px-1.5 py-0.5 text-xs border border-[#8c8c8c] bg-white focus:outline-none focus:border-[#217346]"
                  />
                </label>
                <label className="flex items-center gap-1 text-xs text-black">
                  <span>djelilac:</span>
                  <input
                    type="number"
                    step="any"
                    value={transformParams.divisor}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v !== 0) onChangeTransformParams({ ...transformParams, divisor: v });
                    }}
                    className="num-tab w-16 px-1.5 py-0.5 text-xs border border-[#8c8c8c] bg-white focus:outline-none focus:border-[#217346]"
                  />
                </label>
                <label className="flex items-center gap-1 text-xs text-black">
                  <span>faktor ugla:</span>
                  <input
                    type="number"
                    step="any"
                    value={transformParams.angleScale}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) onChangeTransformParams({ ...transformParams, angleScale: v });
                    }}
                    className="num-tab w-14 px-1.5 py-0.5 text-xs border border-[#8c8c8c] bg-white focus:outline-none focus:border-[#217346]"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onChangeTransformParams(DEFAULT_TRANSFORM_PARAMS)}
                  className="px-2 py-0.5 text-xs border border-[#8c8c8c] bg-[#f3f3f3] hover:bg-[#e5e5e5] text-black cursor-pointer"
                >
                  Vrati zadano
                </button>
              </>
            )}

            <div className="num-tab text-[11px] text-black flex flex-wrap gap-x-3 ml-auto">
              <span>{transformParams.scaleBase} + k/{transformParams.divisor} = <strong>{fk.toFixed(6)}</strong></span>
              <span>cos({angleDeg}°) = <strong>{cosK.toFixed(6)}</strong></span>
              <span>sin({angleDeg}°) = <strong>{sinK.toFixed(6)}</strong></span>
            </div>
          </div>

          <div className="text-[11.5px] num-tab text-black border-t border-[#d0d0d0] pt-1.5 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-0.5">
            <div>x′ = {transformParams.offsetX} + ({transformParams.scaleBase} + k/{transformParams.divisor})·x·cos({transformParams.angleScale === 1 ? "k" : `${transformParams.angleScale}k`}°) − ({transformParams.scaleBase} + k/{transformParams.divisor})·y·sin({transformParams.angleScale === 1 ? "k" : `${transformParams.angleScale}k`}°)</div>
            <div>d′ = ({transformParams.scaleBase} + k/{transformParams.divisor})·d, &nbsp; Δh′ = ({transformParams.scaleBase} + k/{transformParams.divisor})·Δh</div>
            <div>y′ = {transformParams.offsetY} + ({transformParams.scaleBase} + k/{transformParams.divisor})·x·sin({transformParams.angleScale === 1 ? "k" : `${transformParams.angleScale}k`}°) + ({transformParams.scaleBase} + k/{transformParams.divisor})·y·cos({transformParams.angleScale === 1 ? "k" : `${transformParams.angleScale}k`}°)</div>
            <div>H′ = ({transformParams.scaleBase} + k/{transformParams.divisor})·H</div>
          </div>
        </div>
      )}

      {/* Key metrics strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden print-avoid-break">
        {[
          { label: "Mjerenja (n)", value: String(res3D.n) },
          { label: "Nepoznate (u)", value: String(res3D.u) },
          { label: "Stepeni slobode (f)", value: String(res3D.f) },
          { label: "vᵀPv (3D)", value: res3D.vTPv.toFixed(4) },
          { label: "s₀ (3D model)", value: res3D.s0.toFixed(3), accent: true },
          { label: "s₀ (2D dio)", value: split1D2D.res2D.s0.toFixed(3) },
        ].map((m) => (
          <div key={m.label} className="bg-white px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500">{m.label}</div>
            <div
              className={`num-tab text-base font-semibold mt-0.5 ${
                m.accent ? "text-blue-700" : "text-slate-900"
              }`}
            >
              {m.value}
            </div>
          </div>
        ))}
      </div>

      {/* Consolidated Tabs */}
      <div className="no-print border-b border-slate-200 overflow-x-auto scroll-clean">
        <nav className="flex gap-1 min-w-max" aria-label="Sekcije proračuna">
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`px-3.5 py-2.5 text-[13px] font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-blue-700 text-blue-800"
                    : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: Ulazni podaci */}
      {activeTab === "ulaz" && (
        <div className="space-y-5">
          {isVjezba6 ? (
            <SideBySideVjezba6
              raw={VJEZBA_6_RAW}
              transformed={activeDataset}
              k={kValue}
              params={transformParams}
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Koordinate tačaka [m]
                  </h3>
                  <div className="overflow-x-auto scroll-clean">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5 pr-2 text-left font-medium">Tačka</th>
                          <th className="py-1.5 px-2 text-right font-medium">Y [m]</th>
                          <th className="py-1.5 px-2 text-right font-medium">X [m]</th>
                          <th className="py-1.5 px-2 text-right font-medium">H [m]</th>
                          <th className="py-1.5 pl-2 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeDataset.points.map((p) => (
                          <tr key={p.id}>
                            <td className="py-1.5 pr-2 font-semibold text-slate-900">{p.name}</td>
                            <td className="py-1.5 px-2 text-right num-tab">{p.y.toFixed(3)}</td>
                            <td className="py-1.5 px-2 text-right num-tab">{p.x.toFixed(3)}</td>
                            <td className="py-1.5 px-2 text-right num-tab">{p.h.toFixed(3)}</td>
                            <td className="py-1.5 pl-2 text-right text-slate-500">{p.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Mjereni horizontalni pravci (σ = {activeDataset.directions[0].sigmaSec.toFixed(1)}″)
                  </h3>
                  <div className="overflow-x-auto scroll-clean">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5 pr-2 text-left font-medium">Stanica</th>
                          <th className="py-1.5 px-2 text-left font-medium">Vizura</th>
                          <th className="py-1.5 pl-2 text-right font-medium">Pravac α</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeDataset.directions.map((d, i) => (
                          <tr key={i}>
                            <td className="py-1.5 pr-2 num-tab">{d.from}</td>
                            <td className="py-1.5 px-2 num-tab">{d.to}</td>
                            <td className="py-1.5 pl-2 text-right num-tab">{degToDms(d.deg, 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Zenitne daljine (σ = 5.0″) i kose dužine (3 mm + 3 ppm)
                  </h3>
                  <div className="overflow-x-auto scroll-clean">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5 pr-2 text-left font-medium">Od</th>
                          <th className="py-1.5 px-2 text-left font-medium">Do</th>
                          <th className="py-1.5 px-2 text-right font-medium">Z (DMS)</th>
                          <th className="py-1.5 pl-2 text-right font-medium">Kosa dužina s [m]</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeDataset.zeniths.map((z, i) => (
                          <tr key={i}>
                            <td className="py-1.5 pr-2 num-tab">{z.from}</td>
                            <td className="py-1.5 px-2 num-tab">{z.to}</td>
                            <td className="py-1.5 px-2 text-right num-tab">{degToDms(z.deg, 0)}</td>
                            <td className="py-1.5 pl-2 text-right num-tab">
                              {activeDataset.distances[i]?.s.toFixed(3)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Geometrijske visinske razlike (σ = 2 mm)
                  </h3>
                  <div className="overflow-x-auto scroll-clean">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5 pr-2 text-left font-medium">Od</th>
                          <th className="py-1.5 px-2 text-left font-medium">Do</th>
                          <th className="py-1.5 px-2 text-right font-medium">Δh [m]</th>
                          <th className="py-1.5 pl-2 text-right font-medium">σ [m]</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeDataset.heightDiffs.map((h, i) => (
                          <tr key={i}>
                            <td className="py-1.5 pr-2 num-tab">{h.from}</td>
                            <td className="py-1.5 px-2 num-tab">{h.to}</td>
                            <td className="py-1.5 px-2 text-right num-tab">{h.dh.toFixed(3)}</td>
                            <td className="py-1.5 pl-2 text-right num-tab">
                              {(h.sigmaMm / 1000).toFixed(3)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          <NetworkSketch dataset={activeDataset} datumMode={datumMode} />
        </div>
      )}

      {/* TAB 2: 3D izravnanje — ALL matrices strictly one below another + controls + ellipses */}
      {activeTab === "m3d" && (
        <div className="space-y-5">
          {/* Approximate values */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Približne vrijednosti, težine i slobodni članovi (3D model)
              </h3>
              <div className="math-formula mt-1 text-[13px] text-slate-700">
                Δx = x_j − x_i, &nbsp; Δy = y_j − y_i, &nbsp; ΔH = H_j − H_i, &nbsp; d = √(Δx² + Δy²), &nbsp; s = √(d² + ΔH²), &nbsp; ν⁰ = arctan(Δy/Δx), &nbsp; Z⁰ = arccos(ΔH/s)
              </div>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-2.5 text-left font-medium">Br.</th>
                    <th className="py-2 px-2.5 text-left font-medium">Vrsta</th>
                    <th className="py-2 px-2.5 text-left font-medium">Od–Do</th>
                    <th className="py-2 px-2.5 text-right font-medium">Mjerenje l</th>
                    <th className="py-2 px-2.5 text-right font-medium">d⁰ [m]</th>
                    <th className="py-2 px-2.5 text-right font-medium">s⁰ [m]</th>
                    <th className="py-2 px-2.5 text-right font-medium">ν⁰ [°]</th>
                    <th className="py-2 px-2.5 text-right font-medium">Z⁰ [°]</th>
                    <th className="py-2 px-2.5 text-right font-medium">σ</th>
                    <th className="py-2 px-2.5 text-right font-medium">p = σ₀²/σ²</th>
                    <th className="py-2 px-2.5 text-right font-medium">w</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {res3D.approxRows.map((r) => (
                    <tr key={r.idx} className="hover:bg-blue-50/40">
                      <td className="py-1.5 px-2.5 num-tab text-slate-400">{r.idx}</td>
                      <td className="py-1.5 px-2.5 text-slate-700 whitespace-nowrap">{r.kind}</td>
                      <td className="py-1.5 px-2.5 num-tab font-medium text-slate-900 whitespace-nowrap">
                        {r.from}–{r.to}
                      </td>
                      <td className="py-1.5 px-2.5 text-right num-tab whitespace-nowrap">
                        {r.measuredLabel}
                      </td>
                      <td className="py-1.5 px-2.5 text-right num-tab">{r.d.toFixed(3)}</td>
                      <td className="py-1.5 px-2.5 text-right num-tab">{r.s.toFixed(3)}</td>
                      <td className="py-1.5 px-2.5 text-right num-tab">{r.nu0Deg.toFixed(5)}</td>
                      <td className="py-1.5 px-2.5 text-right num-tab">{r.z0Deg.toFixed(5)}</td>
                      <td className="py-1.5 px-2.5 text-right num-tab">
                        {r.unit === '"' ? r.sigma.toFixed(1) : r.sigma.toFixed(5)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right num-tab">
                        {r.p >= 100 ? r.p.toFixed(1) : r.p.toFixed(4)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right num-tab font-medium text-blue-900">
                        {r.unit === '"' ? `${r.w.toFixed(2)}"` : `${r.w.toFixed(4)} m`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Approximate station orientations */}
          <div className="bg-white border border-slate-200 rounded-md p-4 print-avoid-break">
            <h3 className="text-sm font-semibold text-slate-900">
              Približne orijentacije stanica o⁰
            </h3>
            <div className="math-formula text-[13px] text-slate-700 mt-1 mb-3">
              oᵢ⁰ = νᵢʲ⁰ − αᵢʲ &nbsp; (računato iz prvog pravca na stanici i)
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full max-w-lg text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-3 text-left font-medium">Stanica</th>
                    <th className="py-1.5 px-3 text-right font-medium">o⁰ [°]</th>
                    <th className="py-1.5 pl-3 text-right font-medium">o⁰ [° ′ ″]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {res3D.orientations.map((o) => (
                    <tr key={o.stationId}>
                      <td className="py-1.5 pr-3 font-semibold text-slate-900">
                        Stanica {o.stationId}
                      </td>
                      <td className="py-1.5 px-3 text-right num-tab">{o.o0Deg.toFixed(6)}</td>
                      <td className="py-1.5 pl-3 text-right num-tab">{o.o0Dms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ALL 3D Matrices stacked one below another */}
          <StackedCoreMatrices
            core={res3D}
            suffix=""
            compactMatrices={datumMode === "slobodna"}
            aFormula={
              <>
                v = A·δ + w &nbsp;|&nbsp; <strong>pravac:</strong> ∂α/∂x_j = −ρ″·Δy/d², ∂α/∂y_j = ρ″·Δx/d², ∂α/∂o_i = −1 &nbsp;|&nbsp;{" "}
                <strong>Z:</strong> ∂Z/∂x_j = ρ″·Δx·ΔH/(d·s²), ∂Z/∂y_j = ρ″·Δy·ΔH/(d·s²), ∂Z/∂H_j = −ρ″·d/s² &nbsp;|&nbsp;{" "}
                <strong>s:</strong> Δx/s, Δy/s, ΔH/s &nbsp;|&nbsp; <strong>Δh:</strong> ∂Δh/∂H_j = +1
              </>
            }
            wFormula="w = f(x⁰) − l  (pravac: ν⁰ − o⁰ − α [″];  zenitna d.: Z⁰ − Z [″];  kosa dužina: s⁰ − s [m];  vis. razl.: ΔH⁰ − Δh [m])"
          />

          {/* Adjusted coordinates */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Izravnate koordinate tačaka (3D) — x̂ = x⁰ + δ
              </h3>
              <div className="math-formula mt-1 text-[13px] text-slate-700">
                Ŷ = Y⁰ + δy, &nbsp; X̂ = X⁰ + δx, &nbsp; Ĥ = H⁰ + δH
              </div>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Tačka</th>
                    <th className="py-2 px-3 text-left font-medium">Status</th>
                    <th className="py-2 px-3 text-right font-medium">δx [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">δy [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">δH [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">s_x [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">s_y [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">s_H [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">X̂ [m]</th>
                    <th className="py-2 px-3 text-right font-medium">Ŷ [m]</th>
                    <th className="py-2 px-3 text-right font-medium">Ĥ [m]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {res3D.coords.map((c) => (
                    <tr key={c.id} className="hover:bg-blue-50/40">
                      <td className="py-1.5 px-3 font-semibold text-slate-900">{c.name}</td>
                      <td className="py-1.5 px-3 text-slate-500">{c.status}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{c.dxMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{c.dyMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{c.dhMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab text-slate-600">{c.sxMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab text-slate-600">{c.syMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab text-slate-600">{c.shMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">{c.xHat.toFixed(4)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">{c.yHat.toFixed(4)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">{c.hHat.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Adjusted orientations */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Izravnate orijentacije stanica (3D) — ô = o⁰ + δo
              </h3>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Stanica</th>
                    <th className="py-2 px-3 text-right font-medium">o⁰ [° ′ ″]</th>
                    <th className="py-2 px-3 text-right font-medium">δo [″]</th>
                    <th className="py-2 px-3 text-right font-medium">s_δo [″]</th>
                    <th className="py-2 px-3 text-right font-medium">ô [° ′ ″]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {res3D.orientations.map((o) => (
                    <tr key={o.stationId}>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">
                        Stanica {o.stationId}
                      </td>
                      <td className="py-1.5 px-3 text-right num-tab">{o.o0Dms}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{o.doSec.toFixed(2)}″</td>
                      <td className="py-1.5 px-3 text-right num-tab text-slate-600">{o.sDoSec.toFixed(2)}″</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">{o.oHatDms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <AssessmentTable
            core={res3D}
            title="Tabela popravaka, lokalnih redundancija i standardizovanih popravaka (3D)"
            formula="rᵢ = pᵢ · q_vv,ᵢᵢ,   s_vᵢ = s₀ · √q_vv,ᵢᵢ,   v̄ᵢ = |vᵢ| / s_vᵢ,   s_l̂ᵢ = s₀ · √(1/pᵢ − q_vv,ᵢᵢ),   s₀ = √(vᵀPv / f)"
          />

          <DeterministicChecksPanel title="3D model" report={det3} />
          <BaardaPopePanel title="3D model" report={out3} />
          <ErrorEllipsesPanel
            title="3D model"
            report={ell3}
            allPoints={activeDataset.points}
            datumMode={datumMode}
          />
          <AfterEliminationPanel
            title="3D model"
            baseCore={res3D}
            report={elim3}
            suffix=""
            compactMatrices={datumMode === "slobodna"}
            allPoints={activeDataset.points}
            manualRemoved={manualRem3D}
            onChangeManualRemoved={setManualRem3D}
          />
        </div>
      )}

      {/* TAB 3: Prelaz 3D → 2D — ALL matrices strictly one below another */}
      {activeTab === "p2d" && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Redukcija kosih dužina na horizontalne — jednačina (7-24)
              </h3>
              <div className="math-formula mt-1 text-[13px] text-slate-700">
                d = s · sin(Z), &nbsp; σ_d² = (σ_s · sin Z)² + (s · cos Z · σ_Z / ρ″)²{" "}
                {!useErrorProp && (
                  <span className="text-amber-700 font-semibold ml-2">
                    (trenutno odabrano: σ_d = σ_s)
                  </span>
                )}
              </div>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Od–Do</th>
                    <th className="py-2 px-3 text-right font-medium">s [m]</th>
                    <th className="py-2 px-3 text-right font-medium">Z [°]</th>
                    <th className="py-2 px-3 text-right font-medium">σ_s [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">d = s·sin Z [m]</th>
                    <th className="py-2 px-3 text-right font-medium">σ_d [mm]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {split1D2D.reductionRows.map((r, i) => (
                    <tr key={i} className="hover:bg-blue-50/40">
                      <td className="py-1.5 px-3 num-tab font-semibold text-slate-900">
                        {r.from}–{r.to}
                      </td>
                      <td className="py-1.5 px-3 text-right num-tab">{r.s.toFixed(3)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{r.zDeg.toFixed(6)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{(r.sigmaS * 1000).toFixed(2)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">
                        {r.d.toFixed(3)}
                      </td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-slate-800">
                        {(r.sigmaD * 1000).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <StackedCoreMatrices
            core={split1D2D.res2D}
            suffix="₂D"
            compactMatrices={datumMode === "slobodna"}
            aFormula="pravac: ∂α/∂x_j = −ρ″·Δy/d², ∂α/∂y_j = ρ″·Δx/d², ∂α/∂o_i = −1  |  horiz. dužina: ∂d/∂x_j = Δx/d, ∂d/∂y_j = Δy/d"
            wFormula="w = f(x⁰) − l  (pravac [″], horizontalna dužina [m])"
          />

          <AssessmentTable
            core={split1D2D.res2D}
            title="Ocjena tačnosti i redundancije (2D dio)"
            formula="rᵢ = pᵢ · q_vv,ᵢᵢ,   s₀ = √(vᵀPv / f)"
          />

          <DeterministicChecksPanel title="2D dio" report={det2} />
          <BaardaPopePanel title="2D dio" report={out2} />
          <ErrorEllipsesPanel
            title="2D dio"
            report={ell2}
            allPoints={activeDataset.points}
            datumMode={datumMode}
          />
          <AfterEliminationPanel
            title="2D dio"
            baseCore={split1D2D.res2D}
            report={elim2}
            suffix="₂D"
            compactMatrices={datumMode === "slobodna"}
            allPoints={activeDataset.points}
            manualRemoved={manualRem2D}
            onChangeManualRemoved={setManualRem2D}
          />
        </div>
      )}

      {/* TAB 4: Prelaz 3D → 1D — ALL matrices (T+G, samo T, samo G) strictly one below another */}
      {activeTab === "p1d" && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Trigonometrijske visinske razlike — jednačina (7-24)
              </h3>
              <div className="math-formula mt-1 text-[13px] text-slate-700">
                Δh = s · cos(Z), &nbsp; σ_Δh² = (σ_s · cos Z)² + (s · sin Z · σ_Z / ρ″)²
              </div>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Od–Do</th>
                    <th className="py-2 px-3 text-right font-medium">s [m]</th>
                    <th className="py-2 px-3 text-right font-medium">Z [°]</th>
                    <th className="py-2 px-3 text-right font-medium">σ_s [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">Δh = s·cos Z [m]</th>
                    <th className="py-2 px-3 text-right font-medium">σ_Δh [mm]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {split1D2D.reductionRows.map((r, i) => (
                    <tr key={i} className="hover:bg-blue-50/40">
                      <td className="py-1.5 px-3 num-tab font-semibold text-slate-900">
                        {r.from}–{r.to}
                      </td>
                      <td className="py-1.5 px-3 text-right num-tab">{r.s.toFixed(3)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{r.zDeg.toFixed(6)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{(r.sigmaS * 1000).toFixed(2)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">
                        {r.dh.toFixed(3)}
                      </td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-slate-800">
                        {(r.sigmaDh * 1000).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary Table */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Uporedni pregled varijanti 1D izravnanja visina (T+G, samo T, samo G)
              </h3>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Varijanta</th>
                    <th className="py-2 px-3 text-right font-medium">n</th>
                    <th className="py-2 px-3 text-right font-medium">f</th>
                    <th className="py-2 px-3 text-right font-medium">δH₄ [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">δH₅ [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">s_H₄ [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">s_H₅ [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">s₀</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    { name: "T + G (trig. + nivelman)", res: split1D2D.res1DTG },
                    { name: "samo T (trigonometrijski)", res: split1D2D.res1DT },
                    { name: "samo G (geometrijski)", res: split1D2D.res1DG },
                  ].map((item) => {
                    const h4 = item.res.heights.find((h) => h.id === 4)!;
                    const h5 = item.res.heights.find((h) => h.id === 5)!;
                    return (
                      <tr key={item.name} className="hover:bg-blue-50/40">
                        <td className="py-2 px-3 font-semibold text-slate-900">{item.name}</td>
                        <td className="py-2 px-3 text-right num-tab">{item.res.n}</td>
                        <td className="py-2 px-3 text-right num-tab">{item.res.f}</td>
                        <td className="py-2 px-3 text-right num-tab">{h4.dhMm.toFixed(1)}</td>
                        <td className="py-2 px-3 text-right num-tab">{h5.dhMm.toFixed(1)}</td>
                        <td className="py-2 px-3 text-right num-tab">{h4.shMm.toFixed(1)}</td>
                        <td className="py-2 px-3 text-right num-tab">{h5.shMm.toFixed(1)}</td>
                        <td className="py-2 px-3 text-right num-tab font-semibold text-blue-900">
                          {item.res.s0.toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <h2 className="text-base font-semibold text-slate-900 pt-2 border-b border-slate-200 pb-2">
            Varijanta 1D: T + G (trigonometrijski + geometrijski nivelman)
          </h2>
          <StackedCoreMatrices
            core={split1D2D.res1DTG}
            suffix="₁D (T+G)"
            nSci={false}
            aFormula="∂Δh/∂Hᵢ = −1,  ∂Δh/∂Hⱼ = +1"
            wFormula="w = (Hⱼ⁰ − Hᵢ⁰) − Δh  [m]"
          />
          <AssessmentTable
            core={split1D2D.res1DTG}
            title="Popravke i redundancije (1D: T + G)"
            formula="v = A·δ + w,   rᵢ = pᵢ·q_vv,ᵢᵢ,   s₀ = √(vᵀPv / f)"
          />
          <DeterministicChecksPanel title="1D: T + G" report={det1TG} />
          <BaardaPopePanel title="1D: T + G" report={out1TG} />
          <AfterEliminationPanel
            title="1D: T + G"
            baseCore={split1D2D.res1DTG}
            report={elim1TG}
            suffix="₁D (T+G)"
            nSci={false}
            manualRemoved={manualRem1DTG}
            onChangeManualRemoved={setManualRem1DTG}
          />

          <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6 pt-4">
            <div className="space-y-4 min-w-0">
              <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-2">
                Varijanta 1D: samo T (trigonometrijski)
              </h2>
              <StackedCoreMatrices
                core={split1D2D.res1DT}
                suffix="₁D (T)"
                nSci={false}
                aFormula="∂Δh/∂Hᵢ = −1,  ∂Δh/∂Hⱼ = +1"
                wFormula="w = (Hⱼ⁰ − Hᵢ⁰) − Δh_trig"
              />
              <DeterministicChecksPanel title="1D: samo T" report={det1T} />
              <BaardaPopePanel title="1D: samo T" report={out1T} />
              <AfterEliminationPanel
                title="1D: samo T"
                baseCore={split1D2D.res1DT}
                report={elim1T}
                suffix="₁D (T)"
                nSci={false}
                manualRemoved={manualRem1DT}
                onChangeManualRemoved={setManualRem1DT}
              />
            </div>

            <div className="space-y-4 min-w-0">
              <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-2">
                Varijanta 1D: samo G (geometrijski)
              </h2>
              <StackedCoreMatrices
                core={split1D2D.res1DG}
                suffix="₁D (G)"
                nSci={false}
                aFormula="∂Δh/∂Hᵢ = −1,  ∂Δh/∂Hⱼ = +1"
                wFormula="w = (Hⱼ⁰ − Hᵢ⁰) − Δh_nivel"
              />
              <DeterministicChecksPanel title="1D: samo G" report={det1G} />
              <BaardaPopePanel title="1D: samo G" report={out1G} />
              <AfterEliminationPanel
                title="1D: samo G"
                baseCore={split1D2D.res1DG}
                report={elim1G}
                suffix="₁D (G)"
                nSci={false}
                manualRemoved={manualRem1DG}
                onChangeManualRemoved={setManualRem1DG}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Poređenje & Analiza */}
      {activeTab === "analiza" && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Poređenje priraštaja koordinata: 3D vs. 1D + 2D
              </h3>
              <div className="math-formula mt-1 text-[13px] text-slate-700">
                Razlika = δ(3D) − δ(1D + 2D) [mm]
              </div>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Nepoznata</th>
                    <th className="py-2 px-3 text-right font-medium">3D [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">1D + 2D [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">Razlika [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">s (3D) [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">s (1D+2D) [mm]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {split1D2D.comparison.map((r) => (
                    <tr key={r.label} className="hover:bg-blue-50/40">
                      <td className="py-2 px-3 font-semibold text-slate-900 num-tab">{r.label}</td>
                      <td className="py-2 px-3 text-right num-tab">{r.v3dMm.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right num-tab">{r.v12dMm.toFixed(2)}</td>
                      <td
                        className={`py-2 px-3 text-right num-tab font-semibold ${
                          Math.abs(r.diffMm) >= 1.0 ? "text-amber-700" : "text-slate-700"
                        }`}
                      >
                        {r.diffMm >= 0 ? "+" : ""}
                        {r.diffMm.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right num-tab text-slate-600">{r.s3dMm.toFixed(1)}</td>
                      <td className="py-2 px-3 text-right num-tab text-slate-600">{r.s12dMm.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ComparisonBarChart rows={split1D2D.comparison} />

          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Ocjena tačnosti po varijantama (s₀ = √(vᵀPv / f))
              </h3>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Varijanta</th>
                    <th className="py-2 px-3 text-right font-medium">n</th>
                    <th className="py-2 px-3 text-right font-medium">u</th>
                    <th className="py-2 px-3 text-right font-medium">f</th>
                    <th className="py-2 px-3 text-right font-medium">vᵀPv</th>
                    <th className="py-2 px-3 text-right font-medium">s₀</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {split1D2D.accuracySummary.map((row) => (
                    <tr key={row.variant} className="hover:bg-blue-50/40">
                      <td className="py-2 px-3 font-semibold text-slate-900">{row.variant}</td>
                      <td className="py-2 px-3 text-right num-tab">{row.n}</td>
                      <td className="py-2 px-3 text-right num-tab">{row.u}</td>
                      <td className="py-2 px-3 text-right num-tab">{row.f}</td>
                      <td className="py-2 px-3 text-right num-tab">{row.vTPv.toFixed(4)}</td>
                      <td className="py-2 px-3 text-right num-tab font-semibold text-blue-900">
                        {row.s0.toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-4 print-avoid-break">
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              Analitički zaključci (generisani iz rezultata)
            </h3>
            <ul className="space-y-2 text-[13px] text-slate-700 leading-relaxed list-disc pl-5">
              <li>
                <strong>Opseg zenitnih daljina:</strong> Z ∈ [{zMin.toFixed(1)}°, {zMax.toFixed(1)}°].{" "}
                {Math.max(Math.abs(zMin - 90), Math.abs(zMax - 90)) > 5
                  ? "Vizure su izrazito strme, pa greška zenitne daljine (član s·cos Z·σ_Z/ρ″) znatno utiče na tačnost redukovane horizontalne dužine."
                  : "Vizure su gotovo horizontalne (Z ≈ 90°, cos Z ≈ 0), pa redukcija d = s·sin Z praktično ne unosi dodatnu nesigurnost."}
              </li>
              <li>
                <strong>Horizontalni položaj (3D vs. 1D+2D):</strong> maksimalna razlika iznosi{" "}
                <span className="num-tab font-semibold">{maxHorDiff.toFixed(2)} mm</span>.{" "}
                {maxHorDiff >= 1.0
                  ? "Razlika je reda veličine jedne standardne devijacije koordinata jer se u 1D+2D varijanti zanemaruje korelacija između d i Δh iste vizure; stoga je 3D model strožiji."
                  : "Razlika je zanemarljiva u odnosu na standardne devijacije koordinata, pa 1D+2D i 3D daju praktično identično rješenje."}
              </li>
              <li>
                <strong>Visine (H):</strong> maksimalna razlika između 3D i 1D+2D iznosi{" "}
                <span className="num-tab font-semibold">{maxHDiff.toFixed(2)} mm</span>, jer visinsku mrežu u obje varijante dominantno određuje znatno tačniji geometrijski nivelman (σ = 2 mm).
              </li>
              <li>
                <strong>Globalne i statističke kontrole (3D):</strong> χ² test (α = 0.05) —{" "}
                <strong>{det3.chi2.pass95 ? "prihvaća se H₀" : "odbacuje se H₀"}</strong>; Baarda sumnjivih:{" "}
                <strong>{out3.baardaSuspects}</strong>; Pope sumnjivih:{" "}
                <strong>{out3.popeSuspects}</strong>.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
