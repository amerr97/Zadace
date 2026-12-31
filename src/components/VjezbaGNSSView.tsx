import React, { useEffect, useMemo, useState } from "react";
import { VJEZBA_9_GNSS } from "../geodesy/datasets";
import { fmtNum } from "../geodesy/matrix";
import { DatumMode, solve3DGNSS } from "../geodesy/solvers";
import {
  computeDeterministicChecks,
  computeErrorEllipses,
  computeOutlierTests,
  runIterativeOutlierElimination,
} from "../geodesy/statistics";
import { exportGNSSToWord } from "../utils/wordExport";
import { AfterEliminationPanel } from "./AfterEliminationPanel";
import {
  BaardaPopePanel,
  DeterministicChecksPanel,
  ErrorEllipsesPanel,
} from "./ControlsAndEllipses";
import { MatrixBlock } from "./MatrixBlock";

type GNSSTab = "ulaz" | "blokovi" | "sve";

const GNSS_TABS: { key: GNSSTab; label: string }[] = [
  { key: "ulaz", label: "Ulaz & Tabela 7-21" },
  { key: "blokovi", label: "Blokovi Q_k, P_k (3×3)" },
  { key: "sve", label: "Sve matrice & Kontrole" },
];

interface VjezbaGNSSViewProps {
  onRegisterExport: (fn: (() => void) | null) => void;
}

export const VjezbaGNSSView: React.FC<VjezbaGNSSViewProps> = ({
  onRegisterExport,
}) => {
  const [activeTab, setActiveTab] = useState<GNSSTab>("ulaz");
  const [datumMode, setDatumMode] = useState<DatumMode>("prisila");
  const [manualRem, setManualRem] = useState<number[]>([]);

  const resPrisila = useMemo(
    () =>
      solve3DGNSS(
        VJEZBA_9_GNSS.points,
        VJEZBA_9_GNSS.vectors,
        VJEZBA_9_GNSS.defaultFixed,
        "prisila"
      ),
    []
  );

  const resSlobodna = useMemo(
    () =>
      solve3DGNSS(
        VJEZBA_9_GNSS.points,
        VJEZBA_9_GNSS.vectors,
        VJEZBA_9_GNSS.defaultFixed,
        "slobodna"
      ),
    []
  );

  const res = datumMode === "prisila" ? resPrisila : resSlobodna;

  const det = useMemo(() => computeDeterministicChecks(res), [res]);
  const out = useMemo(() => computeOutlierTests(res, true), [res]);
  const ell = useMemo(
    () =>
      computeErrorEllipses({
        points: VJEZBA_9_GNSS.points,
        colLabels: res.colLabels,
        Qx: res.Qx,
        s0: res.s0,
        fixedIds: VJEZBA_9_GNSS.defaultFixed,
        datumMode,
        xPrefix: "X",
        yPrefix: "Y",
        hPrefix: "Z",
      }),
    [res, datumMode]
  );

  const elim = useMemo(
    () =>
      runIterativeOutlierElimination({
        baseCore: res,
        isFullQ: true,
        ellipseConfig: {
          points: VJEZBA_9_GNSS.points,
          fixedIds: VJEZBA_9_GNSS.defaultFixed,
          datumMode,
          xPrefix: "X",
          yPrefix: "Y",
          hPrefix: "Z",
        },
        manualRemoveIndices: manualRem.length > 0 ? manualRem : undefined,
      }),
    [res, datumMode, manualRem]
  );

  useEffect(() => {
    const fn = () =>
      exportGNSSToWord({
        title: VJEZBA_9_GNSS.title,
        subtitle: VJEZBA_9_GNSS.subtitle,
        res,
        fixedIds: VJEZBA_9_GNSS.defaultFixed,
        points: VJEZBA_9_GNSS.points,
        elim,
      });
    onRegisterExport(fn);
    return () => onRegisterExport(null);
  }, [res, elim, onRegisterExport]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="max-w-3xl">
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            {VJEZBA_9_GNSS.title}: {VJEZBA_9_GNSS.subtitle}
          </h1>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            {VJEZBA_9_GNSS.description}
          </p>
        </div>

        <div className="no-print inline-flex border border-slate-200 rounded bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setDatumMode("prisila")}
            className={`px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
              datumMode === "prisila"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            a) Prisila (1, 2, 3)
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
            b) Slobodna mreža (d = 3)
          </button>
        </div>
      </div>

      {/* Metrics strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden print-avoid-break">
        {[
          { label: "Komponente (n)", value: String(res.n) },
          { label: "Nepoznate (u)", value: String(res.u) },
          { label: "Defekt (d)", value: String(res.d) },
          { label: "Stepeni slobode (f)", value: String(res.f) },
          { label: "vᵀPv", value: res.vTPv.toFixed(3) },
          { label: "s₀", value: res.s0.toFixed(3), accent: true },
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

      {/* Tabs */}
      <div className="no-print border-b border-slate-200 overflow-x-auto scroll-clean">
        <nav className="flex gap-1 min-w-max">
          {GNSS_TABS.map((t) => {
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

      {/* TAB 1: Ulaz & Tabela 7-21 */}
      {activeTab === "ulaz" && (
        <div className="space-y-5">
          <div className="overflow-x-auto scroll-clean bg-white border border-slate-200 rounded-md">
            <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
              <div className="p-4">
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  Geocentrične koordinate (Tabela 7-19) [m]
                </h3>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-2 text-left font-medium">Tačka</th>
                      <th className="py-1.5 px-2 text-right font-medium">X [m]</th>
                      <th className="py-1.5 px-2 text-right font-medium">Y [m]</th>
                      <th className="py-1.5 px-2 text-right font-medium">Z [m]</th>
                      <th className="py-1.5 pl-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {VJEZBA_9_GNSS.points.map((p) => (
                      <tr key={p.id}>
                        <td className="py-1.5 pr-2 font-semibold text-slate-900">{p.name}</td>
                        <td className="py-1.5 px-2 text-right num-tab">{p.x.toFixed(3)}</td>
                        <td className="py-1.5 px-2 text-right num-tab">{p.y.toFixed(3)}</td>
                        <td className="py-1.5 px-2 text-right num-tab">{p.z.toFixed(3)}</td>
                        <td className="py-1.5 pl-2 text-right text-slate-500">{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 overflow-x-auto scroll-clean">
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  GNSS vektori i kovarijanse Σ_k (Tabela 7-20) [m / mm²]
                </h3>
                <table className="w-full text-xs border-collapse min-w-[540px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-2 text-left font-medium">Od–Do</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">ΔX [m]</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">ΔY [m]</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">ΔZ [m]</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">σX²</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">σXY</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">σXZ</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">σY²</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">σYZ</th>
                      <th className="py-1.5 pl-1.5 text-right font-medium">σZ²</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {VJEZBA_9_GNSS.vectors.map((v, i) => (
                      <tr key={i}>
                        <td className="py-1.5 pr-2 font-semibold text-slate-900 whitespace-nowrap">
                          {v.from}–{v.to}
                        </td>
                        <td className="py-1.5 px-1.5 text-right num-tab">{v.dx.toFixed(3)}</td>
                        <td className="py-1.5 px-1.5 text-right num-tab">{v.dy.toFixed(3)}</td>
                        <td className="py-1.5 px-1.5 text-right num-tab">{v.dz.toFixed(3)}</td>
                        <td className="py-1.5 px-1.5 text-right num-tab text-slate-600">{v.sx2.toFixed(1)}</td>
                        <td className="py-1.5 px-1.5 text-right num-tab text-slate-600">{v.sxy.toFixed(1)}</td>
                        <td className="py-1.5 px-1.5 text-right num-tab text-slate-600">{v.sxz.toFixed(1)}</td>
                        <td className="py-1.5 px-1.5 text-right num-tab text-slate-600">{v.sy2.toFixed(1)}</td>
                        <td className="py-1.5 px-1.5 text-right num-tab text-slate-600">{v.syz.toFixed(1)}</td>
                        <td className="py-1.5 pl-1.5 text-right num-tab text-slate-600">{v.sz2.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Tabela 7-21: Poređenje priraštaja δ ± s [mm] — a) prisila vs. b) slobodna mreža
              </h3>
              <div className="math-formula mt-1 text-[13px] text-slate-700">
                Prisila: s₀ = {resPrisila.s0.toFixed(3)} (f = {resPrisila.f}) &nbsp;|&nbsp; Slobodna mreža: s₀ ={" "}
                {resSlobodna.s0.toFixed(3)} (f = {resSlobodna.f}, &nbsp; Gᵀ·δ = 0)
              </div>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Tačka</th>
                    <th className="py-2 px-3 text-right font-medium">a) δX [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">a) δY [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">a) δZ [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">b) δX [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">b) δY [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">b) δZ [mm]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {VJEZBA_9_GNSS.points.map((p, i) => {
                    const a = resPrisila.coords[i];
                    const b = resSlobodna.coords[i];
                    const isFixed = VJEZBA_9_GNSS.defaultFixed.includes(p.id);
                    return (
                      <tr key={p.id} className="hover:bg-blue-50/40">
                        <td className="py-2 px-3 font-semibold text-slate-900">{p.name}</td>
                        <td className="py-2 px-3 text-right num-tab text-slate-700">
                          {isFixed ? "—" : `${a.dxMm.toFixed(1)} ± ${a.sxMm.toFixed(1)}`}
                        </td>
                        <td className="py-2 px-3 text-right num-tab text-slate-700">
                          {isFixed ? "—" : `${a.dyMm.toFixed(1)} ± ${a.syMm.toFixed(1)}`}
                        </td>
                        <td className="py-2 px-3 text-right num-tab text-slate-700">
                          {isFixed ? "—" : `${a.dzMm.toFixed(1)} ± ${a.szMm.toFixed(1)}`}
                        </td>
                        <td className="py-2 px-3 text-right num-tab font-medium text-blue-900">
                          {`${b.dxMm.toFixed(1)} ± ${b.sxMm.toFixed(1)}`}
                        </td>
                        <td className="py-2 px-3 text-right num-tab font-medium text-blue-900">
                          {`${b.dyMm.toFixed(1)} ± ${b.syMm.toFixed(1)}`}
                        </td>
                        <td className="py-2 px-3 text-right num-tab font-medium text-blue-900">
                          {`${b.dzMm.toFixed(1)} ± ${b.szMm.toFixed(1)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Analytic 3x3 vector inversions */}
      {activeTab === "blokovi" && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Analitička inverzija 3×3 kovarijansnih matrica po vektorima — jednačine (7-17) do (7-21)
            </h3>
            <div className="math-formula mt-1.5 text-[13px] text-slate-700 space-y-1">
              <div>
                det(Q_k) = q_X·q_Y·q_Z + 2·q_XY·q_XZ·q_YZ − q_X·q_YZ² − q_Y·q_XZ² − q_Z·q_XY² &nbsp; [mm⁶]
              </div>
              <div>
                P_k = Q_k⁻¹ = (1 / det Q_k) · adj(Q_k) &nbsp; [m⁻²] &nbsp; (množeno s 10⁶ jer je Q_k = 10⁻⁶ · Σ_k [m²])
              </div>
            </div>
          </div>

          {res.vectorInversions.map((v) => (
            <div key={v.label} className="space-y-4">
              <h4 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-1">
                GNSS vektor {v.label}{" "}
                <span className="num-tab text-xs font-medium text-blue-900">
                  (det Q_k = {v.detMm6.toFixed(2)} mm⁶)
                </span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                <MatrixBlock
                  title={`Kofaktor matrica — Q_${v.label} [m²]`}
                  symbol={`Q_{${v.label}}`}
                  latexFormula="\mathbf{Q}_k = \frac{1}{\sigma_0^2}\boldsymbol{\Sigma}_k \cdot 10^{-6}"
                  formula="Q_k = (1/σ₀²)·Σ_k·10⁻⁶"
                  matrix={v.Qm}
                  rowLabels={["ΔX", "ΔY", "ΔZ"]}
                  colLabels={["ΔX", "ΔY", "ΔZ"]}
                  alwaysSci
                  highlightDiag
                  compact
                />
                <MatrixBlock
                  title={`Matrica težina — P_${v.label} [m⁻²]`}
                  symbol={`P_{${v.label}}`}
                  latexFormula="\mathbf{P}_k = \mathbf{Q}_k^{-1} = \frac{1}{\det \mathbf{Q}_k}\mathrm{adj}\,\mathbf{Q}_k"
                  formula="P_k = Q_k⁻¹"
                  matrix={v.P}
                  rowLabels={["ΔX", "ΔY", "ΔZ"]}
                  colLabels={["ΔX", "ΔY", "ΔZ"]}
                  decimals={1}
                  highlightDiag
                  compact
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: Compact side-by-side matrices + controls + ellipses */}
      {activeTab === "sve" && (
        <div className="space-y-4">
          {/* Block-diagonal 3x3 pairs in compact grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3">
            {res.vectorInversions.map((v) => (
              <React.Fragment key={v.label}>
                <MatrixBlock
                  title={`Blok Q_${v.label} [m²]`}
                  symbol={`Q_{${v.label}}`}
                  latexFormula="\mathbf{Q} = \mathrm{diag}(\mathbf{Q}_1,\dots,\mathbf{Q}_5)"
                  formula="Q_k"
                  matrix={v.Qm}
                  rowLabels={["ΔX", "ΔY", "ΔZ"]}
                  colLabels={["ΔX", "ΔY", "ΔZ"]}
                  alwaysSci
                  highlightDiag
                  compact
                />
                <MatrixBlock
                  title={`Blok P_${v.label} [m⁻²]`}
                  symbol={`P_{${v.label}}`}
                  latexFormula="\mathbf{P} = \mathrm{diag}(\mathbf{P}_1,\dots,\mathbf{P}_5)"
                  formula="P_k = Q_k⁻¹"
                  matrix={v.P}
                  rowLabels={["ΔX", "ΔY", "ΔZ"]}
                  colLabels={["ΔX", "ΔY", "ΔZ"]}
                  decimals={1}
                  highlightDiag
                  compact
                />
              </React.Fragment>
            ))}
          </div>

          {/* A and w side-by-side */}
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_auto] gap-3 items-start">
            <MatrixBlock
              title="Matrica koeficijenata jednačina popravaka — A"
              symbol="A"
              latexFormula="v_{\Delta X} = -dX_i + dX_j + (\Delta X^0 - \Delta X)"
              formula="v_ΔX = −dXᵢ + dXⱼ + w"
              matrix={res.A}
              rowLabels={res.obsLabels}
              colLabels={res.colLabels}
              decimals={0}
              dimZeros
              compact
              forceTable={res.A[0].length > 10}
            />
            <MatrixBlock
              title="Vektor slobodnih članova — w"
              symbol="w"
              latexFormula="\mathbf{w} = (\mathbf{X}_j^0 - \mathbf{X}_i^0) - \Delta\mathbf{X}_{ij}"
              formula="w [m]"
              matrix={res.w}
              rowLabels={res.obsLabels}
              colLabels={["w [m]"]}
              decimals={4}
              compact
            />
          </div>

          {/* N and u side-by-side */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 items-start">
            <MatrixBlock
              title="Matrica normalnih jednačina — N"
              symbol="N"
              latexFormula="\mathbf{N} = \mathbf{A}^T \mathbf{P} \mathbf{A}"
              formula="N = Aᵀ P A"
              matrix={res.N}
              rowLabels={res.colLabels}
              colLabels={res.colLabels}
              decimals={0}
              highlightDiag
              dimZeros
              compact
              forceTable={res.N.length > 10}
            />
            <MatrixBlock
              title="Vektor — u"
              symbol="u"
              latexFormula="\mathbf{u} = \mathbf{A}^T \mathbf{P} \mathbf{w}"
              formula="u = Aᵀ P w"
              matrix={res.uVec}
              rowLabels={res.colLabels}
              colLabels={["u"]}
              decimals={2}
              compact
            />
          </div>

          {datumMode === "slobodna" && res.G && res.M && res.Minv && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-3 items-start">
                <MatrixBlock
                  title="Matrica datuma — G"
                  symbol="G"
                  latexFormula="\mathbf{G}^T\boldsymbol{\delta} = \mathbf{0}"
                  formula="G"
                  matrix={res.G}
                  rowLabels={res.colLabels}
                  colLabels={res.gLabels}
                  decimals={0}
                  dimZeros
                  compact
                />
                <MatrixBlock
                  title="Proširena matrica — M"
                  symbol="M"
                  latexFormula="\mathbf{M} = \mathbf{N} + \mathbf{G}\mathbf{G}^T"
                  formula="M = N + G Gᵀ"
                  matrix={res.M}
                  rowLabels={res.colLabels}
                  colLabels={res.colLabels}
                  decimals={0}
                  highlightDiag
                  dimZeros
                  compact
                  forceTable
                />
              </div>
              <MatrixBlock
                title="Inverzna proširena matrica — M⁻¹"
                symbol="M^{-1}"
                latexFormula="\mathbf{M}^{-1} = (\mathbf{N} + \mathbf{G}\mathbf{G}^T)^{-1}"
                formula="M⁻¹"
                matrix={res.Minv}
                rowLabels={res.colLabels}
                colLabels={res.colLabels}
                alwaysSci
                highlightDiag
                compact
                forceTable
              />
            </div>
          )}

          {/* Q_delta, delta, s_delta side-by-side */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_auto] gap-3 items-start">
            <MatrixBlock
              title="Matrica kofaktora nepoznatih — Q_δ"
              symbol="Q_{\delta}"
              latexFormula={
                datumMode === "prisila"
                  ? "\\mathbf{Q}_{\\delta} = \\mathbf{N}^{-1}"
                  : "\\mathbf{Q}_{\\delta} = \\mathbf{M}^{-1} \\mathbf{N} \\mathbf{M}^{-1}"
              }
              formula={datumMode === "prisila" ? "Q_δ = N⁻¹" : "Q_δ = M⁻¹ N M⁻¹"}
              matrix={res.Qx}
              rowLabels={res.colLabels}
              colLabels={res.colLabels}
              alwaysSci
              highlightDiag
              compact
              forceTable={res.Qx.length > 10}
            />
            <MatrixBlock
              title="Priraštaji — δ"
              symbol="\delta"
              latexFormula="\boldsymbol{\delta} = -\mathbf{Q}_{\delta}\mathbf{u}"
              formula="δ = −Q_δ u"
              matrix={res.delta}
              rowLabels={res.colLabels}
              colLabels={["δ [m]"]}
              decimals={4}
              compact
            />
            <MatrixBlock
              title="Std. dev. — s_δ"
              symbol="s_{\delta}"
              latexFormula="s_{\delta_i} = s_0\sqrt{q_{\delta,ii}}"
              formula="s_δ [m]"
              matrix={res.sDelta}
              rowLabels={res.colLabels}
              colLabels={["s_δ [m]"]}
              decimals={4}
              compact
            />
          </div>

          {/* v and Q_vv side-by-side */}
          <div className="grid grid-cols-1 xl:grid-cols-[auto_1fr] gap-3 items-start">
            <MatrixBlock
              title="Vektor popravaka — v"
              symbol="v"
              latexFormula="\mathbf{v} = \mathbf{A}\boldsymbol{\delta} + \mathbf{w}"
              formula="v = Aδ + w"
              matrix={res.v}
              rowLabels={res.obsLabels}
              colLabels={["v [m]"]}
              decimals={4}
              compact
            />
            <MatrixBlock
              title="Matrica kofaktora popravaka — Q_vv"
              symbol="Q_{vv}"
              latexFormula="\mathbf{Q}_{vv} = \mathbf{Q} - \mathbf{A}\mathbf{Q}_{\delta}\mathbf{A}^T"
              formula="Q_vv = Q − A Q_δ Aᵀ"
              matrix={res.Qvv}
              rowLabels={res.obsLabels}
              colLabels={res.obsLabels}
              alwaysSci
              highlightDiag
              compact
              forceTable
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-900">
                Izravnate geocentrične koordinate — x̂ = x⁰ + δ
              </h3>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Tačka</th>
                    <th className="py-2 px-3 text-right font-medium">δX [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">δY [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">δZ [mm]</th>
                    <th className="py-2 px-3 text-right font-medium">X̂ [m]</th>
                    <th className="py-2 px-3 text-right font-medium">Ŷ [m]</th>
                    <th className="py-2 px-3 text-right font-medium">Ẑ [m]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {res.coords.map((c) => (
                    <tr key={c.id} className="hover:bg-blue-50/40">
                      <td className="py-1.5 px-3 font-semibold text-slate-900">{c.name}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{c.dxMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{c.dyMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{c.dzMm.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">{c.xHat.toFixed(3)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">{c.yHat.toFixed(3)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium text-blue-900">{c.zHat.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <h3 className="text-sm font-semibold text-slate-900">
                  Popravke, lokalne redundancije i ocjena tačnosti (puna matrica P)
                </h3>
                <div className="num-tab text-xs text-slate-600 flex items-center gap-4">
                  <span>vᵀPv = {res.vTPv.toFixed(3)}</span>
                  <span>f = {res.f}</span>
                  <span className="font-semibold text-blue-900">s₀ = {res.s0.toFixed(3)}</span>
                </div>
              </div>
              <div className="math-formula mt-1 text-[13px] text-slate-700">
                rᵢ = (P · Q_vv)ᵢᵢ  (puna matrica P), &nbsp; s_vᵢ = s₀·√q_vv,ᵢᵢ, &nbsp; v̄ᵢ = |vᵢ|/s_vᵢ
              </div>
            </div>
            <div className="overflow-x-auto scroll-clean">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Br.</th>
                    <th className="py-2 px-3 text-left font-medium">Komponenta</th>
                    <th className="py-2 px-3 text-right font-medium">v [m]</th>
                    <th className="py-2 px-3 text-right font-medium">q_vv [m²]</th>
                    <th className="py-2 px-3 text-right font-medium">r_i = (PQ_vv)_ii</th>
                    <th className="py-2 px-3 text-right font-medium">s_v [m]</th>
                    <th className="py-2 px-3 text-right font-medium">v̄</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {res.assessment.map((r) => (
                    <tr key={r.idx} className="hover:bg-blue-50/40">
                      <td className="py-1.5 px-3 num-tab text-slate-400">{r.idx}</td>
                      <td className="py-1.5 px-3 font-medium text-slate-800">{r.label}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{r.v.toFixed(4)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{fmtNum(r.qvv, 3, true)}</td>
                      <td className="py-1.5 px-3 text-right num-tab font-medium">{r.r.toFixed(3)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{r.sv.toFixed(4)}</td>
                      <td className="py-1.5 px-3 text-right num-tab">{r.vBar.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-300 bg-slate-50 font-semibold text-slate-900">
                    <td className="py-2 px-3" colSpan={4}>
                      Kontrola redundancije: Σr_i = f
                    </td>
                    <td className="py-2 px-3 text-right num-tab text-blue-900">
                      {res.sumR.toFixed(4)}
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-600 font-normal" colSpan={2}>
                      (očekivano f = {res.f})
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <DeterministicChecksPanel title="3D GNSS" report={det} />
          <BaardaPopePanel title="3D GNSS (puna matrica P)" report={out} />
          <ErrorEllipsesPanel
            title="3D GNSS (XY projekcija)"
            report={ell}
            allPoints={VJEZBA_9_GNSS.points}
            datumMode={datumMode}
          />
          <AfterEliminationPanel
            title="3D GNSS"
            baseCore={res}
            report={elim}
            suffix=" (GNSS)"
            isFullQ
            nSci={false}
            compactMatrices
            allPoints={VJEZBA_9_GNSS.points}
            manualRemoved={manualRem}
            onChangeManualRemoved={setManualRem}
          />
        </div>
      )}
    </div>
  );
};
