import React from "react";
import { DEFAULT_TRANSFORM_PARAMS, TerrestrialDataset, TransformParams } from "../geodesy/datasets";
import { degToDms } from "../geodesy/matrix";

interface SideBySideVjezba6Props {
  raw: TerrestrialDataset;
  transformed: TerrestrialDataset;
  k: number;
  params?: TransformParams;
}

export const SideBySideVjezba6: React.FC<SideBySideVjezba6Props> = ({
  raw,
  transformed,
  k,
  params = DEFAULT_TRANSFORM_PARAMS,
}) => {
  const safeDiv = params.divisor === 0 ? 1 : params.divisor;
  const fk = params.scaleBase + k / safeDiv;
  const fkLabel = `(${params.scaleBase} + k/${params.divisor})`;

  const sigmaDistMm = (aMm: number, bPpm: number, s: number) =>
    Math.sqrt(aMm * aMm + (bPpm * 1e-3 * s) ** 2);

  return (
    <div className="bg-white border border-[#b4b4b4] overflow-hidden">
      <div className="px-3 py-2 border-b border-[#b4b4b4] bg-[#f3f3f3] flex flex-wrap items-center justify-between gap-2">
        <div className="text-[13px] font-semibold text-black">
          Izvorna mjerenja vs. Sračunato (k = {k})
        </div>
        <span className="num-tab text-xs text-black">
          {fkLabel} = {fk.toFixed(6)}
        </span>
      </div>

      {/* Horizontal scroll container guaranteeing two columns stay strictly side-by-side */}
      <div className="overflow-x-auto scroll-clean">
        <div className="grid grid-cols-2 min-w-[920px] divide-x divide-slate-200">
          {/* LEFT COLUMN: Izvorna mjerenja */}
          <div className="p-4 space-y-5 bg-white">
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-semibold text-slate-900">
                1. Izvorna mjerenja (PDF)
              </h4>
              <span className="text-xs text-slate-500">Prije transformacije</span>
            </div>

            {/* Približne koordinate */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Približne koordinate tačaka [m]
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Tačka</th>
                    <th className="py-1.5 px-2 text-right font-medium">y [m]</th>
                    <th className="py-1.5 px-2 text-right font-medium">x [m]</th>
                    <th className="py-1.5 px-2 text-right font-medium">H [m]</th>
                    <th className="py-1.5 pl-2 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {raw.points.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-1.5 pr-2 font-semibold text-slate-900">{p.name}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-700">{p.y.toFixed(3)}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-700">{p.x.toFixed(3)}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-700">{p.h.toFixed(3)}</td>
                      <td className="py-1.5 pl-2 text-right text-slate-500">{p.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pravci */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Horizontalni pravci (s<sub>p</sub> = 2".0)
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Stanica</th>
                    <th className="py-1.5 px-2 text-left font-medium">Vizura</th>
                    <th className="py-1.5 px-2 text-right font-medium">Pravac α</th>
                    <th className="py-1.5 pl-2 text-right font-medium">s<sub>p</sub></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {raw.directions.map((d, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-1.5 pr-2 num-tab text-slate-700">{d.from}</td>
                      <td className="py-1.5 px-2 num-tab text-slate-700">{d.to}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-800">{degToDms(d.deg, 0)}</td>
                      <td className="py-1.5 pl-2 text-right num-tab text-slate-500">{d.sigmaSec.toFixed(1)}"</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Zenitne daljine */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Zenitne daljine (s<sub>Z</sub> = 5".0, zapis DD.MMSS)
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Od</th>
                    <th className="py-1.5 px-2 text-left font-medium">Do</th>
                    <th className="py-1.5 px-2 text-right font-medium">PDF zapis</th>
                    <th className="py-1.5 px-2 text-right font-medium">Z (DMS)</th>
                    <th className="py-1.5 pl-2 text-right font-medium">s<sub>Z</sub></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {raw.zeniths.map((z, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-1.5 pr-2 num-tab text-slate-700">{z.from}</td>
                      <td className="py-1.5 px-2 num-tab text-slate-700">{z.to}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-500">
                        {z.rawPacked?.toFixed(4)}
                      </td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-800">{degToDms(z.deg, 0)}</td>
                      <td className="py-1.5 pl-2 text-right num-tab text-slate-500">{z.sigmaSec.toFixed(1)}"</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Kose dužine */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Kose dužine (s<sub>d</sub> = 3 mm + 3 ppm)
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Od</th>
                    <th className="py-1.5 px-2 text-left font-medium">Do</th>
                    <th className="py-1.5 px-2 text-right font-medium">D [m]</th>
                    <th className="py-1.5 pl-2 text-right font-medium">s<sub>d</sub> [mm]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {raw.distances.map((d, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-1.5 pr-2 num-tab text-slate-700">{d.from}</td>
                      <td className="py-1.5 px-2 num-tab text-slate-700">{d.to}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-800">{d.s.toFixed(3)}</td>
                      <td className="py-1.5 pl-2 text-right num-tab text-slate-500">
                        {sigmaDistMm(d.aMm, d.bPpm, d.s).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Visinske razlike */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Geometrijske visinske razlike (s<sub>Δh</sub> = 2 mm)
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Od</th>
                    <th className="py-1.5 px-2 text-left font-medium">Do</th>
                    <th className="py-1.5 px-2 text-right font-medium">Δh [m]</th>
                    <th className="py-1.5 pl-2 text-right font-medium">s<sub>Δh</sub> [m]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {raw.heightDiffs.map((h, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-1.5 pr-2 num-tab text-slate-700">{h.from}</td>
                      <td className="py-1.5 px-2 num-tab text-slate-700">{h.to}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-800">{h.dh.toFixed(3)}</td>
                      <td className="py-1.5 pl-2 text-right num-tab text-slate-500">
                        {(h.sigmaMm / 1000).toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT COLUMN: Sračunato (k) */}
          <div className="p-4 space-y-5 bg-slate-50/40">
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-semibold text-blue-900">
                2. Sračunato za k = {k}
              </h4>
              <span className="text-xs text-blue-700 font-medium">
                Zaokruženo na 3 decimale
              </span>
            </div>

            {/* Transformisane koordinate */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Transformisane koordinate y′, x′, H′ [m]
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Tačka</th>
                    <th className="py-1.5 px-2 text-right font-medium">y′ [m]</th>
                    <th className="py-1.5 px-2 text-right font-medium">x′ [m]</th>
                    <th className="py-1.5 px-2 text-right font-medium">H′ [m]</th>
                    <th className="py-1.5 pl-2 text-right font-medium">ΔH [m]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transformed.points.map((p, i) => {
                    const dhDiff = p.h - raw.points[i].h;
                    return (
                      <tr key={p.id} className="hover:bg-blue-50/50">
                        <td className="py-1.5 pr-2 font-semibold text-slate-900">{p.name}</td>
                        <td className="py-1.5 px-2 text-right num-tab font-medium text-blue-900">{p.y.toFixed(3)}</td>
                        <td className="py-1.5 px-2 text-right num-tab font-medium text-blue-900">{p.x.toFixed(3)}</td>
                        <td className="py-1.5 px-2 text-right num-tab font-medium text-blue-900">{p.h.toFixed(3)}</td>
                        <td className="py-1.5 pl-2 text-right num-tab text-slate-500">
                          {dhDiff >= 0 ? "+" : ""}
                          {dhDiff.toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pravci (nepromijenjeni) */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Horizontalni pravci (ostaju isti)
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Stanica</th>
                    <th className="py-1.5 px-2 text-left font-medium">Vizura</th>
                    <th className="py-1.5 px-2 text-right font-medium">Pravac α</th>
                    <th className="py-1.5 pl-2 text-right font-medium">Promjena</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transformed.directions.map((d, i) => (
                    <tr key={i} className="hover:bg-blue-50/50">
                      <td className="py-1.5 pr-2 num-tab text-slate-700">{d.from}</td>
                      <td className="py-1.5 px-2 num-tab text-slate-700">{d.to}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-800">{degToDms(d.deg, 0)}</td>
                      <td className="py-1.5 pl-2 text-right text-slate-400">ista</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Zenitne daljine (nepromijenjene) */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                Zenitne daljine (ostaju iste)
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Od</th>
                    <th className="py-1.5 px-2 text-left font-medium">Do</th>
                    <th className="py-1.5 px-2 text-right font-medium">Z (DMS)</th>
                    <th className="py-1.5 px-2 text-right font-medium">Z [°]</th>
                    <th className="py-1.5 pl-2 text-right font-medium">Promjena</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transformed.zeniths.map((z, i) => (
                    <tr key={i} className="hover:bg-blue-50/50">
                      <td className="py-1.5 pr-2 num-tab text-slate-700">{z.from}</td>
                      <td className="py-1.5 px-2 num-tab text-slate-700">{z.to}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-800">{degToDms(z.deg, 0)}</td>
                      <td className="py-1.5 px-2 text-right num-tab text-slate-500">{z.deg.toFixed(6)}</td>
                      <td className="py-1.5 pl-2 text-right text-slate-400">ista</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Uvećane kose dužine */}
            <div>
              <div className="text-xs font-semibold text-black mb-1">
                Uvećane kose dužine D′ = {fkLabel} · D
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Od</th>
                    <th className="py-1.5 px-2 text-left font-medium">Do</th>
                    <th className="py-1.5 px-2 text-right font-medium">D′ [m]</th>
                    <th className="py-1.5 px-2 text-right font-medium">ΔD [m]</th>
                    <th className="py-1.5 pl-2 text-right font-medium">s<sub>d</sub>′ [mm]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transformed.distances.map((d, i) => {
                    const diff = d.s - raw.distances[i].s;
                    return (
                      <tr key={i} className="hover:bg-blue-50/50">
                        <td className="py-1.5 pr-2 num-tab text-slate-700">{d.from}</td>
                        <td className="py-1.5 px-2 num-tab text-slate-700">{d.to}</td>
                        <td className="py-1.5 px-2 text-right num-tab font-medium text-blue-900">
                          {d.s.toFixed(3)}
                        </td>
                        <td className="py-1.5 px-2 text-right num-tab text-slate-500">
                          {diff >= 0 ? "+" : ""}
                          {diff.toFixed(3)}
                        </td>
                        <td className="py-1.5 pl-2 text-right num-tab text-slate-500">
                          {sigmaDistMm(d.aMm, d.bPpm, d.s).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Uvećane visinske razlike */}
            <div>
              <div className="text-xs font-semibold text-black mb-1">
                Uvećane visinske razlike Δh′ = {fkLabel} · Δh
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 text-left font-medium">Od</th>
                    <th className="py-1.5 px-2 text-left font-medium">Do</th>
                    <th className="py-1.5 px-2 text-right font-medium">Δh′ [m]</th>
                    <th className="py-1.5 px-2 text-right font-medium">Δ(Δh) [m]</th>
                    <th className="py-1.5 pl-2 text-right font-medium">s<sub>Δh</sub>′ [m]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transformed.heightDiffs.map((h, i) => {
                    const diff = h.dh - raw.heightDiffs[i].dh;
                    return (
                      <tr key={i} className="hover:bg-blue-50/50">
                        <td className="py-1.5 pr-2 num-tab text-slate-700">{h.from}</td>
                        <td className="py-1.5 px-2 num-tab text-slate-700">{h.to}</td>
                        <td className="py-1.5 px-2 text-right num-tab font-medium text-blue-900">
                          {h.dh.toFixed(3)}
                        </td>
                        <td className="py-1.5 px-2 text-right num-tab text-slate-500">
                          {diff >= 0 ? "+" : ""}
                          {diff.toFixed(3)}
                        </td>
                        <td className="py-1.5 pl-2 text-right num-tab text-slate-500">
                          {(h.sigmaMm / 1000).toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
