import { TerrestrialDataset } from "../geodesy/datasets";
import { Matrix, degToDms, fmtNum } from "../geodesy/matrix";
import {
  AdjustmentCoreResult,
  GNSSResult,
  Split1D2DResult,
  Terrestrial3DResult,
} from "../geodesy/solvers";
import {
  DeterministicReport,
  ErrorEllipseReport,
  OutlierEliminationReport,
  OutlierReport,
  computeDeterministicChecks,
  computeErrorEllipses,
  computeOutlierTests,
} from "../geodesy/statistics";

interface WordTheme {
  fontFamily: string;
  accentColor: string;
  headerBg: string;
  stripeBg: string;
  bracketStyle: "solid" | "double" | "accent" | "subtle";
  cellPadding: string;
  titleAlign: "left" | "center";
  sectionDivider: string;
}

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
  "Consolas, monospace",
  "Book Antiqua, serif",
  "Century Gothic, sans-serif",
  "Segoe UI, sans-serif",
];

const ACCENT_POOL = [
  { accent: "#000000", headerBg: "#FFFFFF", stripeBg: "#FFFFFF" },
];

const BRACKET_STYLES: WordTheme["bracketStyle"][] = [
  "solid",
  "accent",
  "subtle",
  "double",
];

/** Deterministic font & subtle layout variation keyed by k (unsigned 32-bit safe) */
function pickWordTheme(k: number, seedOffset = 0): WordTheme {
  const kInt = Math.round(k * 100) + 37;
  const hash = (Math.imul(kInt, 2654435761) + Math.imul(seedOffset + 1, 97531)) >>> 0;
  const fontFamily = FONT_POOL[hash % FONT_POOL.length];
  const color = ACCENT_POOL[(hash >>> 3) % ACCENT_POOL.length];
  const bracketStyle = BRACKET_STYLES[(hash >>> 6) % BRACKET_STYLES.length];
  const padChoices = ["0.3pt 0.75pt", "0.35pt 0.85pt", "0.3pt 0.8pt"];
  const cellPadding = padChoices[(hash >>> 8) % padChoices.length];
  const titleAlign = ((hash >>> 10) & 1) === 0 ? "left" : "center";
  const dividerChoices = [
    `0.75pt solid ${color.accent}`,
    `0.75pt dashed ${color.accent}`,
    `1.25pt double ${color.accent}`,
  ];
  const sectionDivider = dividerChoices[(hash >>> 11) % dividerChoices.length];

  return {
    fontFamily,
    accentColor: color.accent,
    headerBg: color.headerBg,
    stripeBg: color.stripeBg,
    bracketStyle,
    cellPadding,
    titleAlign,
    sectionDivider,
  };
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Borderless layout row placing narrow matrices/tables side by side */
function rowLayout(cells: { html: string; width?: string }[]): string {
  return `<table style="border-collapse:collapse;width:100%;margin:2pt 0;"><tr>${cells
    .map(
      (c, i) =>
        `<td style="vertical-align:top;padding:${i > 0 ? "0 0 0 4pt" : "0"};${
          c.width ? `width:${c.width};` : ""
        }">${c.html}</td>`
    )
    .join("")}</tr></table>`;
}

function matrixHtml(params: {
  theme: WordTheme;
  title: string;
  formula?: string;
  matrix: Matrix;
  rowLabels?: string[];
  colLabels?: string[];
  decimals?: number;
  alwaysSci?: boolean;
  sciIfSmall?: boolean;
  cellFormatter?: (val: number, r: number, c: number) => string;
  highlightDiag?: boolean;
}): string {
  const {
    theme,
    title,
    formula,
    matrix,
    rowLabels,
    colLabels,
    decimals = 3,
    alwaysSci = false,
    sciIfSmall = false,
    cellFormatter,
    highlightDiag = false,
  } = params;

  const rows = matrix.length;
  const cols = rows > 0 ? matrix[0].length : 0;

  const borderColor = "#000000";
  const borderWidth = theme.bracketStyle === "double" ? "1.25pt" : "0.75pt";
  const borderStyle = theme.bracketStyle === "double" ? "double" : "solid";

  const isWide = cols > 10;
  const sciDigits = isWide ? 1 : 2;
  const formatCell = (v: number, r: number, c: number): string => {
    if (cellFormatter) return esc(cellFormatter(v, r, c));
    if (alwaysSci) {
      if (Math.abs(v) < 1e-18) return "0";
      return v.toExponential(sciDigits).toUpperCase().replace("E+0", "E").replace("E-0", "E-");
    }
    return fmtNum(v, decimals, sciIfSmall);
  };

  let thead = "";
  const cellPad = isWide ? "0.25pt 0.55pt" : theme.cellPadding;
  const fontPt = isWide ? "4.9pt" : "5.5pt";
  if (colLabels && colLabels.length > 0) {
    thead = "<tr>";
    if (rowLabels) {
      thead += `<th style="font-size:${fontPt};padding:${cellPad};border-bottom:0.4pt solid #000000;background:#FFFFFF;"></th>`;
    }
    for (let c = 0; c < cols; c++) {
      const bLeft = c === 0 ? `border-left:${borderWidth} ${borderStyle} ${borderColor};` : "";
      const bRight = c === cols - 1 ? `border-right:${borderWidth} ${borderStyle} ${borderColor};` : "";
      thead += `<th style="font-size:${fontPt};padding:${cellPad};border-bottom:0.4pt solid #000000;text-align:right;background:#FFFFFF;color:#000000;white-space:nowrap;${bLeft}${bRight}">${esc(
        colLabels[c] ?? ""
      )}</th>`;
    }
    thead += "</tr>";
  }

  let tbody = "";
  for (let r = 0; r < rows; r++) {
    tbody += "<tr>";
    if (rowLabels) {
      tbody += `<td style="font-size:${fontPt};padding:${cellPad};text-align:left;font-weight:bold;color:#000000;background:#FFFFFF;white-space:nowrap;">${esc(
        rowLabels[r] ?? ""
      )}</td>`;
    }
    for (let c = 0; c < cols; c++) {
      const isDiag = highlightDiag && r === c && rows === cols;
      const bLeft = c === 0 ? `border-left:${borderWidth} ${borderStyle} ${borderColor};` : "";
      const bRight = c === cols - 1 ? `border-right:${borderWidth} ${borderStyle} ${borderColor};` : "";
      const bTop = r === 0 ? `border-top:${borderWidth} ${borderStyle} ${borderColor};` : "";
      const bBot = r === rows - 1 ? `border-bottom:${borderWidth} ${borderStyle} ${borderColor};` : "";
      const fw = isDiag ? "font-weight:bold;" : "";
      tbody += `<td style="font-size:${fontPt};padding:${cellPad};text-align:right;white-space:nowrap;background:#FFFFFF;color:#000000;${fw}${bLeft}${bRight}${bTop}${bBot}">${formatCell(
        matrix[r][c],
        r,
        c
      )}</td>`;
    }
    tbody += "</tr>";
  }

  return `<div style="margin:2pt 0 2.5pt 0;">
    <div style="font-size:6pt;font-weight:bold;color:#000000;">${esc(title)} [${rows}×${cols}]${
      formula ? ` &nbsp;<span style="font-weight:normal;font-style:italic;color:#000000;">${esc(formula)}</span>` : ""
    }</div>
    <table style="border-collapse:collapse;width:auto;letter-spacing:-0.1pt;">${thead}${tbody}</table>
  </div>`;
}

function simpleTableHtml(
  theme: WordTheme,
  title: string,
  headers: string[],
  rows: string[][],
  rightAlignCols: number[] = []
): string {
  const rightSet = new Set(rightAlignCols);
  let html = `<div style="margin:2pt 0 3pt 0;">
    <div style="font-size:6pt;font-weight:bold;color:#000000;margin-bottom:0.5pt;">${esc(title)}</div>
    <table style="border-collapse:collapse;width:100%;">
      <tr>${headers
        .map(
          (h, i) =>
            `<th style="font-size:6pt;padding:${theme.cellPadding};border:0.4pt solid #000000;background:#FFFFFF;color:#000000;text-align:${
              rightSet.has(i) ? "right" : "left"
            };white-space:nowrap;">${esc(h)}</th>`
        )
        .join("")}</tr>`;
  rows.forEach((r) => {
    html += `<tr>${r
      .map(
        (c, i) =>
          `<td style="font-size:6pt;padding:${theme.cellPadding};border:0.4pt solid #000000;background:#FFFFFF;color:#000000;text-align:${
            rightSet.has(i) ? "right" : "left"
          };white-space:nowrap;">${esc(c)}</td>`
      )
      .join("")}</tr>`;
  });
  html += `</table></div>`;
  return html;
}

/** Combine δ and s_δ side-by-side into one tight [u×2] vector table */
function deltaPairMatrixHtml(theme: WordTheme, suffix: string, core: AdjustmentCoreResult, decimals = 5): string {
  const mat: Matrix = core.delta.map((r, i) => [r[0], core.sDelta[i][0]]);
  return matrixHtml({
    theme,
    title: `δ${suffix} i s_δ${suffix}`,
    formula: "δ = −Qₓu, s_δ = s₀√q_x",
    matrix: mat,
    rowLabels: core.colLabels,
    colLabels: [`δ${suffix}`, `s_δ${suffix}`],
    decimals,
  });
}

/** Combined v + redundancija + Baarda + Pope table (one row per observation, zero repetition!) */
function unifiedResidualsAndTestsHtml(
  theme: WordTheme,
  title: string,
  core: AdjustmentCoreResult,
  out: OutlierReport
): string {
  const rows = core.assessment.map((r, i) => {
    const o = out.rows[i];
    return [
      String(r.idx),
      r.label,
      r.unit === '"' ? `${r.v.toFixed(3)}"` : `${r.v.toFixed(4)}m`,
      fmtNum(r.qvv, 2, true),
      r.r.toFixed(3),
      r.vBar.toFixed(2),
      o.baardaW.toFixed(2),
      o.baardaFlag ? "VAN" : "OK",
      o.popeTau.toFixed(2),
      o.popeFlag ? "VAN" : "OK",
    ];
  });
  return simpleTableHtml(
    theme,
    `${title} | vᵀPv=${core.vTPv.toFixed(3)}, f=${core.f}, s₀=${core.s0.toFixed(3)}, w_k=${out.baardaCrit.toFixed(2)}, τ_k=${out.popeTauCrit.toFixed(2)}`,
    ["Br", "Mjerenje", "v", "q_vv", "rᵢ", "v̄", "wᵢ", "B", "τᵢ", "P"],
    rows,
    [0, 2, 3, 4, 5, 6, 8]
  );
}

function compactDetHtml(theme: WordTheme, label: string, det: DeterministicReport): string {
  const rows = [
    ...det.rows.map((r) => [r.name, r.value, r.passed ? "OK" : "X"]),
    [
      "χ² (95%)",
      `${det.chi2.vTPv.toFixed(2)} ∈ [${det.chi2.chi2Low95.toFixed(1)}, ${det.chi2.chi2High95.toFixed(1)}]`,
      det.chi2.pass95 ? "OK" : "X",
    ],
  ];
  if (det.loops.length > 0) {
    for (const l of det.loops) {
      rows.push([`Petlja ${l.label}`, `${l.closureMm.toFixed(1)} mm (≤${l.limitMm.toFixed(1)})`, l.passed ? "OK" : "X"]);
    }
  }
  return simpleTableHtml(theme, `Kontrole (${label})`, ["Kontrola", "Vrijednost", "St"], rows, [1]);
}

function compactEllipsesHtml(theme: WordTheme, title: string, report: ErrorEllipseReport): string {
  const absHtml = simpleTableHtml(
    theme,
    `Aps. elipse — ${title}`,
    ["Tačka", "s_x", "s_y", "A", "B", "φ°", "A₉₅", "B₉₅"],
    report.absolute.map((e) => [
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
  if (report.relative.length === 0) return absHtml;
  const relHtml = simpleTableHtml(
    theme,
    `Rel. elipse [mm]`,
    ["Par", "A", "B", "φ°", "s_d"],
    report.relative.map((e) => [
      `${e.from}-${e.to}`,
      e.aMm.toFixed(1),
      e.bMm.toFixed(1),
      e.phiDeg.toFixed(1),
      e.sdMm.toFixed(1),
    ]),
    [1, 2, 3, 4]
  );
  return rowLayout([
    { html: absHtml, width: "60%" },
    { html: relHtml, width: "40%" },
  ]);
}

/** Compact terrestrial model matrices paired side-by-side (NO 25×25 diagonal bloat!) */
function compactTerrestrialModelHtml(
  theme: WordTheme,
  suffix: string,
  core: AdjustmentCoreResult,
  det: DeterministicReport,
  out: OutlierReport,
  ell: ErrorEllipseReport | null,
  nSci = true
): string {
  let html = "";

  // Row 1: A | w
  html += rowLayout([
    {
      html: matrixHtml({
        theme,
        title: `A${suffix}`,
        formula: "v = Aδ + w",
        matrix: core.A,
        rowLabels: core.obsLabels,
        colLabels: core.colLabels,
        decimals: 3,
      }),
      width: "84%",
    },
    {
      html: matrixHtml({
        theme,
        title: `w${suffix}`,
        matrix: core.w,
        rowLabels: core.obsLabels,
        colLabels: ["w"],
        cellFormatter: (v, r) => (core.obsUnits[r] === '"' ? `${v.toFixed(3)}"` : `${v.toFixed(4)}m`),
      }),
      width: "16%",
    },
  ]);

  // Row 2: N | u
  html += rowLayout([
    {
      html: matrixHtml({
        theme,
        title: `N${suffix}`,
        formula: "N = AᵀPA",
        matrix: core.N,
        rowLabels: core.colLabels,
        colLabels: core.colLabels,
        alwaysSci: nSci,
        decimals: 2,
        highlightDiag: true,
      }),
      width: "82%",
    },
    {
      html: matrixHtml({
        theme,
        title: `u${suffix}`,
        formula: "AᵀPw",
        matrix: core.uVec,
        rowLabels: core.colLabels,
        colLabels: ["u"],
        alwaysSci: nSci,
      }),
      width: "18%",
    },
  ]);

  // Free network datum matrices if slobodna
  if (core.datumMode === "slobodna" && core.G && core.M && core.Minv) {
    html += rowLayout([
      {
        html: matrixHtml({
          theme,
          title: `G${suffix}`,
          formula: "Gᵀδ=0",
          matrix: core.G,
          rowLabels: core.colLabels,
          colLabels: core.gLabels,
          decimals: 2,
        }),
        width: "35%",
      },
      {
        html: matrixHtml({
          theme,
          title: `M${suffix}`,
          formula: "N+GGᵀ",
          matrix: core.M,
          rowLabels: core.colLabels,
          colLabels: core.colLabels,
          alwaysSci: true,
          highlightDiag: true,
        }),
        width: "65%",
      },
    ]);
    html += matrixHtml({
      theme,
      title: `M${suffix}⁻¹`,
      matrix: core.Minv,
      rowLabels: core.colLabels,
      colLabels: core.colLabels,
      alwaysSci: true,
      highlightDiag: true,
    });
  }

  // Row 3: Qx | [δ, s_δ]
  html += rowLayout([
    {
      html: matrixHtml({
        theme,
        title: `Qₓ${suffix}`,
        formula: core.datumMode === "prisila" ? "N⁻¹" : "M⁻¹NM⁻¹",
        matrix: core.Qx,
        rowLabels: core.colLabels,
        colLabels: core.colLabels,
        alwaysSci: true,
        highlightDiag: true,
      }),
      width: "76%",
    },
    {
      html: deltaPairMatrixHtml(theme, suffix, core, 5),
      width: "24%",
    },
  ]);

  // Row 4: Unified residuals + Baarda/Pope | Controls
  html += rowLayout([
    {
      html: unifiedResidualsAndTestsHtml(theme, `v${suffix} / Baarda / Pope`, core, out),
      width: "64%",
    },
    {
      html: compactDetHtml(theme, suffix || "3D", det),
      width: "36%",
    },
  ]);

  if (ell) {
    html += compactEllipsesHtml(theme, suffix || "3D", ell);
  }

  return html;
}

/**
 * Ultra-compact post-elimination section:
 * ONLY prints iteration log + essential matrices (N*, u*, Qx*, δ*, s_δ*, v*, Baarda, Pope).
 */
function compactEliminationHtml(
  theme: WordTheme,
  label: string,
  suffix: string,
  elim: OutlierEliminationReport | undefined,
  nSci = true
): string {
  if (!elim || !elim.finalCore || !elim.finalDet || !elim.finalOutliers) {
    return "";
  }
  const fc = elim.finalCore;
  let html = simpleTableHtml(
    theme,
    `Nakon izbačenog mjerenja (${elim.removedLabels.join(", ")}) — ${label}`,
    ["Iter", "Izbačeno", "v prije", "wᵢ", "τᵢ", "f", "s₀"],
    elim.iterations.map((it) => [
      String(it.iteration),
      it.removedLabel,
      it.removedUnit === '"' ? `${it.removedV.toFixed(3)}"` : `${it.removedV.toFixed(4)}m`,
      it.baardaW.toFixed(2),
      it.popeTau.toFixed(2),
      `${it.prevF}→${it.nextF}`,
      `${it.prevS0.toFixed(3)}→${it.nextS0.toFixed(3)}`,
    ]),
    [0, 2, 3, 4]
  );

  html += rowLayout([
    {
      html: matrixHtml({
        theme,
        title: `N${suffix}*`,
        formula: "A*ᵀP*A*",
        matrix: fc.N,
        rowLabels: fc.colLabels,
        colLabels: fc.colLabels,
        alwaysSci: nSci,
        decimals: 2,
        highlightDiag: true,
      }),
      width: "78%",
    },
    {
      html: matrixHtml({
        theme,
        title: `u${suffix}*`,
        formula: "A*ᵀP*w*",
        matrix: fc.uVec,
        rowLabels: fc.colLabels,
        colLabels: ["u*"],
        alwaysSci: nSci,
      }),
      width: "22%",
    },
  ]);

  html += rowLayout([
    {
      html: matrixHtml({
        theme,
        title: `Qₓ${suffix}*`,
        formula: fc.datumMode === "prisila" ? "(N*)⁻¹" : "(M*)⁻¹N*(M*)⁻¹",
        matrix: fc.Qx,
        rowLabels: fc.colLabels,
        colLabels: fc.colLabels,
        alwaysSci: true,
        highlightDiag: true,
      }),
      width: "74%",
    },
    {
      html: deltaPairMatrixHtml(theme, `${suffix}*`, fc, 5),
      width: "26%",
    },
  ]);

  html += rowLayout([
    {
      html: unifiedResidualsAndTestsHtml(theme, `v${suffix}* / Baarda* / Pope*`, fc, elim.finalOutliers),
      width: "65%",
    },
    {
      html: compactDetHtml(theme, `${label}*`, elim.finalDet),
      width: "35%",
    },
  ]);

  return html;
}

function wrapWordDoc(theme: WordTheme, bodyHtml: string, docTitle: string): string {
  return `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${esc(docTitle)}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page WordSection1 {
      size: 210mm 297mm;
      mso-page-orientation: portrait;
      margin: 8mm 8mm 8mm 20mm;
      mso-header-margin: 4mm;
      mso-footer-margin: 4mm;
    }
    div.WordSection1 { page: WordSection1; }
    body {
      font-family: ${theme.fontFamily};
      font-size: 6pt;
      line-height: 1.05;
      color: #000000;
      margin: 0;
      padding: 0;
    }
    table { font-family: ${theme.fontFamily}; font-size: 6pt; color: #000000; }
    h1 {
      font-size: 8.5pt;
      margin: 0 0 1pt 0;
      color: #000000;
      text-align: ${theme.titleAlign};
    }
    h2 {
      font-size: 7pt;
      margin: 5pt 0 2pt 0;
      padding-bottom: 1pt;
      border-bottom: ${theme.sectionDivider};
      color: #000000;
      text-align: ${theme.titleAlign};
    }
  </style>
</head>
<body><div class="WordSection1">${bodyHtml}</div></body>
</html>`;
}

function triggerWordDownload(html: string, fileName: string) {
  const blob = new Blob(["\ufeff", html], {
    type: "application/msword;charset=utf-8",
  });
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

export function export3DExerciseToWord(params: {
  datasetId: "vjezba6" | "vjezba7" | "vjezba8";
  rawDataset: TerrestrialDataset;
  activeDataset: TerrestrialDataset;
  kValue: number;
  res3D: Terrestrial3DResult;
  split1D2D: Split1D2DResult;
  elim3?: OutlierEliminationReport;
  elim2?: OutlierEliminationReport;
  elim1TG?: OutlierEliminationReport;
  elim1T?: OutlierEliminationReport;
  elim1G?: OutlierEliminationReport;
}) {
  const {
    datasetId,
    rawDataset,
    activeDataset,
    kValue,
    res3D,
    split1D2D,
    elim3,
    elim2,
    elim1TG,
    elim1T,
    elim1G,
  } = params;

  const seed = datasetId === "vjezba6" ? 0 : datasetId === "vjezba7" ? 1 : 2;
  const theme = pickWordTheme(kValue, seed);

  let body = `<h1>${esc(activeDataset.title)} — ${esc(activeDataset.subtitle)}${
    datasetId === "vjezba6" ? ` (k = ${kValue})` : ""
  }</h1>`;

  // Compact 1-line summary bar
  body += simpleTableHtml(
    theme,
    "",
    ["Datum", "n (3D)", "u (3D)", "f (3D)", "vᵀPv (3D)", "s₀ (3D)", "s₀ (2D)", "s₀ (1D T+G)", "s₀ (1D T)", "s₀ (1D G)"],
    [
      [
        res3D.datumMode === "prisila" ? "prisila 1,2,3" : "slobodna",
        String(res3D.n),
        String(res3D.u),
        String(res3D.f),
        res3D.vTPv.toFixed(3),
        res3D.s0.toFixed(3),
        split1D2D.res2D.s0.toFixed(3),
        split1D2D.res1DTG.s0.toFixed(3),
        split1D2D.res1DT.s0.toFixed(3),
        split1D2D.res1DG.s0.toFixed(3),
      ],
    ],
    [1, 2, 3, 4, 5, 6, 7, 8, 9]
  );

  // 1. Inputs (side-by-side for Vjezba 6)
  body += `<h2>1. Ulazni podaci</h2>`;
  if (datasetId === "vjezba6") {
    body += rowLayout([
      {
        html:
          simpleTableHtml(
            theme,
            "Izvorne koordinate",
            ["T", "y [m]", "x [m]", "H [m]", "St"],
            rawDataset.points.map((p) => [p.name, p.y.toFixed(3), p.x.toFixed(3), p.h.toFixed(3), p.status === "data" ? "D" : "N"]),
            [1, 2, 3]
          ) +
          simpleTableHtml(
            theme,
            "Izvorne dužine, Δh i Z (DD.MMSS)",
            ["Od–Do", "d [m]", "Od–Do", "Δh [m]", "Od–Do", "Z (DMS)"],
            rawDataset.distances.map((d, i) => [
              `${d.from}-${d.to}`,
              d.s.toFixed(3),
              `${rawDataset.heightDiffs[i].from}-${rawDataset.heightDiffs[i].to}`,
              rawDataset.heightDiffs[i].dh.toFixed(3),
              `${rawDataset.zeniths[i].from}-${rawDataset.zeniths[i].to}`,
              degToDms(rawDataset.zeniths[i].deg, 0),
            ]),
            [1, 3, 5]
          ),
        width: "50%",
      },
      {
        html:
          simpleTableHtml(
            theme,
            `Sračunate koordinate (k = ${kValue})`,
            ["T", "y' [m]", "x' [m]", "H' [m]", "St"],
            activeDataset.points.map((p) => [p.name, p.y.toFixed(3), p.x.toFixed(3), p.h.toFixed(3), p.status === "data" ? "D" : "N"]),
            [1, 2, 3]
          ) +
          simpleTableHtml(
            theme,
            `Sračunate dužine i Δh (k = ${kValue})`,
            ["Od–Do", "d' [m]", "Od–Do", "Δh' [m]", "Od–Do", "Z [°]"],
            activeDataset.distances.map((d, i) => [
              `${d.from}-${d.to}`,
              d.s.toFixed(3),
              `${activeDataset.heightDiffs[i].from}-${activeDataset.heightDiffs[i].to}`,
              activeDataset.heightDiffs[i].dh.toFixed(3),
              `${activeDataset.zeniths[i].from}-${activeDataset.zeniths[i].to}`,
              activeDataset.zeniths[i].deg.toFixed(5),
            ]),
            [1, 3, 5]
          ),
        width: "50%",
      },
    ]);
  } else {
    body += simpleTableHtml(
      theme,
      "Koordinate tačaka [m]",
      ["Tačka", "Y [m]", "X [m]", "H [m]", "Status"],
      activeDataset.points.map((p) => [p.name, p.y.toFixed(3), p.x.toFixed(3), p.h.toFixed(3), p.status]),
      [1, 2, 3]
    );
  }

  // Približne + diag(Q) + diag(P) + w merged into ONE table
  body += simpleTableHtml(
    theme,
    "Približne vrijednosti, Q = diag(σᵢ²), P = diag(pᵢ), w = f(x⁰) − l",
    ["Br", "Vrsta", "Od-Do", "d⁰", "s⁰", "ν⁰°", "Z⁰°", "qᵢ=σᵢ²", "pᵢ", "w"],
    res3D.approxRows.map((r, i) => [
      String(r.idx),
      r.kind,
      `${r.from}-${r.to}`,
      r.d.toFixed(3),
      r.s.toFixed(3),
      r.nu0Deg.toFixed(4),
      r.z0Deg.toFixed(4),
      res3D.Q[i][i].toExponential(2).toUpperCase(),
      r.p >= 100 ? r.p.toFixed(1) : r.p.toFixed(4),
      r.unit === '"' ? `${r.w.toFixed(2)}"` : `${r.w.toFixed(4)}m`,
    ]),
    [0, 3, 4, 5, 6, 7, 8, 9]
  );

  // 2. 3D model
  const det3 = computeDeterministicChecks(res3D, activeDataset.heightDiffs);
  const out3 = computeOutlierTests(res3D, false);
  const ell3 = computeErrorEllipses({
    points: activeDataset.points,
    colLabels: res3D.colLabels,
    Qx: res3D.Qx,
    s0: res3D.s0,
    fixedIds: activeDataset.defaultFixed,
    datumMode: res3D.datumMode,
  });

  body += `<h2>2. 3D izravnanje</h2>`;
  body += compactTerrestrialModelHtml(theme, "", res3D, det3, out3, ell3);
  body += rowLayout([
    {
      html: simpleTableHtml(
        theme,
        "Izravnate koordinate (3D)",
        ["T", "δx", "δy", "δH", "s_x", "s_y", "s_H", "X̂ [m]", "Ŷ [m]", "Ĥ [m]"],
        res3D.coords.map((c) => [
          c.name,
          c.dxMm.toFixed(1),
          c.dyMm.toFixed(1),
          c.dhMm.toFixed(1),
          c.sxMm.toFixed(1),
          c.syMm.toFixed(1),
          c.shMm.toFixed(1),
          c.xHat.toFixed(4),
          c.yHat.toFixed(4),
          c.hHat.toFixed(4),
        ]),
        [1, 2, 3, 4, 5, 6, 7, 8, 9]
      ),
      width: "68%",
    },
    {
      html: simpleTableHtml(
        theme,
        "Orijentacije (3D)",
        ["St", "o⁰ (DMS)", "δo\"", "s\"", "ô (DMS)"],
        res3D.orientations.map((o) => [String(o.stationId), o.o0Dms, o.doSec.toFixed(2), o.sDoSec.toFixed(2), o.oHatDms]),
        [2, 3]
      ),
      width: "32%",
    },
  ]);
  body += compactEliminationHtml(theme, "3D", "", elim3);

  // 3. 3D -> 2D
  const det2 = computeDeterministicChecks(split1D2D.res2D);
  const out2 = computeOutlierTests(split1D2D.res2D, false);
  const ell2 = computeErrorEllipses({
    points: activeDataset.points,
    colLabels: split1D2D.res2D.colLabels,
    Qx: split1D2D.res2D.Qx,
    s0: split1D2D.res2D.s0,
    fixedIds: activeDataset.defaultFixed,
    datumMode: split1D2D.res2D.datumMode,
  });

  body += `<h2>3. Prelaz 3D → 2D</h2>`;
  body += rowLayout([
    {
      html: simpleTableHtml(
        theme,
        "Redukcija d = s·sin Z (7-24)",
        ["Od-Do", "s [m]", "Z°", "σ_s mm", "d [m]", "σ_d mm"],
        split1D2D.reductionRows.map((r) => [
          `${r.from}-${r.to}`,
          r.s.toFixed(3),
          r.zDeg.toFixed(5),
          (r.sigmaS * 1000).toFixed(2),
          r.d.toFixed(3),
          (r.sigmaD * 1000).toFixed(2),
        ]),
        [1, 2, 3, 4, 5]
      ),
      width: "52%",
    },
    {
      html: simpleTableHtml(
        theme,
        "diag(Q₂D) i diag(P₂D)",
        ["Mj.", "qᵢ", "pᵢ"],
        split1D2D.res2D.obsLabels.map((lbl, i) => [
          lbl,
          split1D2D.res2D.Q[i][i].toExponential(2).toUpperCase(),
          split1D2D.res2D.P[i][i] >= 100
            ? split1D2D.res2D.P[i][i].toFixed(1)
            : split1D2D.res2D.P[i][i].toFixed(4),
        ]),
        [1, 2]
      ),
      width: "48%",
    },
  ]);
  body += compactTerrestrialModelHtml(theme, "₂D", split1D2D.res2D, det2, out2, ell2);
  body += compactEliminationHtml(theme, "2D", "₂D", elim2);

  // 4. 3D -> 1D (T+G, then samo T | samo G side-by-side)
  const det1TG = computeDeterministicChecks(split1D2D.res1DTG, activeDataset.heightDiffs);
  const out1TG = computeOutlierTests(split1D2D.res1DTG, false);
  const det1T = computeDeterministicChecks(split1D2D.res1DT);
  const out1T = computeOutlierTests(split1D2D.res1DT, false);
  const det1G = computeDeterministicChecks(split1D2D.res1DG, activeDataset.heightDiffs);
  const out1G = computeOutlierTests(split1D2D.res1DG, false);

  body += `<h2>4. Prelaz 3D → 1D (T+G, samo T, samo G)</h2>`;
  body += rowLayout([
    {
      html: simpleTableHtml(
        theme,
        "Trig. Δh = s·cos Z (7-24)",
        ["Od-Do", "Δh [m]", "σ_Δh mm", "p_T"],
        split1D2D.reductionRows.map((r, i) => [
          `${r.from}-${r.to}`,
          r.dh.toFixed(3),
          (r.sigmaDh * 1000).toFixed(2),
          split1D2D.res1DTG.P[i][i].toFixed(1),
        ]),
        [1, 2, 3]
      ),
      width: "45%",
    },
    {
      html: matrixHtml({
        theme,
        title: "N₁D (T+G)",
        formula: "AᵀPA",
        matrix: split1D2D.res1DTG.N,
        rowLabels: split1D2D.res1DTG.colLabels,
        colLabels: split1D2D.res1DTG.colLabels,
        decimals: 1,
        highlightDiag: true,
      }),
      width: "22%",
    },
    {
      html: matrixHtml({
        theme,
        title: "u₁D (T+G)",
        matrix: split1D2D.res1DTG.uVec,
        rowLabels: split1D2D.res1DTG.colLabels,
        colLabels: ["u"],
        decimals: 2,
      }),
      width: "13%",
    },
    {
      html: deltaPairMatrixHtml(theme, "₁D(T+G)", split1D2D.res1DTG, 5),
      width: "20%",
    },
  ]);

  body += rowLayout([
    {
      html: unifiedResidualsAndTestsHtml(theme, "1D (T+G)", split1D2D.res1DTG, out1TG),
      width: "65%",
    },
    {
      html: compactDetHtml(theme, "1D T+G", det1TG),
      width: "35%",
    },
  ]);
  body += compactEliminationHtml(theme, "1D T+G", "₁D(T+G)", elim1TG, false);

  // Side-by-side 1D samo T and 1D samo G!
  body += rowLayout([
    {
      html:
        `<div style="font-size:6pt;font-weight:bold;color:${theme.accentColor};margin-top:2pt;">1D: samo T</div>` +
        rowLayout([
          {
            html: matrixHtml({
              theme,
              title: "N_T",
              matrix: split1D2D.res1DT.N,
              rowLabels: split1D2D.res1DT.colLabels,
              colLabels: split1D2D.res1DT.colLabels,
              decimals: 1,
              highlightDiag: true,
            }),
            width: "52%",
          },
          { html: deltaPairMatrixHtml(theme, "_T", split1D2D.res1DT, 5), width: "48%" },
        ]) +
        unifiedResidualsAndTestsHtml(theme, "v_T", split1D2D.res1DT, out1T) +
        compactDetHtml(theme, "T", det1T) +
        compactEliminationHtml(theme, "1D T", "_T", elim1T, false),
      width: "50%",
    },
    {
      html:
        `<div style="font-size:6pt;font-weight:bold;color:${theme.accentColor};margin-top:2pt;">1D: samo G</div>` +
        rowLayout([
          {
            html: matrixHtml({
              theme,
              title: "N_G",
              matrix: split1D2D.res1DG.N,
              rowLabels: split1D2D.res1DG.colLabels,
              colLabels: split1D2D.res1DG.colLabels,
              decimals: 1,
              highlightDiag: true,
            }),
            width: "52%",
          },
          { html: deltaPairMatrixHtml(theme, "_G", split1D2D.res1DG, 5), width: "48%" },
        ]) +
        unifiedResidualsAndTestsHtml(theme, "v_G", split1D2D.res1DG, out1G) +
        compactDetHtml(theme, "G", det1G) +
        compactEliminationHtml(theme, "1D G", "_G", elim1G, false),
      width: "50%",
    },
  ]);

  // 5. Comparison
  body += `<h2>5. Poređenje 3D vs. 1D + 2D</h2>`;
  body += rowLayout([
    {
      html: simpleTableHtml(
        theme,
        "Priraštaji [mm]",
        ["Nep.", "3D", "1D+2D", "Razl.", "s 3D", "s 1D+2D"],
        split1D2D.comparison.map((r) => [
          r.label,
          r.v3dMm.toFixed(2),
          r.v12dMm.toFixed(2),
          r.diffMm.toFixed(2),
          r.s3dMm.toFixed(1),
          r.s12dMm.toFixed(1),
        ]),
        [1, 2, 3, 4, 5]
      ),
      width: "55%",
    },
    {
      html: simpleTableHtml(
        theme,
        "Ocjena tačnosti",
        ["Varijanta", "n", "u", "f", "vᵀPv", "s₀"],
        split1D2D.accuracySummary.map((r) => [
          r.variant,
          String(r.n),
          String(r.u),
          String(r.f),
          r.vTPv.toFixed(3),
          r.s0.toFixed(3),
        ]),
        [1, 2, 3, 4, 5]
      ),
      width: "45%",
    },
  ]);

  const fileName =
    datasetId === "vjezba6"
      ? `Vjezba_6_k${String(kValue).replace(".", "_")}.doc`
      : `${activeDataset.title.replace(/\s+/g, "_")}.doc`;

  triggerWordDownload(wrapWordDoc(theme, body, activeDataset.title), fileName);
}

export function exportGNSSToWord(params: {
  title: string;
  subtitle: string;
  res: GNSSResult;
  fixedIds: number[];
  points: { id: number; name: string; x: number; y: number; z: number; status: string }[];
  elim?: OutlierEliminationReport;
}) {
  const { title, subtitle, res, fixedIds, points, elim } = params;
  const theme = pickWordTheme(res.datumMode === "prisila" ? 3 : 7, 9);

  const det = computeDeterministicChecks(res);
  const out = computeOutlierTests(res, true);
  const ell = computeErrorEllipses({
    points,
    colLabels: res.colLabels,
    Qx: res.Qx,
    s0: res.s0,
    fixedIds,
    datumMode: res.datumMode,
    xPrefix: "X",
    yPrefix: "Y",
    hPrefix: "Z",
  });

  let body = `<h1>${esc(title)} — ${esc(subtitle)} (${res.datumMode})</h1>`;
  body += simpleTableHtml(
    theme,
    "",
    ["Datum", "n", "u", "d", "f", "vᵀPv", "s₀"],
    [[res.datumMode, String(res.n), String(res.u), String(res.d), String(res.f), res.vTPv.toFixed(3), res.s0.toFixed(3)]],
    [1, 2, 3, 4, 5, 6]
  );

  // 3x3 blocks packed in 3-up rows (no giant 15x15 sparse tables!)
  body += `<h2>1. Blokovi Q_k i P_k = Q_k⁻¹ (3×3)</h2>`;
  for (let i = 0; i < res.vectorInversions.length; i += 2) {
    const slice = res.vectorInversions.slice(i, i + 2);
    body += rowLayout(
      slice.map((v) => ({
        html: rowLayout([
          {
            html: matrixHtml({
              theme,
              title: `Q_${v.label}`,
              matrix: v.Qm,
              rowLabels: ["ΔX", "ΔY", "ΔZ"],
              colLabels: ["ΔX", "ΔY", "ΔZ"],
              alwaysSci: true,
              highlightDiag: true,
            }),
            width: "50%",
          },
          {
            html: matrixHtml({
              theme,
              title: `P_${v.label}`,
              matrix: v.P,
              rowLabels: ["ΔX", "ΔY", "ΔZ"],
              colLabels: ["ΔX", "ΔY", "ΔZ"],
              decimals: 0,
              highlightDiag: true,
            }),
            width: "50%",
          },
        ]),
        width: "50%",
      }))
    );
  }

  body += `<h2>2. Izravnanje GNSS mreže</h2>`;
  if (res.colLabels.length > 10) {
    // 15-column free network: full portrait width for square/wide matrices, narrow vectors paired side-by-side
    body += matrixHtml({
      theme,
      title: "A",
      formula: "v = Aδ + w",
      matrix: res.A,
      rowLabels: res.obsLabels,
      colLabels: res.colLabels,
      decimals: 0,
    });
    body += matrixHtml({
      theme,
      title: "N",
      formula: "AᵀPA",
      matrix: res.N,
      rowLabels: res.colLabels,
      colLabels: res.colLabels,
      decimals: 0,
      highlightDiag: true,
    });
    if (res.datumMode === "slobodna" && res.G && res.M && res.Minv) {
      body += matrixHtml({
        theme,
        title: "M = N + GGᵀ",
        matrix: res.M,
        rowLabels: res.colLabels,
        colLabels: res.colLabels,
        decimals: 0,
        highlightDiag: true,
      });
      body += matrixHtml({
        theme,
        title: "M⁻¹",
        matrix: res.Minv,
        rowLabels: res.colLabels,
        colLabels: res.colLabels,
        alwaysSci: true,
        highlightDiag: true,
      });
    }
    body += matrixHtml({
      theme,
      title: "Q_δ",
      formula: res.datumMode === "prisila" ? "N⁻¹" : "M⁻¹NM⁻¹",
      matrix: res.Qx,
      rowLabels: res.colLabels,
      colLabels: res.colLabels,
      alwaysSci: true,
      highlightDiag: true,
    });
    // Pack all narrow vectors side-by-side in one single portrait row!
    body += rowLayout([
      {
        html: matrixHtml({
          theme,
          title: "w [m]",
          matrix: res.w,
          rowLabels: res.obsLabels,
          colLabels: ["w"],
          decimals: 4,
        }),
        width: "28%",
      },
      {
        html: matrixHtml({
          theme,
          title: "u",
          formula: "AᵀPw",
          matrix: res.uVec,
          rowLabels: res.colLabels,
          colLabels: ["u"],
          decimals: 1,
        }),
        width: "24%",
      },
      {
        html: deltaPairMatrixHtml(theme, "", res, 4),
        width: "28%",
      },
      ...(res.G
        ? [
            {
              html: matrixHtml({
                theme,
                title: "G",
                formula: "Gᵀδ=0",
                matrix: res.G,
                rowLabels: res.colLabels,
                colLabels: res.gLabels,
                decimals: 0,
              }),
              width: "20%",
            },
          ]
        : []),
    ]);
  } else {
    body += rowLayout([
      {
        html: matrixHtml({
          theme,
          title: "A",
          formula: "v = Aδ + w",
          matrix: res.A,
          rowLabels: res.obsLabels,
          colLabels: res.colLabels,
          decimals: 0,
        }),
        width: "76%",
      },
      {
        html: matrixHtml({
          theme,
          title: "w [m]",
          matrix: res.w,
          rowLabels: res.obsLabels,
          colLabels: ["w"],
          decimals: 4,
        }),
        width: "24%",
      },
    ]);

    body += rowLayout([
      {
        html: matrixHtml({
          theme,
          title: "N",
          formula: "AᵀPA",
          matrix: res.N,
          rowLabels: res.colLabels,
          colLabels: res.colLabels,
          decimals: 0,
          highlightDiag: true,
        }),
        width: "76%",
      },
      {
        html: matrixHtml({
          theme,
          title: "u",
          formula: "AᵀPw",
          matrix: res.uVec,
          rowLabels: res.colLabels,
          colLabels: ["u"],
          decimals: 1,
        }),
        width: "24%",
      },
    ]);

    body += rowLayout([
      {
        html: matrixHtml({
          theme,
          title: "Q_δ",
          formula: res.datumMode === "prisila" ? "N⁻¹" : "M⁻¹NM⁻¹",
          matrix: res.Qx,
          rowLabels: res.colLabels,
          colLabels: res.colLabels,
          alwaysSci: true,
          highlightDiag: true,
        }),
        width: "70%",
      },
      {
        html: deltaPairMatrixHtml(theme, "", res, 4),
        width: "30%",
      },
    ]);
  }

  body += rowLayout([
    {
      html: unifiedResidualsAndTestsHtml(theme, "v / Baarda / Pope (GNSS)", res, out),
      width: "65%",
    },
    {
      html: compactDetHtml(theme, "GNSS", det),
      width: "35%",
    },
  ]);
  body += compactEllipsesHtml(theme, "GNSS XY", ell);
  body += compactEliminationHtml(theme, "GNSS", "", elim, false);

  triggerWordDownload(
    wrapWordDoc(theme, body, title),
    `Vjezba_9_GNSS_${res.datumMode}.doc`
  );
}
