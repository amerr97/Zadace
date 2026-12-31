import React, { useEffect, useMemo, useState } from "react";
import { degToDms } from "../geodesy/matrix";
import {
  computeDeterministicChecks,
  computeErrorEllipses,
  computeOutlierTests,
  runIterativeOutlierElimination,
} from "../geodesy/statistics";
import {
  DEFAULT_TRANSFORM_71,
  DEFAULT_TRANSFORM_72,
  LevVariantKey,
  Net2DVariantKey,
  Transform71Params,
  Transform72Params,
  VJEZBA_7_1_RAW,
  VJEZBA_7_2_RAW,
  computeTraceInfo,
  solve71Variant,
  solve72Variant,
  transform71,
  transform72,
} from "../geodesy/vjezba7";
import { exportVjezba7ToWord } from "../utils/wordExportVjezba7";
import { AfterEliminationPanel } from "./AfterEliminationPanel";
import {
  BaardaPopePanel,
  DeterministicChecksPanel,
  ErrorEllipsesPanel,
} from "./ControlsAndEllipses";
import { MatrixBlock } from "./MatrixBlock";
import { LatexMath } from "./LatexMath";

interface Vjezba7ViewProps {
  mode: "7-1" | "7-2";
  kValue: number;
  onChangeK: (k: number) => void;
  onRegisterExport: (fn: (() => void) | null) => void;
}

const STORAGE_T71 = "nti_vjezba7_t71_v1";
const STORAGE_T72 = "nti_vjezba7_t72_v1";

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) return { ...fallback, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return fallback;
}

export const Vjezba7View: React.FC<Vjezba7ViewProps> = ({
  mode,
  kValue,
  onChangeK,
  onRegisterExport,
}) => {
  const subTab = mode;
  const [kDraft, setKDraft] = useState(String(kValue));
  const [t71, setT71] = useState<Transform71Params>(() => loadJson(STORAGE_T71, DEFAULT_TRANSFORM_71));
  const [t72, setT72] = useState<Transform72Params>(() => loadJson(STORAGE_T72, DEFAULT_TRANSFORM_72));
  const [datumSigmaMm, setDatumSigmaMm] = useState<number>(1.0);
  const [useQuadDist, setUseQuadDist] = useState<boolean>(true);
  const [manualRem, setManualRem] = useState<Record<string, number[]>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_T71, JSON.stringify(t71));
    } catch {
      // ignore
    }
  }, [t71]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_T72, JSON.stringify(t72));
    } catch {
      // ignore
    }
  }, [t72]);

  const applyK = (val: string) => {
    setKDraft(val);
    const n = Number(val.replace(",", "."));
    if (Number.isFinite(n) && n >= -360 && n <= 360) onChangeK(n);
  };

  // === 7-1 computations ===
  const data71 = useMemo(() => transform71(kValue, t71), [kValue, t71]);
  const variants71: LevVariantKey[] = ["tezine", "prisilaB", "parcijalniAD", "slobodna"];
  const models71 = useMemo(
    () =>
      variants71.map((v) =>
        solve71Variant(data71.points, data71.obs, v, datumSigmaMm, VJEZBA_7_1_RAW.sDhMmPerKm)
      ),
    [data71, datumSigmaMm]
  );

  const elims71 = useMemo(() => {
    const out: Record<string, ReturnType<typeof runIterativeOutlierElimination>> = {};
    for (const m of models71) {
      const mKey = `71_${m.key}`;
      out[m.key] = runIterativeOutlierElimination({
        baseCore: m,
        isFullQ: false,
        manualRemoveIndices: (manualRem[mKey]?.length ?? 0) > 0 ? manualRem[mKey] : undefined,
      });
    }
    return out;
  }, [models71, manualRem]);

  // === 7-2 computations ===
  const data72 = useMemo(() => transform72(kValue, t72), [kValue, t72]);
  const variants72: Net2DVariantKey[] = ["tezine14", "prisila12", "parcijalni12", "slobodna"];
  const models72 = useMemo(
    () =>
      variants72.map((v) =>
        solve72Variant(data72.points, data72.dists, data72.angles, v, useQuadDist)
      ),
    [data72, useQuadDist]
  );

  const elims72 = useMemo(() => {
    const out: Record<string, ReturnType<typeof runIterativeOutlierElimination>> = {};
    for (const m of models72) {
      const mKey = `72_${m.key}`;
      const fixedIds = m.key === "prisila12" ? [1, 2] : [];
      out[m.key] = runIterativeOutlierElimination({
        baseCore: m,
        isFullQ: false,
        ellipseConfig: {
          points: data72.points.map((p) => ({
            id: p.id,
            name: String(p.id),
            x: p.x,
            y: p.y,
            status: fixedIds.includes(p.id) ? "data" : "približna",
          })),
          fixedIds,
          datumMode: m.datumMode,
        },
        manualRemoveIndices: (manualRem[mKey]?.length ?? 0) > 0 ? manualRem[mKey] : undefined,
      });
    }
    return out;
  }, [models72, data72.points, manualRem]);

  useEffect(() => {
    const fn = () =>
      exportVjezba7ToWord({
        kValue,
        pts71: data71.points,
        obs71: data71.obs,
        models71,
        elims71,
        pts72: data72.points,
        dists72: data72.dists,
        angles72: data72.angles,
        models72,
        elims72,
      });
    onRegisterExport(fn);
    return () => onRegisterExport(null);
  }, [kValue, data71, models71, elims71, data72, models72, elims72, onRegisterExport]);

  const setManual = (key: string, idxs: number[]) =>
    setManualRem((prev) => ({ ...prev, [key]: idxs }));

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="border-b border-[#b4b4b4] pb-2 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-base font-bold text-black">
          {subTab === "7-1"
            ? "Vježba 7 (7-1 1D nivelman)"
            : "Vježba 7 (7-2 2D mreža)"}
        </h1>
      </div>

      {/* Shared k & editable formula bar */}
      <div className="bg-white border border-[#b4b4b4] p-2.5 space-y-2">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 font-semibold text-black">
            <span>k =</span>
            <input
              type="number"
              step="any"
              value={kDraft}
              onChange={(e) => applyK(e.target.value)}
              className="num-tab w-20 px-1.5 py-0.5 border border-[#8c8c8c] bg-[#ffffe1] font-semibold"
            />
          </label>

          {subTab === "7-1" ? (
            <>
              <label className="flex items-center gap-1">
                <span>baza:</span>
                <input
                  type="number"
                  step="any"
                  value={t71.scaleBase}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) setT71({ ...t71, scaleBase: v });
                  }}
                  className="num-tab w-14 px-1 py-0.5 border border-[#8c8c8c]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>djelilac H,Δh:</span>
                <input
                  type="number"
                  step="any"
                  value={t71.divisorH}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v !== 0) setT71({ ...t71, divisorH: v });
                  }}
                  className="num-tab w-16 px-1 py-0.5 border border-[#8c8c8c]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>djelilac D:</span>
                <input
                  type="number"
                  step="any"
                  value={t71.divisorD}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v !== 0) setT71({ ...t71, divisorD: v });
                  }}
                  className="num-tab w-16 px-1 py-0.5 border border-[#8c8c8c]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>s_H(A,D) [mm]:</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.05"
                  value={datumSigmaMm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0.05) setDatumSigmaMm(v);
                  }}
                  className="num-tab w-14 px-1 py-0.5 border border-[#8c8c8c]"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setT71(DEFAULT_TRANSFORM_71);
                  setDatumSigmaMm(1.0);
                }}
                className="px-2 py-0.5 border border-[#8c8c8c] bg-[#f3f3f3] hover:bg-[#e5e5e5] cursor-pointer"
              >
                Vrati zadano
              </button>
              <span className="num-tab ml-auto">
                f_H = <strong>{data71.fH.toFixed(6)}</strong> | f_D ={" "}
                <strong>{data71.fD.toFixed(6)}</strong>
              </span>
            </>
          ) : (
            <>
              <label className="flex items-center gap-1">
                <span>offset x:</span>
                <input
                  type="number"
                  step="any"
                  value={t72.offsetX}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) setT72({ ...t72, offsetX: v });
                  }}
                  className="num-tab w-16 px-1 py-0.5 border border-[#8c8c8c]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>offset y:</span>
                <input
                  type="number"
                  step="any"
                  value={t72.offsetY}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) setT72({ ...t72, offsetY: v });
                  }}
                  className="num-tab w-16 px-1 py-0.5 border border-[#8c8c8c]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>baza:</span>
                <input
                  type="number"
                  step="any"
                  value={t72.scaleBase}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) setT72({ ...t72, scaleBase: v });
                  }}
                  className="num-tab w-12 px-1 py-0.5 border border-[#8c8c8c]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>djelilac:</span>
                <input
                  type="number"
                  step="any"
                  value={t72.divisor}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v !== 0) setT72({ ...t72, divisor: v });
                  }}
                  className="num-tab w-16 px-1 py-0.5 border border-[#8c8c8c]"
                />
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={useQuadDist}
                  onChange={(e) => setUseQuadDist(e.target.checked)}
                />
                <span>s_d = √(a² + b²)</span>
              </label>
              <button
                type="button"
                onClick={() => setT72(DEFAULT_TRANSFORM_72)}
                className="px-2 py-0.5 border border-[#8c8c8c] bg-[#f3f3f3] hover:bg-[#e5e5e5] cursor-pointer"
              >
                Vrati zadano
              </button>
              <span className="num-tab ml-auto">
                f_k = <strong>{data72.fk.toFixed(6)}</strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* ======================== TAB 7-1 ======================== */}
      {subTab === "7-1" && (
        <div className="space-y-5">
          {/* Side-by-side raw vs transformed inputs */}
          <div className="border border-[#b4b4b4] overflow-x-auto scroll-clean">
            <div className="grid grid-cols-2 min-w-[780px] divide-x divide-[#b4b4b4]">
              <div className="p-2.5 space-y-2.5">
                <div className="text-xs font-bold border-b border-[#b4b4b4] pb-1">
                  Izvorna mjerenja (7-1)
                </div>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Tačka</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">H [m]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VJEZBA_7_1_RAW.points.map((p) => (
                      <tr key={p.id}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 font-semibold">{p.id}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{p.h.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Od</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Do</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">Δh [m]</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">D [km]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VJEZBA_7_1_RAW.obs.map((o, i) => (
                      <tr key={i}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{o.from}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{o.to}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{o.dh.toFixed(3)}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{o.dKm.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-2.5 space-y-2.5">
                <div className="text-xs font-bold border-b border-[#b4b4b4] pb-1">
                  Sračunato (k = {kValue})
                </div>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Tačka</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">H′ [m]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data71.points.map((p) => (
                      <tr key={p.id}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 font-semibold">{p.id}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab font-semibold">{p.h.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Od</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Do</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">Δh′ [m]</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">D′ [km]</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">σ [mm]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data71.obs.map((o, i) => (
                      <tr key={i}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{o.from}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{o.to}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab font-semibold">{o.dh.toFixed(3)}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab font-semibold">{o.dKm.toFixed(2)}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{(2 * Math.sqrt(o.dKm)).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Loop closure control */}
          <div className="border border-[#b4b4b4] overflow-x-auto">
            <div className="px-2.5 py-1.5 bg-[#f3f3f3] border-b border-[#b4b4b4] text-xs font-bold">
              Zatvaranje nivelmanskih petlji (s_Δh = 2.0 mm/km)
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#f9f9f9]">
                  <th className="border border-[#b4b4b4] px-2 py-1 text-left">Petlja</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">ΣΔh [mm]</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">σ_z [mm]</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">2.5·σ_z [mm]</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {models71[1].loops.map((l) => (
                  <tr key={l.label}>
                    <td className="border border-[#d0d0d0] px-2 py-1 font-semibold">{l.label}</td>
                    <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{l.sumDhMm.toFixed(1)}</td>
                    <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{l.sigmaMm.toFixed(2)}</td>
                    <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{l.limitMm.toFixed(2)}</td>
                    <td className="border border-[#d0d0d0] px-2 py-1 font-semibold">{l.passed ? "OK" : "PREKO"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Comparison table of all 4 models */}
          <div className="border border-[#b4b4b4] overflow-x-auto">
            <div className="px-2.5 py-1.5 bg-[#f3f3f3] border-b border-[#b4b4b4] text-xs font-bold">
              Poređenje svih modela (7-1)
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#f9f9f9]">
                  <th className="border border-[#b4b4b4] px-2 py-1 text-left">Varijanta</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">n</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">u</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">f</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">vᵀPv</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">s₀</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">tr(Qₓ)</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">tr_AD(Qₓ)</th>
                  {["A", "B", "C", "D", "E"].map((id) => (
                    <th key={id} className="border border-[#b4b4b4] px-2 py-1 text-right">Ĥ_{id} [m]</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const traces = models71.map((m) => computeTraceInfo(m.Qx, m.colLabels, ["H_A", "H_D"]));
                  const minAll = Math.min(...traces.map((t) => t.total));
                  const minAD = Math.min(...traces.map((t) => t.subsetTotal));
                  return models71.map((m, idx) => {
                    const t = traces[idx];
                    const isMinAll = Math.abs(t.total - minAll) < 1e-12;
                    const isMinAD = Math.abs(t.subsetTotal - minAD) < 1e-12;
                    return (
                      <tr key={m.key}>
                        <td className="border border-[#d0d0d0] px-2 py-1 font-semibold">{m.title}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.n}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.u}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.f}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.vTPv.toFixed(4)}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab font-semibold">{m.s0.toFixed(3)}</td>
                        <td className={`border border-[#d0d0d0] px-2 py-1 text-right num-tab ${isMinAll ? "font-bold underline" : ""}`}>
                          {t.total.toExponential(4)}
                        </td>
                        <td className={`border border-[#d0d0d0] px-2 py-1 text-right num-tab ${isMinAD ? "font-bold underline" : ""}`}>
                          {t.subsetTotal.toExponential(4)}
                        </td>
                        {m.hHat.map((h) => (
                          <td key={h.id} className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">
                            {h.hHat.toFixed(4)}
                          </td>
                        ))}
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>

          {/* Detailed matrices for each of the 4 models */}
          {models71.map((m) => {
            const det = computeDeterministicChecks(m);
            const out = computeOutlierTests(m, false);
            const diagQ = m.Q.map((r, i) => [r[i]]);
            const diagP = m.P.map((r, i) => [r[i]]);
            const mKey = `71_${m.key}`;
            return (
              <div key={m.key} className="space-y-3 pt-3 border-t-2 border-black">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-sm font-bold text-black">{m.title}</h2>
                  <span className="num-tab text-xs">
                    {m.datumDesc} | n={m.n}, u={m.u}, d={m.d}, f={m.f}, s₀={m.s0.toFixed(3)}
                  </span>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-[1fr_auto_auto_auto] gap-2.5 items-start">
                  <MatrixBlock title="Matrica koeficijenata — A" symbol="A" latexFormula="\mathbf{v} = \mathbf{A}\boldsymbol{\delta} + \mathbf{w}" formula="v = Aδ + w" matrix={m.A} rowLabels={m.obsLabels} colLabels={m.colLabels} decimals={0} compact />
                  <MatrixBlock title="Slobodni članovi — w" symbol="w" latexFormula="\mathbf{w} = f(\mathbf{H}^0) - \Delta\mathbf{h}" formula="w" matrix={m.w} rowLabels={m.obsLabels} colLabels={["w [m]"]} decimals={4} compact />
                  <MatrixBlock title="diag(Q)" symbol="\mathrm{diag}(Q)" latexFormula="q_i = \sigma_i^2" formula="qᵢ" matrix={diagQ} rowLabels={m.obsLabels} colLabels={["qᵢ"]} alwaysSci compact />
                  <MatrixBlock title="diag(P)" symbol="\mathrm{diag}(P)" latexFormula="p_i = 1/\sigma_i^2" formula="pᵢ" matrix={diagP} rowLabels={m.obsLabels} colLabels={["pᵢ"]} decimals={1} compact />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-2.5 items-start">
                  <MatrixBlock title="Normalna matrica — N" symbol="N" latexFormula="\mathbf{N} = \mathbf{A}^T\mathbf{P}\mathbf{A}" formula="N = AᵀPA" matrix={m.N} rowLabels={m.colLabels} colLabels={m.colLabels} decimals={1} highlightDiag compact />
                  <MatrixBlock title="Vektor — u" symbol="u" latexFormula="\mathbf{u} = \mathbf{A}^T\mathbf{P}\mathbf{w}" formula="u = AᵀPw" matrix={m.uVec} rowLabels={m.colLabels} colLabels={["u"]} decimals={2} compact />
                </div>

                {m.datumMode === "slobodna" && m.G && m.M && m.Minv && (
                  <div className="space-y-1.5">
                    {m.key === "parcijalniAD" && (
                      <div className="text-[11px] border border-[#b4b4b4] bg-[#f9f9f9] px-2 py-1">
                        Parcijalni trag (A, D): sve kolone ostaju u <b>A</b> (u = 5, d = 1); u matrici <b>G</b> nule su na B, C, E.
                      </div>
                    )}
                    <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr_1fr] gap-2.5 items-start">
                      <MatrixBlock title="Matrica datuma — G" symbol="G" latexFormula="\mathbf{G}^T\boldsymbol{\delta}=\mathbf{0}" formula="Gᵀδ=0" matrix={m.G} rowLabels={m.colLabels} colLabels={m.gLabels} decimals={4} compact />
                      <MatrixBlock title="Proširena matrica — M" symbol="M" latexFormula="\mathbf{M}=\mathbf{N}+\mathbf{G}\mathbf{G}^T" formula="M=N+GGᵀ" matrix={m.M} rowLabels={m.colLabels} colLabels={m.colLabels} alwaysSci highlightDiag compact />
                      <MatrixBlock title="Inverzna — M⁻¹" symbol="M^{-1}" latexFormula="\mathbf{M}^{-1}" formula="M⁻¹" matrix={m.Minv} rowLabels={m.colLabels} colLabels={m.colLabels} alwaysSci highlightDiag compact />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_auto_auto] gap-2.5 items-start">
                  <MatrixBlock
                    title="Matrica kofaktora — Qₓ"
                    symbol="Q_x"
                    latexFormula={m.datumMode === "prisila" ? "\\mathbf{Q}_x = \\mathbf{N}^{-1}" : "\\mathbf{Q}_x = \\mathbf{M}^{-1}\\mathbf{N}\\mathbf{M}^{-1}"}
                    formula="Qₓ"
                    matrix={m.Qx}
                    rowLabels={m.colLabels}
                    colLabels={m.colLabels}
                    alwaysSci
                    highlightDiag
                    compact
                  />
                  <MatrixBlock title="Priraštaji — δ" symbol="\delta" latexFormula="\boldsymbol{\delta}=-\mathbf{Q}_x\mathbf{u}" formula="δ" matrix={m.delta} rowLabels={m.colLabels} colLabels={["δ [m]"]} decimals={5} compact />
                  <MatrixBlock title="Std. dev. — s_δ" symbol="s_\delta" latexFormula="s_{\delta_i}=s_0\sqrt{q_{x,ii}}" formula="s_δ" matrix={m.sDelta} rowLabels={m.colLabels} colLabels={["s_δ [m]"]} decimals={5} compact />
                  <MatrixBlock title="Popravke — v" symbol="v" latexFormula="\mathbf{v}=\mathbf{A}\boldsymbol{\delta}+\mathbf{w}" formula="v" matrix={m.v} rowLabels={m.obsLabels} colLabels={["v [m]"]} decimals={4} compact />
                </div>

                {(() => {
                  const tr = computeTraceInfo(m.Qx, m.colLabels, ["H_A", "H_D"]);
                  return (
                    <div className="border border-[#b4b4b4] bg-white px-2.5 py-1.5 text-[11px] space-y-0.5 num-tab overflow-x-auto">
                      <div>
                        <LatexMath tex="\operatorname{tr}(\mathbf{Q}_x) = \sum q_{ii}" />
                        <span className="ml-2">
                          = {tr.totalTerms.map((t) => `${t.value.toExponential(3)} (${t.label})`).join(" + ")} = <b>{tr.total.toExponential(4)}</b>
                        </span>
                      </div>
                      {tr.subsetTerms.length > 0 && (
                        <div>
                          <LatexMath tex="\operatorname{tr}_{A,D}(\mathbf{Q}_x) = q_{H_A} + q_{H_D}" />
                          <span className="ml-2">
                            = {tr.subsetTerms.map((t) => t.value.toExponential(3)).join(" + ")} = <b>{tr.subsetTotal.toExponential(4)}</b>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5 items-start">
                  <DeterministicChecksPanel title={m.title} report={det} />
                  <BaardaPopePanel title={m.title} report={out} />
                </div>
                <AfterEliminationPanel
                  title={m.title}
                  baseCore={m}
                  report={elims71[m.key]}
                  suffix=""
                  manualRemoved={manualRem[mKey] ?? []}
                  onChangeManualRemoved={(idxs) => setManual(mKey, idxs)}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* ======================== TAB 7-2 ======================== */}
      {subTab === "7-2" && (
        <div className="space-y-5">
          {/* Side-by-side raw vs transformed inputs */}
          <div className="border border-[#b4b4b4] overflow-x-auto scroll-clean">
            <div className="grid grid-cols-2 min-w-[820px] divide-x divide-[#b4b4b4]">
              <div className="p-2.5 space-y-2.5">
                <div className="text-xs font-bold border-b border-[#b4b4b4] pb-1">
                  Izvorna mjerenja (7-2)
                </div>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Tačka</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">y [m]</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">x [m]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VJEZBA_7_2_RAW.points.map((p) => (
                      <tr key={p.id}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 font-semibold">{p.id}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{p.y.toFixed(3)}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{p.x.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Od</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Do</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">D [m]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VJEZBA_7_2_RAW.dists.map((d, i) => (
                      <tr key={i}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{d.from}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{d.to}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{d.d.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">St.</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Lijevo</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Desno</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">Ugao (s_u=5″)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VJEZBA_7_2_RAW.angles.map((a, i) => (
                      <tr key={i}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{a.station}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{a.left}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{a.right}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{degToDms(a.deg, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-2.5 space-y-2.5">
                <div className="text-xs font-bold border-b border-[#b4b4b4] pb-1">
                  Sračunato (k = {kValue})
                </div>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Tačka</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">y′ [m]</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">x′ [m]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data72.points.map((p) => (
                      <tr key={p.id}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 font-semibold">{p.id}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab font-semibold">{p.y.toFixed(3)}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab font-semibold">{p.x.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Od</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Do</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">D′ [m]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data72.dists.map((d, i) => (
                      <tr key={i}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{d.from}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{d.to}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab font-semibold">{d.d.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f3f3]">
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">St.</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Lijevo</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Desno</th>
                      <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">Ugao (nepromij.)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data72.angles.map((a, i) => (
                      <tr key={i}>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{a.station}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{a.left}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5">{a.right}</td>
                        <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{degToDms(a.deg, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Comparison of all 4 2D models */}
          <div className="border border-[#b4b4b4] overflow-x-auto">
            <div className="px-2.5 py-1.5 bg-[#f3f3f3] border-b border-[#b4b4b4] text-xs font-bold">
              Poređenje svih modela (7-2)
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#f9f9f9]">
                  <th className="border border-[#b4b4b4] px-2 py-1 text-left">Varijanta</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">n</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">u</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">d</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">f</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">vᵀPv</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">s₀</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">tr(Qₓ)</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">tr_1,2(Qₓ)</th>
                  <th className="border border-[#b4b4b4] px-2 py-1 text-right">Σrᵢ</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const traces = models72.map((m) => computeTraceInfo(m.Qx, m.colLabels, ["x1", "y1", "x2", "y2"]));
                  const minAll = Math.min(...traces.map((t) => t.total));
                  const nonZero12 = traces.filter((t) => t.subsetTerms.length > 0).map((t) => t.subsetTotal);
                  const min12 = nonZero12.length ? Math.min(...nonZero12) : 0;
                  return models72.map((m, idx) => {
                    const t = traces[idx];
                    const isMinAll = Math.abs(t.total - minAll) < 1e-12;
                    const isMin12 = t.subsetTerms.length > 0 && Math.abs(t.subsetTotal - min12) < 1e-12;
                    return (
                      <tr key={m.key}>
                        <td className="border border-[#d0d0d0] px-2 py-1 font-semibold">{m.title}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.n}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.u}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.d}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.f}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.vTPv.toFixed(4)}</td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab font-semibold">{m.s0.toFixed(3)}</td>
                        <td className={`border border-[#d0d0d0] px-2 py-1 text-right num-tab ${isMinAll ? "font-bold underline" : ""}`}>
                          {t.total.toExponential(4)}
                        </td>
                        <td className={`border border-[#d0d0d0] px-2 py-1 text-right num-tab ${isMin12 ? "font-bold underline" : ""}`}>
                          {t.subsetTerms.length > 0 ? t.subsetTotal.toExponential(4) : "0 (fiksne)"}
                        </td>
                        <td className="border border-[#d0d0d0] px-2 py-1 text-right num-tab">{m.sumR.toFixed(3)}</td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>

          {/* All 4 2D models with matrices */}
          {models72.map((m) => {
            const det = computeDeterministicChecks(m);
            const out = computeOutlierTests(m, false);
            const fixedIds = m.key === "prisila12" ? [1, 2] : [];
            const ell = computeErrorEllipses({
              points: data72.points.map((p) => ({
                id: p.id,
                name: String(p.id),
                x: p.x,
                y: p.y,
                status: fixedIds.includes(p.id) ? "data" : "približna",
              })),
              colLabels: m.colLabels,
              Qx: m.Qx,
              s0: m.s0,
              fixedIds,
              datumMode: m.datumMode,
            });
            const diagQ = m.Q.map((r, i) => [r[i]]);
            const diagP = m.P.map((r, i) => [r[i]]);
            const mKey = `72_${m.key}`;
            return (
              <div key={m.key} className="space-y-3 pt-3 border-t-2 border-black">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-sm font-bold text-black">{m.title}</h2>
                  <span className="num-tab text-xs">
                    {m.datumDesc} | n={m.n}, u={m.u}, d={m.d}, f={m.f}, s₀={m.s0.toFixed(3)}
                  </span>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-[1fr_auto_auto] gap-2.5 items-start">
                  <MatrixBlock title="Matrica koeficijenata — A" symbol="A" latexFormula="\mathbf{v} = \mathbf{A}\boldsymbol{\delta} + \mathbf{w}" formula="v = Aδ + w" matrix={m.A} rowLabels={m.obsLabels} colLabels={m.colLabels} decimals={3} compact />
                  <MatrixBlock
                    title="Slobodni članovi — w"
                    symbol="w"
                    latexFormula="\mathbf{w} = f(\mathbf{x}^0) - \mathbf{l}"
                    formula="w"
                    matrix={m.w}
                    rowLabels={m.obsLabels}
                    colLabels={["w"]}
                    cellFormatter={(v, r) => (m.obsUnits[r] === '"' ? `${v.toFixed(2)}"` : `${v.toFixed(4)}m`)}
                    compact
                  />
                  <div className="space-y-2">
                    <MatrixBlock title="diag(Q)" symbol="\mathrm{diag}(Q)" latexFormula="q_i=\sigma_i^2" formula="qᵢ" matrix={diagQ} rowLabels={m.obsLabels} colLabels={["qᵢ"]} alwaysSci compact />
                    <MatrixBlock title="diag(P)" symbol="\mathrm{diag}(P)" latexFormula="p_i=1/\sigma_i^2" formula="pᵢ" matrix={diagP} rowLabels={m.obsLabels} colLabels={["pᵢ"]} alwaysSci compact />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-2.5 items-start">
                  <MatrixBlock title="Normalna matrica — N" symbol="N" latexFormula="\mathbf{N}=\mathbf{A}^T\mathbf{P}\mathbf{A}" formula="N=AᵀPA" matrix={m.N} rowLabels={m.colLabels} colLabels={m.colLabels} alwaysSci highlightDiag compact />
                  <MatrixBlock title="Vektor — u" symbol="u" latexFormula="\mathbf{u}=\mathbf{A}^T\mathbf{P}\mathbf{w}" formula="u=AᵀPw" matrix={m.uVec} rowLabels={m.colLabels} colLabels={["u"]} alwaysSci compact />
                </div>

                {m.datumMode === "slobodna" && m.G && m.M && m.Minv && (
                  <div className="space-y-2">
                    {m.key === "parcijalni12" && (
                      <div className="text-[11px] border border-[#b4b4b4] bg-[#f9f9f9] px-2 py-1">
                        Parcijalni trag (1, 2): sve kolone ostaju u <b>A</b> (u = 8, d = 3); u matrici <b>G</b> nule su na tačkama 3 i 4.
                      </div>
                    )}
                    <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-2.5 items-start">
                      <MatrixBlock title="Matrica datuma — G" symbol="G" latexFormula="\mathbf{G}^T\boldsymbol{\delta}=\mathbf{0}" formula="Gᵀδ=0" matrix={m.G} rowLabels={m.colLabels} colLabels={m.gLabels} decimals={3} compact />
                      <MatrixBlock title="Proširena matrica — M" symbol="M" latexFormula="\mathbf{M}=\mathbf{N}+\mathbf{G}\mathbf{G}^T" formula="M=N+GGᵀ" matrix={m.M} rowLabels={m.colLabels} colLabels={m.colLabels} alwaysSci highlightDiag compact />
                    </div>
                    <MatrixBlock title="Inverzna — M⁻¹" symbol="M^{-1}" latexFormula="\mathbf{M}^{-1}" formula="M⁻¹" matrix={m.Minv} rowLabels={m.colLabels} colLabels={m.colLabels} alwaysSci highlightDiag compact />
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_auto_auto] gap-2.5 items-start">
                  <MatrixBlock
                    title="Matrica kofaktora — Qₓ"
                    symbol="Q_x"
                    latexFormula={m.datumMode === "prisila" ? "\\mathbf{Q}_x=\\mathbf{N}^{-1}" : "\\mathbf{Q}_x=\\mathbf{M}^{-1}\\mathbf{N}\\mathbf{M}^{-1}"}
                    formula="Qₓ"
                    matrix={m.Qx}
                    rowLabels={m.colLabels}
                    colLabels={m.colLabels}
                    alwaysSci
                    highlightDiag
                    compact
                  />
                  <MatrixBlock title="Priraštaji — δ" symbol="\delta" latexFormula="\boldsymbol{\delta}=-\mathbf{Q}_x\mathbf{u}" formula="δ" matrix={m.delta} rowLabels={m.colLabels} colLabels={["δ [m]"]} decimals={5} compact />
                  <MatrixBlock title="Std. dev. — s_δ" symbol="s_\delta" latexFormula="s_{\delta_i}=s_0\sqrt{q_{x,ii}}" formula="s_δ" matrix={m.sDelta} rowLabels={m.colLabels} colLabels={["s_δ [m]"]} decimals={5} compact />
                  <MatrixBlock
                    title="Popravke — v"
                    symbol="v"
                    latexFormula="\mathbf{v}=\mathbf{A}\boldsymbol{\delta}+\mathbf{w}"
                    formula="v"
                    matrix={m.v}
                    rowLabels={m.obsLabels}
                    colLabels={["v"]}
                    cellFormatter={(val, r) => (m.obsUnits[r] === '"' ? `${val.toFixed(2)}"` : `${val.toFixed(4)}m`)}
                    compact
                  />
                </div>

                {(() => {
                  const tr = computeTraceInfo(m.Qx, m.colLabels, ["x1", "y1", "x2", "y2"]);
                  return (
                    <div className="border border-[#b4b4b4] bg-white px-2.5 py-1.5 text-[11px] space-y-0.5 num-tab overflow-x-auto">
                      <div>
                        <LatexMath tex="\operatorname{tr}(\mathbf{Q}_x) = \sum q_{ii}" />
                        <span className="ml-2">
                          = {tr.totalTerms.map((t) => `${t.value.toExponential(3)} (${t.label})`).join(" + ")} = <b>{tr.total.toExponential(4)}</b>
                        </span>
                      </div>
                      {tr.subsetTerms.length > 0 && (
                        <div>
                          <LatexMath tex="\operatorname{tr}_{1,2}(\mathbf{Q}_x) = q_{x_1}+q_{y_1}+q_{x_2}+q_{y_2}" />
                          <span className="ml-2">
                            = {tr.subsetTerms.map((t) => t.value.toExponential(3)).join(" + ")} = <b>{tr.subsetTotal.toExponential(4)}</b>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Adjusted coordinates */}
                <div className="border border-[#b4b4b4] overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f3f3f3]">
                        <th className="border border-[#b4b4b4] px-2 py-0.5 text-left">Tačka</th>
                        <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">δx [mm]</th>
                        <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">δy [mm]</th>
                        <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">s_x [mm]</th>
                        <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">s_y [mm]</th>
                        <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">X̂ [m]</th>
                        <th className="border border-[#b4b4b4] px-2 py-0.5 text-right">Ŷ [m]</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.coords.map((c) => (
                        <tr key={c.id}>
                          <td className="border border-[#d0d0d0] px-2 py-0.5 font-semibold">{c.id}</td>
                          <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{c.dxMm.toFixed(2)}</td>
                          <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{c.dyMm.toFixed(2)}</td>
                          <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{c.sxMm.toFixed(2)}</td>
                          <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{c.syMm.toFixed(2)}</td>
                          <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{c.xHat.toFixed(4)}</td>
                          <td className="border border-[#d0d0d0] px-2 py-0.5 text-right num-tab">{c.yHat.toFixed(4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5 items-start">
                  <DeterministicChecksPanel title={m.title} report={det} />
                  <BaardaPopePanel title={m.title} report={out} />
                </div>
                <ErrorEllipsesPanel
                  title={m.title}
                  report={ell}
                  allPoints={data72.points.map((p) => ({
                    id: p.id,
                    name: String(p.id),
                    x: p.x,
                    y: p.y,
                    status: fixedIds.includes(p.id) ? "data" : "približna",
                  }))}
                  datumMode={m.datumMode}
                />
                <AfterEliminationPanel
                  title={m.title}
                  baseCore={m}
                  report={elims72[m.key]}
                  suffix=""
                  allPoints={data72.points.map((p) => ({
                    id: p.id,
                    name: String(p.id),
                    x: p.x,
                    y: p.y,
                    status: fixedIds.includes(p.id) ? "data" : "približna",
                  }))}
                  manualRemoved={manualRem[mKey] ?? []}
                  onChangeManualRemoved={(idxs) => setManual(mKey, idxs)}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
