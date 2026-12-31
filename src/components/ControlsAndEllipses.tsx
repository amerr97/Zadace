import React from "react";
import {
  DeterministicReport,
  ErrorEllipseReport,
  OutlierReport,
} from "../geodesy/statistics";

export const DeterministicChecksPanel: React.FC<{
  title: string;
  report: DeterministicReport;
}> = ({ title, report }) => {
  const { rows, chi2, loops } = report;
  return (
    <div className="space-y-5">
      {/* Deterministic numerical checks */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <h3 className="text-sm font-semibold text-slate-900">
            Determinističke kontrole i globalni χ² test — {title}
          </h3>
          <div className="math-formula mt-1 text-[13px] text-slate-700">
            Aᵀ·P·v = 0, &nbsp; vᵀ·P·v = wᵀ·P·v = wᵀ·P·w + uᵀ·δ, &nbsp; Σrᵢ = tr(P·Q_vv) = f, &nbsp; T = vᵀPv / σ₀² ∼ χ²(f)
          </div>
        </div>
        <div className="overflow-x-auto scroll-clean">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3 text-left font-medium">Kontrola</th>
                <th className="py-2 px-3 text-left font-medium">Formula</th>
                <th className="py-2 px-3 text-right font-medium">Sračunata vrijednost</th>
                <th className="py-2 px-3 text-right font-medium">Kriterij</th>
                <th className="py-2 px-3 text-center font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.name} className="hover:bg-blue-50/40">
                  <td className="py-2 px-3 font-medium text-slate-900">{r.name}</td>
                  <td className="py-2 px-3 math-formula text-slate-700">{r.formula}</td>
                  <td className="py-2 px-3 text-right num-tab text-slate-800">{r.value}</td>
                  <td className="py-2 px-3 text-right num-tab text-slate-500">{r.expected}</td>
                  <td className="py-2 px-3 text-center font-semibold">
                    <span className={r.passed ? "text-emerald-700" : "text-amber-700"}>
                      {r.passed ? "OK" : "PROVJERI"}
                    </span>
                  </td>
                </tr>
              ))}
              {/* Global chi-square 95% */}
              <tr className="bg-slate-50/60 hover:bg-blue-50/40">
                <td className="py-2 px-3 font-semibold text-slate-900">
                  Globalni χ² test (α = 0.05)
                </td>
                <td className="py-2 px-3 math-formula text-slate-700">
                  χ²(0.025, {chi2.df}) ≤ vᵀPv ≤ χ²(0.975, {chi2.df})
                </td>
                <td className="py-2 px-3 text-right num-tab text-slate-900">
                  {chi2.vTPv.toFixed(4)} ∈ [{chi2.chi2Low95.toFixed(2)}, {chi2.chi2High95.toFixed(2)}]
                </td>
                <td className="py-2 px-3 text-right num-tab text-slate-500">
                  s₀ = {chi2.s0.toFixed(3)}
                </td>
                <td className="py-2 px-3 text-center font-semibold">
                  <span className={chi2.pass95 ? "text-emerald-700" : "text-amber-700"}>
                    {chi2.pass95 ? "Prihvaća H₀" : "Odbacuje H₀"}
                  </span>
                </td>
              </tr>
              {/* Global chi-square 99% */}
              <tr className="bg-slate-50/60 hover:bg-blue-50/40">
                <td className="py-2 px-3 font-semibold text-slate-900">
                  Globalni χ² test (α = 0.01)
                </td>
                <td className="py-2 px-3 math-formula text-slate-700">
                  χ²(0.005, {chi2.df}) ≤ vᵀPv ≤ χ²(0.995, {chi2.df})
                </td>
                <td className="py-2 px-3 text-right num-tab text-slate-900">
                  {chi2.vTPv.toFixed(4)} ∈ [{chi2.chi2Low99.toFixed(2)}, {chi2.chi2High99.toFixed(2)}]
                </td>
                <td className="py-2 px-3 text-right num-tab text-slate-500">
                  f = {chi2.df}
                </td>
                <td className="py-2 px-3 text-center font-semibold">
                  <span className={chi2.pass99 ? "text-emerald-700" : "text-amber-700"}>
                    {chi2.pass99 ? "Prihvaća H₀" : "Odbacuje H₀"}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Leveling loop closures */}
      {loops.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h3 className="text-sm font-semibold text-slate-900">
              Deterministička kontrola zatvaranja nivelmanskih figura (petlje)
            </h3>
            <div className="math-formula mt-1 text-[13px] text-slate-700">
              Uslov zatvaranja: ΣΔh = 0, &nbsp; f_z = ΣΔh [mm], &nbsp; σ_z = √(Σσᵢ²), &nbsp; |f_z| ≤ 2.5 · σ_z
            </div>
          </div>
          <div className="overflow-x-auto scroll-clean">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-3 text-left font-medium">Nivelmanska petlja</th>
                  <th className="py-2 px-3 text-right font-medium">ΣΔh [m]</th>
                  <th className="py-2 px-3 text-right font-medium">Odstupanje f_z [mm]</th>
                  <th className="py-2 px-3 text-right font-medium">σ_z [mm]</th>
                  <th className="py-2 px-3 text-right font-medium">Dozvoljeno (2.5σ_z) [mm]</th>
                  <th className="py-2 px-3 text-center font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loops.map((l) => (
                  <tr key={l.label} className="hover:bg-blue-50/40">
                    <td className="py-1.5 px-3 font-medium text-slate-900 num-tab">{l.label}</td>
                    <td className="py-1.5 px-3 text-right num-tab">{l.sumDh.toFixed(4)}</td>
                    <td className="py-1.5 px-3 text-right num-tab font-semibold text-blue-900">
                      {l.closureMm >= 0 ? "+" : ""}
                      {l.closureMm.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-3 text-right num-tab text-slate-600">{l.sigmaMm.toFixed(1)}</td>
                    <td className="py-1.5 px-3 text-right num-tab text-slate-600">±{l.limitMm.toFixed(1)}</td>
                    <td className="py-1.5 px-3 text-center font-semibold">
                      <span className={l.passed ? "text-emerald-700" : "text-amber-700"}>
                        {l.passed ? "OK" : "PREKO"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const BaardaPopePanel: React.FC<{
  title: string;
  report: OutlierReport;
}> = ({ title, report }) => (
  <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
    <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">
          Statističke kontrole grubih grešaka: Baarda i Pope — {title}
        </h3>
        <div className="num-tab text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
          <span>
            Baarda sumnjivih:{" "}
            <strong className={report.baardaSuspects > 0 ? "text-amber-700" : "text-emerald-700"}>
              {report.baardaSuspects}
            </strong>
          </span>
          <span>
            Pope sumnjivih:{" "}
            <strong className={report.popeSuspects > 0 ? "text-amber-700" : "text-emerald-700"}>
              {report.popeSuspects}
            </strong>
          </span>
        </div>
      </div>
      <div className="math-formula mt-1.5 text-[12.5px] text-slate-700 space-y-0.5">
        <div>
          <strong>Baarda (Data Snooping, apriorno σ₀ = 1):</strong>{" "}
          {report.isFullQ
            ? "wᵢ = |(Pv)ᵢ| / (σ₀ · √((PQ_vvP)ᵢᵢ))"
            : "wᵢ = |vᵢ| / (σ₀ · √q_vv,ᵢᵢ)"}
          , &nbsp; α₀ = {report.baardaAlpha0}, &nbsp; <strong>w_krit = {report.baardaCrit.toFixed(2)}</strong>, &nbsp;
          MDB: ∇₀lᵢ = (δ₀ · σ₀) / √(pᵢ · rᵢ) uz δ₀ = {report.baardaDelta0} (β = 0.20)
        </div>
        <div>
          <strong>Pope τ-test (aposteriorno s₀ = {report.s0.toFixed(3)}):</strong>{" "}
          {report.isFullQ
            ? "τᵢ = |(Pv)ᵢ| / (s₀ · √((PQ_vvP)ᵢᵢ))"
            : "τᵢ = |vᵢ| / (s₀ · √q_vv,ᵢᵢ)"}
          , &nbsp; α = {report.popeFamilyAlpha}, &nbsp; Šidak α₀ = {report.popeAlpha0.toExponential(2)}, &nbsp;
          t({report.f - 1}) = {report.popeTCrit.toFixed(3)}, &nbsp;
          <strong>τ_krit = {report.popeTauCrit.toFixed(3)}</strong>
        </div>
      </div>
    </div>

    <div className="overflow-x-auto scroll-clean">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-2 px-3 text-left font-medium">Br.</th>
            <th className="py-2 px-3 text-left font-medium">Mjerenje</th>
            <th className="py-2 px-3 text-right font-medium">v</th>
            <th className="py-2 px-3 text-right font-medium">rᵢ</th>
            <th className="py-2 px-3 text-right font-medium">Baarda wᵢ</th>
            <th className="py-2 px-3 text-right font-medium">MDB (∇₀lᵢ)</th>
            <th className="py-2 px-3 text-center font-medium">Baarda</th>
            <th className="py-2 px-3 text-right font-medium">Pope τᵢ</th>
            <th className="py-2 px-3 text-center font-medium">Pope</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {report.rows.map((r) => (
            <tr
              key={r.idx}
              className={
                r.baardaFlag || r.popeFlag ? "bg-amber-50/70" : "hover:bg-blue-50/40"
              }
            >
              <td className="py-1.5 px-3 num-tab text-slate-400">{r.idx}</td>
              <td className="py-1.5 px-3 font-medium text-slate-900 whitespace-nowrap">{r.label}</td>
              <td className="py-1.5 px-3 text-right num-tab">
                {r.unit === '"' ? `${r.v.toFixed(3)}″` : `${r.v.toFixed(4)} m`}
              </td>
              <td className="py-1.5 px-3 text-right num-tab text-slate-600">{r.r.toFixed(3)}</td>
              <td
                className={`py-1.5 px-3 text-right num-tab font-semibold ${
                  r.baardaFlag ? "text-amber-800" : "text-slate-800"
                }`}
              >
                {r.baardaW.toFixed(2)}
              </td>
              <td className="py-1.5 px-3 text-right num-tab text-slate-600">
                {r.unit === '"' ? `${r.mdb.toFixed(2)}″` : `${r.mdb.toFixed(4)} m`}
              </td>
              <td className="py-1.5 px-3 text-center font-semibold">
                <span className={r.baardaFlag ? "text-amber-800" : "text-emerald-700"}>
                  {r.baardaFlag ? "SUMNJIVO" : "OK"}
                </span>
              </td>
              <td
                className={`py-1.5 px-3 text-right num-tab font-semibold ${
                  r.popeFlag ? "text-amber-800" : "text-slate-800"
                }`}
              >
                {r.popeTau.toFixed(2)}
              </td>
              <td className="py-1.5 px-3 text-center font-semibold">
                <span className={r.popeFlag ? "text-amber-800" : "text-emerald-700"}>
                  {r.popeFlag ? "SUMNJIVO" : "OK"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export const ErrorEllipsesPanel: React.FC<{
  title: string;
  report: ErrorEllipseReport;
  allPoints?: { id: number; name: string; x: number; y: number; status: string }[];
  datumMode?: "prisila" | "slobodna";
}> = ({ title, report, allPoints, datumMode = "prisila" }) => {
  // Build SVG sketch of points + exaggerated error ellipses
  const renderSvg = () => {
    if (!allPoints || allPoints.length === 0 || report.absolute.length === 0) return null;
    const width = 620;
    const height = 380;
    const padX = 68;
    const padY = 54;

    const ys = allPoints.map((p) => p.y);
    const xs = allPoints.map((p) => p.x);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const spanY = Math.max(maxY - minY, 1);
    const spanX = Math.max(maxX - minX, 1);
    const scale = Math.min((width - 2 * padX) / spanY, (height - 2 * padY) / spanX);
    const offsetX = padX + (width - 2 * padX - spanY * scale) / 2;
    const offsetY = padY + (height - 2 * padY - spanX * scale) / 2;

    const toSvg = (y: number, x: number) => ({
      sx: offsetX + (y - minY) * scale,
      sy: height - (offsetY + (x - minX) * scale),
    });

    const maxAMm = Math.max(0.1, ...report.absolute.map((e) => e.a95Mm));
    // Visual ellipse radius target ~54 px for largest 95% semi-major axis
    const pxPerMm = 54 / maxAMm;

    return (
      <div className="p-4 border-t border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="text-xs font-semibold text-slate-800">
            Grafički prikaz elipsa grešaka (uveličano radi preglednosti)
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0 border-t-2 border-blue-700 inline-block" />
              Standardna (1σ, 39.4%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0 border-t-2 border-amber-500 border-dashed inline-block" />
              Pouzdanost 95%
            </span>
            <span className="num-tab text-slate-500">
              10 mm ≈ {(10 * pxPerMm).toFixed(0)} px
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[380px] block border border-slate-100 rounded bg-slate-50/40"
        >
          {/* Axes */}
          <text x={width - 14} y={height - 12} textAnchor="end" className="text-[11px] fill-slate-400">
            Y [m] →
          </text>
          <text x={14} y={18} textAnchor="start" className="text-[11px] fill-slate-400">
            ↑ X [m]
          </text>

          {/* Scale bar representing 10 mm error */}
          <g transform="translate(22, 344)">
            <line x1={0} y1={0} x2={Math.max(18, Math.min(120, 10 * pxPerMm))} y2={0} stroke="#0F172A" strokeWidth="2" />
            <line x1={0} y1={-4} x2={0} y2={4} stroke="#0F172A" strokeWidth="1.5" />
            <line
              x1={Math.max(18, Math.min(120, 10 * pxPerMm))}
              y1={-4}
              x2={Math.max(18, Math.min(120, 10 * pxPerMm))}
              y2={4}
              stroke="#0F172A"
              strokeWidth="1.5"
            />
            <text x={0} y={15} className="text-[10px] fill-slate-600 num-tab">
              Mjerilo greške: 10 mm
            </text>
          </g>

          {/* All points */}
          {allPoints.map((pt) => {
            const { sx, sy } = toSvg(pt.y, pt.x);
            const ell = report.absolute.find((e) => e.id === pt.id);
            const isFixed = datumMode === "prisila" && !ell;

            return (
              <g key={pt.id} transform={`translate(${sx}, ${sy})`}>
                {ell && (
                  // SVG rotation angle: geodetic azimuth phi is clockwise from +X (up on screen),
                  // so SVG rx=A along +X (right) rotated by (phi - 90) aligns major axis correctly.
                  <g transform={`rotate(${ell.phiDeg - 90})`}>
                    {/* 95% confidence ellipse */}
                    <ellipse
                      cx={0}
                      cy={0}
                      rx={Math.max(2, ell.a95Mm * pxPerMm)}
                      ry={Math.max(2, ell.b95Mm * pxPerMm)}
                      fill="#F59E0B"
                      fillOpacity="0.06"
                      stroke="#D97706"
                      strokeWidth="1.4"
                      strokeDasharray="5 3"
                    />
                    {/* 1σ standard ellipse */}
                    <ellipse
                      cx={0}
                      cy={0}
                      rx={Math.max(1.5, ell.aMm * pxPerMm)}
                      ry={Math.max(1.5, ell.bMm * pxPerMm)}
                      fill="#1D4ED8"
                      fillOpacity="0.12"
                      stroke="#1D4ED8"
                      strokeWidth="1.8"
                    />
                    {/* Major and minor axes */}
                    <line
                      x1={-ell.aMm * pxPerMm}
                      y1={0}
                      x2={ell.aMm * pxPerMm}
                      y2={0}
                      stroke="#1D4ED8"
                      strokeWidth="1"
                    />
                    <line
                      x1={0}
                      y1={-ell.bMm * pxPerMm}
                      x2={0}
                      y2={ell.bMm * pxPerMm}
                      stroke="#1D4ED8"
                      strokeWidth="0.9"
                      strokeDasharray="2 2"
                    />
                  </g>
                )}

                {isFixed ? (
                  <polygon points="0,-7 6,5 -6,5" fill="#0F172A" />
                ) : (
                  <circle r="3.5" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="1.2" />
                )}

                <text
                  x={10}
                  y={-10}
                  className="text-[11.5px] font-bold fill-slate-900"
                >
                  {pt.name}
                  {ell ? ` (A=${ell.aMm.toFixed(1)}, B=${ell.bMm.toFixed(1)} mm)` : ""}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden print-avoid-break">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <h3 className="text-sm font-semibold text-slate-900">
          Elipse grešaka — {title}
        </h3>
        <div className="math-formula mt-1 text-[12.5px] text-slate-700">
          K = √((q_xx − q_yy)² + 4·q_xy²), &nbsp; A = s₀·√(½(q_xx + q_yy + K)), &nbsp; B = s₀·√(½(q_xx + q_yy − K)), &nbsp;
          tan(2φ) = 2·q_xy / (q_xx − q_yy), &nbsp; s_p = √(s_x² + s_y²), &nbsp; A₉₅ = {report.factor95.toFixed(4)}·A
        </div>
      </div>

      {/* Absolute ellipses table */}
      <div className="overflow-x-auto scroll-clean">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 px-3 text-left font-medium">Tačka</th>
              <th className="py-2 px-2.5 text-right font-medium">q_xx</th>
              <th className="py-2 px-2.5 text-right font-medium">q_yy</th>
              <th className="py-2 px-2.5 text-right font-medium">q_xy</th>
              <th className="py-2 px-2.5 text-right font-medium">s_x [mm]</th>
              <th className="py-2 px-2.5 text-right font-medium">s_y [mm]</th>
              <th className="py-2 px-2.5 text-right font-medium">A [mm]</th>
              <th className="py-2 px-2.5 text-right font-medium">B [mm]</th>
              <th className="py-2 px-2.5 text-right font-medium">φ [°]</th>
              <th className="py-2 px-2.5 text-right font-medium">s_p [mm]</th>
              <th className="py-2 px-2.5 text-right font-medium">A₉₅ [mm]</th>
              <th className="py-2 px-2.5 text-right font-medium">B₉₅ [mm]</th>
              {report.absolute.some((e) => e.sp3dMm !== undefined) && (
                <th className="py-2 px-2.5 text-right font-medium">s_3D [mm]</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.absolute.map((e) => (
              <tr key={e.id} className="hover:bg-blue-50/40">
                <td className="py-1.5 px-3 font-semibold text-slate-900">{e.name}</td>
                <td className="py-1.5 px-2.5 text-right num-tab text-slate-600">{e.qxx.toExponential(2).toUpperCase()}</td>
                <td className="py-1.5 px-2.5 text-right num-tab text-slate-600">{e.qyy.toExponential(2).toUpperCase()}</td>
                <td className="py-1.5 px-2.5 text-right num-tab text-slate-600">{e.qxy.toExponential(2).toUpperCase()}</td>
                <td className="py-1.5 px-2.5 text-right num-tab">{e.sxMm.toFixed(2)}</td>
                <td className="py-1.5 px-2.5 text-right num-tab">{e.syMm.toFixed(2)}</td>
                <td className="py-1.5 px-2.5 text-right num-tab font-semibold text-blue-900">{e.aMm.toFixed(2)}</td>
                <td className="py-1.5 px-2.5 text-right num-tab font-semibold text-blue-900">{e.bMm.toFixed(2)}</td>
                <td className="py-1.5 px-2.5 text-right num-tab">{e.phiDeg.toFixed(1)}°</td>
                <td className="py-1.5 px-2.5 text-right num-tab font-medium">{e.spMm.toFixed(2)}</td>
                <td className="py-1.5 px-2.5 text-right num-tab text-amber-800">{e.a95Mm.toFixed(2)}</td>
                <td className="py-1.5 px-2.5 text-right num-tab text-amber-800">{e.b95Mm.toFixed(2)}</td>
                {report.absolute.some((x) => x.sp3dMm !== undefined) && (
                  <td className="py-1.5 px-2.5 text-right num-tab text-slate-700">
                    {e.sp3dMm !== undefined ? e.sp3dMm.toFixed(2) : "—"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Relative error ellipses */}
      {report.relative.length > 0 && (
        <div className="border-t border-slate-200">
          <div className="px-4 py-2.5 bg-slate-50/50 border-b border-slate-100">
            <h4 className="text-xs font-semibold text-slate-800">
              Relativne elipse grešaka (parovi nepoznatih tačaka)
            </h4>
            <div className="math-formula text-[12px] text-slate-600 mt-0.5">
              Q_Δ = Q_ii + Q_jj − Q_ij − Q_ji
            </div>
          </div>
          <div className="overflow-x-auto scroll-clean">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-3 text-left font-medium">Par</th>
                  <th className="py-2 px-3 text-right font-medium">q_Δxx</th>
                  <th className="py-2 px-3 text-right font-medium">q_Δyy</th>
                  <th className="py-2 px-3 text-right font-medium">q_Δxy</th>
                  <th className="py-2 px-3 text-right font-medium">A [mm]</th>
                  <th className="py-2 px-3 text-right font-medium">B [mm]</th>
                  <th className="py-2 px-3 text-right font-medium">φ [°]</th>
                  <th className="py-2 px-3 text-right font-medium">s_d [mm]</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.relative.map((r) => (
                  <tr key={`${r.from}-${r.to}`} className="hover:bg-blue-50/40">
                    <td className="py-1.5 px-3 font-semibold text-slate-900">
                      {r.from}–{r.to}
                    </td>
                    <td className="py-1.5 px-3 text-right num-tab text-slate-600">{r.qxx.toExponential(2).toUpperCase()}</td>
                    <td className="py-1.5 px-3 text-right num-tab text-slate-600">{r.qyy.toExponential(2).toUpperCase()}</td>
                    <td className="py-1.5 px-3 text-right num-tab text-slate-600">{r.qxy.toExponential(2).toUpperCase()}</td>
                    <td className="py-1.5 px-3 text-right num-tab font-semibold text-blue-900">{r.aMm.toFixed(2)}</td>
                    <td className="py-1.5 px-3 text-right num-tab font-semibold text-blue-900">{r.bMm.toFixed(2)}</td>
                    <td className="py-1.5 px-3 text-right num-tab">{r.phiDeg.toFixed(1)}°</td>
                    <td className="py-1.5 px-3 text-right num-tab font-medium">{r.sdMm.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {renderSvg()}
    </div>
  );
};
