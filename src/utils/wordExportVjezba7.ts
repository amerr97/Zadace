import { Matrix, degToDms, fmtNum } from "../geodesy/matrix";
import { AdjustmentCoreResult } from "../geodesy/solvers";
import {
  DeterministicReport,
  ErrorEllipseReport,
  OutlierEliminationReport,
  OutlierReport,
  computeDeterministicChecks,
  computeErrorEllipses,
  computeOutlierTests,
} from "../geodesy/statistics";
import {
  LevModelResult,
  LevObs,
  LevPoint,
  Net2DModelResult,
  Pt2D,
  VJEZBA_7_1_RAW,
  VJEZBA_7_2_RAW,
  Angle2DObs,
  Dist2DObs,
  computeTraceInfo,
} from "../geodesy/vjezba7";

const FONT_POOL = [
  "Calibri, sans-serif",
  "Arial, sans-serif",
  "Verdana, sans-serif",
  "Tahoma, sans-serif",
  "Times New Roman, serif",
  "Georgia, serif",
  "Cambria, serif",
  "Courier New, monospace",
  "Trebuchet MS, sans-serif",
  "Palatino Linotype, serif",
  "Garamond, serif",
];

function pickFont(k: number, seed = 0): string {
  const hash = (Math.imul(Math.round(k * 100) + 53, 2654435761) + Math.imul(seed + 1, 97531)) >>> 0;
  return FONT_POOL[hash % FONT_POOL.length];
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function rowLayout(cells: { html: string; width?: string }[]): string {
  return `<table style="border-collapse:collapse;width:100%;margin:2pt 0;"><tr>${cells
    .map(
      (c, i) =>
        `<td style="vertical-align:top;padding:${i > 0 ? "0 0 0 4pt" : "0"};${c.width ? `width:${c.width};` : ""}">${c.html}</td>`
    )
    .join("")}</tr></table>`;
}

function matHtml(
  title: string,
  formula: string,
  matrix: Matrix,
  rowLabels: string[],
  colLabels: string[],
  opts?: { decimals?: number; alwaysSci?: boolean; highlightDiag?: boolean; cellFmt?: (v: number, r: number) => string }
): string {
  const rows = matrix.length;
  const cols = rows > 0 ? matrix[0].length : 0;
  const { decimals = 3, alwaysSci = false, highlightDiag = false, cellFmt } = opts ?? {};
  const fmt = (v: number, r: number) => {
    if (cellFmt) return esc(cellFmt(v, r));
    if (alwaysSci) return Math.abs(v) < 1e-18 ? "0" : v.toExponential(2).toUpperCase().replace("E+0", "E").replace("E-0", "E-");
    return fmtNum(v, decimals);
  };

  let html = `<div style="margin:2pt 0 2.5pt 0;">
    <div style="font-size:5.8pt;font-weight:bold;color:#000000;">${esc(title)} [${rows}×${cols}]${
      formula ? ` &nbsp;<span style="font-weight:normal;font-style:italic;">${esc(formula)}</span>` : ""
    }</div>
    <table style="border-collapse:collapse;width:auto;letter-spacing:-0.1pt;"><tr>
      <th style="font-size:5.4pt;padding:0.3pt 0.75pt;border-bottom:0.4pt solid #000000;"></th>
      ${colLabels
        .map(
          (cl, c) =>
            `<th style="font-size:5.4pt;padding:0.3pt 0.75pt;border-bottom:0.4pt solid #000000;text-align:right;white-space:nowrap;${
              c === 0 ? "border-left:0.75pt solid #000000;" : ""
            }${c === cols - 1 ? "border-right:0.75pt solid #000000;" : ""}">${esc(cl)}</th>`
        )
        .join("")}
    </tr>`;

  for (let r = 0; r < rows; r++) {
    html += `<tr><td style="font-size:5.4pt;padding:0.3pt 0.75pt;font-weight:bold;white-space:nowrap;">${esc(rowLabels[r] ?? "")}</td>`;
    for (let c = 0; c < cols; c++) {
      const diag = highlightDiag && r === c && rows === cols;
      html += `<td style="font-size:5.4pt;padding:0.3pt 0.75pt;text-align:right;white-space:nowrap;${diag ? "font-weight:bold;" : ""}${
        c === 0 ? "border-left:0.75pt solid #000000;" : ""
      }${c === cols - 1 ? "border-right:0.75pt solid #000000;" : ""}${r === 0 ? "border-top:0.75pt solid #000000;" : ""}${
        r === rows - 1 ? "border-bottom:0.75pt solid #000000;" : ""
      }">${fmt(matrix[r][c], r)}</td>`;
    }
    html += `</tr>`;
  }
  html += `</table></div>`;
  return html;
}

function tblHtml(title: string, headers: string[], rows: string[][], rightCols: number[] = []): string {
  const rs = new Set(rightCols);
  return `<div style="margin:2pt 0 2.5pt 0;">
    ${title ? `<div style="font-size:5.8pt;font-weight:bold;color:#000000;margin-bottom:0.5pt;">${esc(title)}</div>` : ""}
    <table style="border-collapse:collapse;width:100%;">
      <tr>${headers
        .map(
          (h, i) =>
            `<th style="font-size:5.4pt;padding:0.35pt 0.9pt;border:0.4pt solid #000000;text-align:${
              rs.has(i) ? "right" : "left"
            };white-space:nowrap;">${esc(h)}</th>`
        )
        .join("")}</tr>
      ${rows
        .map(
          (r) =>
            `<tr>${r
              .map(
                (c, i) =>
                  `<td style="font-size:5.4pt;padding:0.35pt 0.9pt;border:0.4pt solid #000000;text-align:${
                    rs.has(i) ? "right" : "left"
                  };white-space:nowrap;">${esc(c)}</td>`
              )
              .join("")}</tr>`
        )
        .join("")}
    </table>
  </div>`;
}

function deltaPairHtml(core: AdjustmentCoreResult, suffix: string, decimals = 5): string {
  const m: Matrix = core.delta.map((r, i) => [r[0], core.sDelta[i][0]]);
  return matHtml(`δ${suffix} i s_δ${suffix}`, "δ=−Qₓu", m, core.colLabels, [`δ${suffix}`, `s_δ${suffix}`], { decimals });
}

function coreBlockHtml(core: AdjustmentCoreResult, label: string, det: DeterministicReport, out: OutlierReport, ell?: ErrorEllipseReport | null): string {
  let html = "";
  html += rowLayout([
    { html: matHtml(`A`, "v=Aδ+w", core.A, core.obsLabels, core.colLabels, { decimals: 3 }), width: "78%" },
    {
      html: matHtml(`w`, "", core.w, core.obsLabels, ["w"], {
        cellFmt: (v, r) => (core.obsUnits[r] === '"' ? `${v.toFixed(2)}"` : `${v.toFixed(4)}m`),
      }),
      width: "22%",
    },
  ]);

  html += rowLayout([
    { html: matHtml(`N`, "AᵀPA", core.N, core.colLabels, core.colLabels, { alwaysSci: true, highlightDiag: true }), width: "78%" },
    { html: matHtml(`u`, "AᵀPw", core.uVec, core.colLabels, ["u"], { alwaysSci: true }), width: "22%" },
  ]);

  if (core.datumMode === "slobodna" && core.G && core.M && core.Minv) {
    html += rowLayout([
      { html: matHtml(`G`, "Gᵀδ=0", core.G, core.colLabels, core.gLabels ?? [], { decimals: 3 }), width: "30%" },
      { html: matHtml(`M`, "N+GGᵀ", core.M, core.colLabels, core.colLabels, { alwaysSci: true, highlightDiag: true }), width: "70%" },
    ]);
    html += matHtml(`M⁻¹`, "", core.Minv, core.colLabels, core.colLabels, { alwaysSci: true, highlightDiag: true });
  }

  html += rowLayout([
    {
      html: matHtml(`Qₓ`, core.datumMode === "prisila" ? "N⁻¹" : "M⁻¹NM⁻¹", core.Qx, core.colLabels, core.colLabels, {
        alwaysSci: true,
        highlightDiag: true,
      }),
      width: "70%",
    },
    { html: deltaPairHtml(core, "", 5), width: "30%" },
  ]);

  if (core.colLabels.length > 0) {
    const isLev = core.colLabels.some((l) => l.startsWith("H_"));
    const subset = isLev ? ["H_A", "H_D"] : ["x1", "y1", "x2", "y2"];
    const subLbl = isLev ? "A,D" : "1,2";
    const tr = computeTraceInfo(core.Qx, core.colLabels, subset);
    html += `<div style="font-size:5pt;border:0.5pt solid #000000;padding:1pt 2pt;margin:1pt 0 2pt 0;">`;
    html += `<b>tr(Qₓ)</b> = ${tr.totalTerms.map((t) => `${t.value.toExponential(3)} (${esc(t.label)})`).join(" + ")} = <b>${tr.total.toExponential(4)}</b>`;
    if (tr.subsetTerms.length > 0) {
      html += `<br/><b>tr_${subLbl}(Qₓ)</b> = ${tr.subsetTerms.map((t) => t.value.toExponential(3)).join(" + ")} = <b>${tr.subsetTotal.toExponential(4)}</b>`;
    }
    html += `</div>`;
  }

  const vRows = core.assessment.map((r, i) => {
    const o = out.rows[i];
    return [
      String(r.idx),
      r.label,
      r.unit === '"' ? `${r.v.toFixed(2)}"` : `${r.v.toFixed(4)}m`,
      r.r.toFixed(3),
      o.baardaW.toFixed(2),
      o.baardaFlag ? "VAN" : "OK",
      o.popeTau.toFixed(2),
      o.popeFlag ? "VAN" : "OK",
    ];
  });
  const detRows = [
    ...det.rows.map((r) => [r.name, r.value, r.passed ? "OK" : "X"]),
    ["χ²(95%)", `${det.chi2.vTPv.toFixed(2)}∈[${det.chi2.chi2Low95.toFixed(1)},${det.chi2.chi2High95.toFixed(1)}]`, det.chi2.pass95 ? "OK" : "X"],
  ];
  html += rowLayout([
    {
      html: tblHtml(
        `${label} | vᵀPv=${core.vTPv.toFixed(3)}, f=${core.f}, s₀=${core.s0.toFixed(3)}`,
        ["Br", "Mj.", "v", "rᵢ", "wᵢ", "B", "τᵢ", "P"],
        vRows,
        [0, 2, 3, 4, 6]
      ),
      width: "62%",
    },
    { html: tblHtml("Kontrole", ["Kontrola", "Vrij.", "St"], detRows, [1]), width: "38%" },
  ]);

  if (ell && ell.absolute.length > 0) {
    html += tblHtml(
      "Elipse grešaka [mm]",
      ["T", "s_x", "s_y", "A", "B", "φ°", "A₉₅", "B₉₅"],
      ell.absolute.map((e) => [
        e.name,
        e.sxMm.toFixed(1),
        e.syMm.toFixed(1),
        e.aMm.toFixed(1),
        e.bMm.toFixed(1),
        e.phiDeg.toFixed(1),
        e.a95Mm.toFixed(1),
        e.b95Mm.toFixed(1),
      ]),
      [1, 2, 3, 4, 5, 6, 7]
    );
  }
  return html;
}

function elimHtml(label: string, elim?: OutlierEliminationReport): string {
  if (!elim || !elim.finalCore || !elim.finalDet || !elim.finalOutliers) return "";
  const fc = elim.finalCore;
  return (
    tblHtml(
      `Nakon izbačenog mjerenja (${elim.removedLabels.join(", ")}) — ${label}`,
      ["Iter", "Izbačeno", "v prije", "wᵢ", "τᵢ", "f", "s₀"],
      elim.iterations.map((it) => [
        String(it.iteration),
        it.removedLabel,
        it.removedUnit === '"' ? `${it.removedV.toFixed(2)}"` : `${it.removedV.toFixed(4)}m`,
        it.baardaW.toFixed(2),
        it.popeTau.toFixed(2),
        `${it.prevF}→${it.nextF}`,
        `${it.prevS0.toFixed(3)}→${it.nextS0.toFixed(3)}`,
      ]),
      [0, 2, 3, 4]
    ) +
    rowLayout([
      { html: matHtml("N*", "A*ᵀP*A*", fc.N, fc.colLabels, fc.colLabels, { alwaysSci: true, highlightDiag: true }), width: "76%" },
      { html: matHtml("u*", "A*ᵀP*w*", fc.uVec, fc.colLabels, ["u*"], { alwaysSci: true }), width: "24%" },
    ]) +
    rowLayout([
      { html: matHtml("Qₓ*", fc.datumMode === "prisila" ? "(N*)⁻¹" : "(M*)⁻¹N*(M*)⁻¹", fc.Qx, fc.colLabels, fc.colLabels, { alwaysSci: true, highlightDiag: true }), width: "70%" },
      { html: deltaPairHtml(fc, "*", 5), width: "30%" },
    ])
  );
}

function downloadDoc(title: string, fontFamily: string, body: string, fileName: string) {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /><title>${esc(title)}</title>
<style>
  @page WordSection1 { size: 210mm 297mm; mso-page-orientation: portrait; margin: 8mm 8mm 8mm 20mm; }
  div.WordSection1 { page: WordSection1; }
  body { font-family: ${fontFamily}; font-size: 5.5pt; line-height: 1.05; color: #000000; margin: 0; padding: 0; }
  table { font-family: ${fontFamily}; font-size: 5.5pt; color: #000000; }
  h1 { font-size: 8.5pt; margin: 0 0 2pt 0; color: #000000; }
  h2 { font-size: 7pt; margin: 5pt 0 1.5pt 0; border-bottom: 0.75pt solid #000000; color: #000000; }
</style></head><body><div class="WordSection1">${body}</div></body></html>`;
  const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 10000);
}

export function exportVjezba7ToWord(params: {
  kValue: number;
  pts71: LevPoint[];
  obs71: LevObs[];
  models71: LevModelResult[];
  elims71: Record<string, OutlierEliminationReport>;
  pts72: Pt2D[];
  dists72: Dist2DObs[];
  angles72: Angle2DObs[];
  models72: Net2DModelResult[];
  elims72: Record<string, OutlierEliminationReport>;
}) {
  const { kValue, pts71, obs71, models71, elims71, pts72, dists72, angles72, models72, elims72 } = params;
  const font = pickFont(kValue, 7);

  let body = `<h1>Samostalna zadaća br. 7 — 7-1 (1D) i 7-2 (2D) (k = ${kValue})</h1>`;

  // === 7-1 ===
  body += `<h2>7-1: 1D nivelmanska mreža</h2>`;
  body += rowLayout([
    {
      html: tblHtml(
        "Izvorne visine i Δh",
        ["T", "H [m]", "Od-Do", "Δh [m]", "D [km]"],
        VJEZBA_7_1_RAW.obs.map((o, i) => [
          VJEZBA_7_1_RAW.points[i]?.id ?? "",
          VJEZBA_7_1_RAW.points[i]?.h.toFixed(3) ?? "",
          `${o.from}-${o.to}`,
          o.dh.toFixed(3),
          o.dKm.toFixed(2),
        ]),
        [1, 3, 4]
      ),
      width: "50%",
    },
    {
      html: tblHtml(
        `Sračunato (k = ${kValue})`,
        ["T", "H' [m]", "Od-Do", "Δh' [m]", "D' [km]"],
        obs71.map((o, i) => [
          pts71[i]?.id ?? "",
          pts71[i]?.h.toFixed(3) ?? "",
          `${o.from}-${o.to}`,
          o.dh.toFixed(3),
          o.dKm.toFixed(2),
        ]),
        [1, 3, 4]
      ),
      width: "50%",
    },
  ]);

  body += tblHtml(
    "Poređenje modela (7-1)",
    ["Varijanta", "n", "u", "d", "f", "vᵀPv", "s₀", "tr(Qₓ)", "tr_AD(Qₓ)", "H_A", "H_B", "H_C", "H_D", "H_E"],
    models71.map((m) => {
      const tr = computeTraceInfo(m.Qx, m.colLabels, ["H_A", "H_D"]);
      return [
        m.title,
        String(m.n),
        String(m.u),
        String(m.d),
        String(m.f),
        m.vTPv.toFixed(3),
        m.s0.toFixed(3),
        tr.total.toExponential(3),
        tr.subsetTotal.toExponential(3),
        ...m.hHat.map((h) => h.hHat.toFixed(4)),
      ];
    }),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
  );

  for (const m of models71) {
    body += `<div style="font-size:6pt;font-weight:bold;margin-top:3pt;">${esc(m.title)}</div>`;
    const det = computeDeterministicChecks(m);
    const out = computeOutlierTests(m, false);
    body += coreBlockHtml(m, m.title, det, out, null);
    body += elimHtml(m.title, elims71[m.key]);
  }

  // === 7-2 ===
  body += `<h2>7-2: 2D mreža (dužine i uglovi)</h2>`;
  body += rowLayout([
    {
      html: tblHtml(
        "Izvorne koordinate i dužine",
        ["T", "y [m]", "x [m]", "Od-Do", "D [m]"],
        VJEZBA_7_2_RAW.dists.map((d, i) => [
          VJEZBA_7_2_RAW.points[i]?.id ? String(VJEZBA_7_2_RAW.points[i].id) : "",
          VJEZBA_7_2_RAW.points[i]?.y.toFixed(3) ?? "",
          VJEZBA_7_2_RAW.points[i]?.x.toFixed(3) ?? "",
          `${d.from}-${d.to}`,
          d.d.toFixed(3),
        ]),
        [1, 2, 4]
      ),
      width: "50%",
    },
    {
      html: tblHtml(
        `Sračunato (k = ${kValue})`,
        ["T", "y' [m]", "x' [m]", "Od-Do", "D' [m]"],
        dists72.map((d, i) => [
          pts72[i]?.id ? String(pts72[i].id) : "",
          pts72[i]?.y.toFixed(3) ?? "",
          pts72[i]?.x.toFixed(3) ?? "",
          `${d.from}-${d.to}`,
          d.d.toFixed(3),
        ]),
        [1, 2, 4]
      ),
      width: "50%",
    },
  ]);

  body += tblHtml(
    "Mjereni horizontalni uglovi (s_u = 5\")",
    ["Stanica", "Lijevo", "Desno", "Ugao (DMS)"],
    angles72.map((a) => [String(a.station), String(a.left), String(a.right), degToDms(a.deg, 0)]),
    [3]
  );

  body += tblHtml(
    "Poređenje modela (7-2)",
    ["Varijanta", "n", "u", "d", "f", "vᵀPv", "s₀", "tr(Qₓ)", "tr_1,2(Qₓ)", "max|AG|"],
    models72.map((m) => {
      const tr = computeTraceInfo(m.Qx, m.colLabels, ["x1", "y1", "x2", "y2"]);
      return [
        m.title,
        String(m.n),
        String(m.u),
        String(m.d),
        String(m.f),
        m.vTPv.toFixed(3),
        m.s0.toFixed(3),
        tr.total.toExponential(3),
        tr.subsetTerms.length > 0 ? tr.subsetTotal.toExponential(3) : "0",
        m.maxAG.toExponential(1),
      ];
    }),
    [1, 2, 3, 4, 5, 6, 7, 8, 9]
  );

  for (const m of models72) {
    body += `<div style="font-size:6pt;font-weight:bold;margin-top:3pt;">${esc(m.title)}</div>`;
    const det = computeDeterministicChecks(m);
    const out = computeOutlierTests(m, false);
    const ell = computeErrorEllipses({
      points: pts72.map((p) => ({
        id: p.id,
        name: String(p.id),
        x: p.x,
        y: p.y,
        status: m.key === "prisila12" && (p.id === 1 || p.id === 2) ? "data" : "približna",
      })),
      colLabels: m.colLabels,
      Qx: m.Qx,
      s0: m.s0,
      fixedIds: m.key === "prisila12" ? [1, 2] : [],
      datumMode: m.datumMode,
    });
    body += coreBlockHtml(m, m.title, det, out, ell);
    body += elimHtml(m.title, elims72[m.key]);
  }

  downloadDoc(
    "Samostalna zadaća br. 7",
    font,
    body,
    `Vjezba_7_k${String(kValue).replace(".", "_")}.doc`
  );
}
