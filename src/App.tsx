import React, { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Lock, Menu, X } from "lucide-react";
import {
  DEFAULT_TRANSFORM_PARAMS,
  TransformParams,
  VJEZBA_6_RAW,
  VJEZBA_8_PRIMJER2,
} from "./geodesy/datasets";
import { Vjezba3DView } from "./components/Vjezba3DView";
import { Vjezba7View } from "./components/Vjezba7View";
import { VjezbaGNSSView } from "./components/VjezbaGNSSView";

type ExerciseId = "vjezba6" | "vjezba7_1" | "vjezba7_2" | "vjezba8" | "vjezba9";

interface NavItem {
  id: ExerciseId;
  title: string;
  subtitle: string;
  meta?: string;
  locked?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "vjezba6",
    title: "Vježba 6",
    subtitle: "Samostalna zadaća br. 6 (transformacija za k)",
  },
  {
    id: "vjezba7_1",
    title: "Vježba 7 (7-1 1D nivelman)",
    subtitle: "Samostalna zadaća br. 7 — 1D nivelmanska mreža",
    meta: "7-1",
  },
  {
    id: "vjezba7_2",
    title: "Vježba 7 (7-2 2D mreža)",
    subtitle: "Samostalna zadaća br. 7 — 2D mreža (dužine i uglovi)",
    meta: "7-2",
  },
  {
    id: "vjezba8",
    title: "Vježba 8",
    subtitle: "Nije još završeno",
    meta: "zaključano",
    locked: true,
  },
  {
    id: "vjezba9",
    title: "Vježba 9",
    subtitle: "Nije još završeno",
    meta: "zaključano",
    locked: true,
  },
];

const STORAGE_EXERCISE_KEY = "nti_active_exercise_v1";
const STORAGE_K_KEY = "nti_vjezba6_k_v1";
const STORAGE_TRANSFORM_KEY = "nti_vjezba6_transform_v1";

function loadInitialExercise(): ExerciseId {
  try {
    const saved = window.localStorage.getItem(STORAGE_EXERCISE_KEY);
    if (saved === "vjezba7") return "vjezba7_1";
    if (
      saved === "vjezba6" ||
      saved === "vjezba7_1" ||
      saved === "vjezba7_2"
    ) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return "vjezba6";
}

function loadInitialK(): number {
  try {
    const saved = window.localStorage.getItem(STORAGE_K_KEY);
    if (saved !== null) {
      const n = Number(saved);
      if (Number.isFinite(n)) return n;
    }
  } catch {
    // ignore storage errors
  }
  return 0;
}

function loadInitialTransform(): TransformParams {
  try {
    const saved = window.localStorage.getItem(STORAGE_TRANSFORM_KEY);
    if (saved) {
      const p = JSON.parse(saved) as Partial<TransformParams>;
      return {
        offsetX: typeof p.offsetX === "number" && Number.isFinite(p.offsetX) ? p.offsetX : 1000,
        offsetY: typeof p.offsetY === "number" && Number.isFinite(p.offsetY) ? p.offsetY : 1000,
        scaleBase: typeof p.scaleBase === "number" && Number.isFinite(p.scaleBase) ? p.scaleBase : 1,
        divisor: typeof p.divisor === "number" && Number.isFinite(p.divisor) && p.divisor !== 0 ? p.divisor : 125,
        angleScale: typeof p.angleScale === "number" && Number.isFinite(p.angleScale) ? p.angleScale : 1,
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_TRANSFORM_PARAMS;
}

export function App() {
  const [activeExercise, setActiveExercise] = useState<ExerciseId>(loadInitialExercise);
  const [kValue, setKValue] = useState<number>(loadInitialK);
  const [transformParams, setTransformParams] = useState<TransformParams>(loadInitialTransform);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const exportFnRef = useRef<(() => void) | null>(null);

  const registerExport = useCallback((fn: (() => void) | null) => {
    exportFnRef.current = fn;
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_EXERCISE_KEY, activeExercise);
    } catch {
      // ignore
    }
  }, [activeExercise]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_K_KEY, String(kValue));
    } catch {
      // ignore
    }
  }, [kValue]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_TRANSFORM_KEY, JSON.stringify(transformParams));
    } catch {
      // ignore
    }
  }, [transformParams]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeExercise)!;

  const handleSelectExercise = (id: ExerciseId) => {
    const target = NAV_ITEMS.find((n) => n.id === id);
    if (target?.locked) return;
    setActiveExercise(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen bg-[#e6e6e6] text-black flex flex-col excel-shell">
      {/* Classic Excel green title bar */}
      <header className="no-print sticky top-0 z-30 h-10 bg-[#217346] text-white border-b border-[#185c37] px-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center justify-center w-7 h-7 border border-white/30 text-white hover:bg-[#185c37] cursor-pointer shrink-0"
            aria-label="Otvori meni vježbi"
            aria-expanded={drawerOpen}
          >
            <Menu className="w-4 h-4" />
          </button>
          <span className="text-[13px] font-semibold whitespace-nowrap truncate">
            Geodetsko_izravnanje.xlsx
          </span>
        </div>

        <div className="hidden md:flex items-center gap-2 text-xs text-white/90 min-w-0 truncate">
          <span className="font-semibold">{currentNav.title}</span>
          {currentNav.meta && <span>| {currentNav.meta}</span>}
        </div>

        <button
          type="button"
          onClick={() => exportFnRef.current?.()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-black bg-[#f3f3f3] border border-[#8c8c8c] hover:bg-white cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Štampaj (Word)</span>
        </button>
      </header>

      {/* Plain Excel-style sheet strip */}
      <div className="no-print bg-[#f3f3f3] border-b border-[#b4b4b4] px-3 flex items-end gap-0 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const active = activeExercise === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.locked}
              title={item.locked ? "Nije još završeno" : undefined}
              onClick={() => handleSelectExercise(item.id)}
              className={`px-3 py-1.5 text-xs border-r border-[#b4b4b4] whitespace-nowrap inline-flex items-center gap-1 ${
                item.locked
                  ? "bg-[#e3e3e3] text-[#8c8c8c] cursor-not-allowed opacity-75"
                  : active
                    ? "bg-white text-[#217346] font-bold border-t-2 border-t-[#217346] -mb-px pb-[7px] cursor-pointer"
                    : "bg-[#e9e9e9] text-black hover:bg-[#f8f8f8] cursor-pointer"
              }`}
            >
              {item.locked && <Lock className="w-3 h-3 shrink-0" />}
              <span>{item.title}</span>
            </button>
          );
        })}
      </div>

      {/* Simple left drawer menu */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="relative z-10 w-72 max-w-[85vw] bg-white h-full border-r border-[#8c8c8c] flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-label="Izbor vježbe"
          >
            <div className="h-10 px-3 bg-[#217346] text-white flex items-center justify-between">
              <span className="text-xs font-semibold">Izbor vježbe</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-6 h-6 inline-flex items-center justify-center hover:bg-[#185c37] cursor-pointer"
                aria-label="Zatvori meni"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto divide-y divide-[#d0d0d0]">
              {NAV_ITEMS.map((item) => {
                const active = activeExercise === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.locked}
                    onClick={() => handleSelectExercise(item.id)}
                    className={`w-full text-left px-3 py-2.5 ${
                      item.locked
                        ? "bg-[#f2f2f2] text-[#8c8c8c] cursor-not-allowed opacity-80"
                        : active
                          ? "bg-[#e2efda] text-black font-semibold cursor-pointer"
                          : "bg-white hover:bg-[#f3f3f3] text-black cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold inline-flex items-center gap-1.5">
                        {item.locked && <Lock className="w-3 h-3 shrink-0" />}
                        <span>{item.title}</span>
                      </span>
                      {item.meta && <span className="text-[11px]">{item.meta}</span>}
                    </div>
                    <div className={`text-[11px] font-normal mt-0.5 ${item.locked ? "text-[#8c8c8c]" : "text-[#333]"}`}>
                      {item.subtitle}
                    </div>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Spreadsheet worksheet area */}
      <main className="flex-1 w-full bg-white border-x border-[#b4b4b4] max-w-[1600px] mx-auto px-3 py-3">
        {activeExercise === "vjezba6" && (
          <Vjezba3DView
            key="vjezba6"
            datasetId="vjezba6"
            baseDataset={VJEZBA_6_RAW}
            kValue={kValue}
            onChangeK={setKValue}
            transformParams={transformParams}
            onChangeTransformParams={setTransformParams}
            onRegisterExport={registerExport}
          />
        )}
        {activeExercise === "vjezba7_1" && (
          <Vjezba7View
            key="vjezba7_1"
            mode="7-1"
            kValue={kValue}
            onChangeK={setKValue}
            onRegisterExport={registerExport}
          />
        )}
        {activeExercise === "vjezba7_2" && (
          <Vjezba7View
            key="vjezba7_2"
            mode="7-2"
            kValue={kValue}
            onChangeK={setKValue}
            onRegisterExport={registerExport}
          />
        )}
        {activeExercise === "vjezba8" && (
          <Vjezba3DView
            key="vjezba8"
            datasetId="vjezba8"
            baseDataset={VJEZBA_8_PRIMJER2}
            kValue={0}
            onChangeK={() => {}}
            onRegisterExport={registerExport}
          />
        )}
        {activeExercise === "vjezba9" && (
          <VjezbaGNSSView onRegisterExport={registerExport} />
        )}
      </main>
    </div>
  );
}

export default App;