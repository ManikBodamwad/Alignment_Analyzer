import { api } from "../api";
import { h, useEffect, useState } from "../lib/react-lite";
import {
  DemoAccuracyAuditReport,
  ScoringMethodologyReport,
  StakeholderSalienceDetail,
} from "../types";
import { evidenceClassBadge, priorityBadge } from "./badges";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  AwardIcon,
  CheckCircleIcon,
  DocumentIcon,
  PlayIcon,
  RotateCcwIcon,
  SearchIcon,
  ShieldIcon,
  SlidersIcon,
  SparklesIcon,
} from "./icons";

export function DemoStudioView(props: {
  companyId: number;
  assessmentPeriodId: number;
  onRefresh: () => void;
  onNavigate: (tab: string) => void;
}) {
  const { companyId, assessmentPeriodId, onRefresh, onNavigate } = props;

  const [subTab, setSubTab] = useState<"flow" | "weighting" | "accuracy">("flow");
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);

  const [auditReport, setAuditReport] = useState<DemoAccuracyAuditReport | null>(null);
  const [methodology, setMethodology] = useState<ScoringMethodologyReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Live Vector RAG interactive demo state
  const [ragDemoQuery, setRagDemoQuery] = useState<string>(
    "dual-class voting founder control and board audit oversight"
  );
  const [ragDemoHits, setRagDemoHits] = useState<any[]>([]);
  const [runningRag, setRunningRag] = useState<boolean>(false);

  // Interactive Mitchell-Agle-Wood attribute weights (alpha_P, alpha_L, alpha_U)
  const [alphaP, setAlphaP] = useState<number>(0.4);
  const [alphaL, setAlphaL] = useState<number>(0.3);
  const [alphaU, setAlphaU] = useState<number>(0.3);

  // Draft manual stakeholder weight overrides keyed by stakeholder_id
  const [draftWeights, setDraftWeights] = useState<Record<number, number>>({});
  const [showRequirementsTable, setShowRequirementsTable] = useState<boolean>(false);
  const [savingWeights, setSavingWeights] = useState<boolean>(false);

  const loadAllStudioData = async () => {
    if (!assessmentPeriodId) return;
    setLoading(true);
    try {
      const [auditData, methData] = await Promise.all([
        api.getDemoAudit(assessmentPeriodId),
        api.getScoringMethodology(assessmentPeriodId),
      ]);
      setAuditReport(auditData);
      setMethodology(methData);
      setAlphaP(methData.coefficients.alpha_power);
      setAlphaL(methData.coefficients.alpha_legitimacy);
      setAlphaU(methData.coefficients.alpha_urgency);

      const initialDrafts: Record<number, number> = {};
      for (const s of methData.stakeholders) {
        initialDrafts[s.stakeholder_id] = s.active_weight;
      }
      setDraftWeights(initialDrafts);
    } catch (err: any) {
      setStatusMsg(`Failed to load demo studio diagnostics: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllStudioData();
  }, [assessmentPeriodId]);

  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setInterval(() => {
      setActiveStageIdx((prev) => (prev + 1) % 6);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [autoPlay]);

  const handleRunLiveRagDemo = async (customQuery?: string) => {
    const q = (customQuery ?? ragDemoQuery).trim();
    if (!q || !assessmentPeriodId) return;
    if (customQuery !== undefined) setRagDemoQuery(customQuery);
    setRunningRag(true);
    try {
      const res = await api.searchChunks(q, companyId, assessmentPeriodId);
      setRagDemoHits(res.slice(0, 4));
    } finally {
      setRunningRag(false);
    }
  };

  const computeProjectedStakeholderWeight = (s: StakeholderSalienceDetail) => {
    const sumAlpha = Math.max(0.01, alphaP + alphaL + alphaU);
    const ap = alphaP / sumAlpha;
    const al = alphaL / sumAlpha;
    const au = alphaU / sumAlpha;
    const sal = ap * s.power + al * s.legitimacy + au * s.urgency;
    const w = 0.5 + ((sal - 1.0) / 4.0) * 1.5;
    return Math.max(0.5, Math.min(2.0, Math.round(w * 100) / 100));
  };

  const computeProjectedOverallScore = () => {
    if (!methodology) return null;
    let num = 0;
    let den = 0;
    for (const s of methodology.stakeholders) {
      if (s.alignment_score !== null && s.alignment_score !== undefined) {
        const w =
          draftWeights[s.stakeholder_id] !== undefined
            ? draftWeights[s.stakeholder_id]
            : s.active_weight;
        num += s.alignment_score * w;
        den += w;
      }
    }
    return den > 0 ? Math.round((num / den) * 10) / 10 : null;
  };

  const handleApplyCoefficients = async () => {
    if (!assessmentPeriodId) return;
    setSavingWeights(true);
    setStatusMsg(null);
    try {
      const updated = await api.updateScoringMethodology(assessmentPeriodId, {
        alpha_power: alphaP,
        alpha_legitimacy: alphaL,
        alpha_urgency: alphaU,
        preserve_manual_overrides: true,
        justification:
          "Updated Mitchell-Agle-Wood salience attribute coefficients during Weighting Lab session",
      });
      setMethodology(updated);
      const nextDrafts: Record<number, number> = {};
      for (const s of updated.stakeholders) {
        nextDrafts[s.stakeholder_id] = s.active_weight;
      }
      setDraftWeights(nextDrafts);
      setStatusMsg(
        `Applied salience coefficients (Power ${Math.round(
          updated.coefficients.alpha_power * 100
        )}%, Legitimacy ${Math.round(
          updated.coefficients.alpha_legitimacy * 100
        )}%, Urgency ${Math.round(
          updated.coefficients.alpha_urgency * 100
        )}%). Overall Score: ${updated.score_decomposition.overall_alignment_score}%`
      );
      await loadAllStudioData();
      onRefresh();
    } catch (err: any) {
      setStatusMsg(`Failed to apply coefficients: ${err.message}`);
    } finally {
      setSavingWeights(false);
    }
  };

  const handleSaveManualDraftWeights = async () => {
    if (!methodology) return;
    setSavingWeights(true);
    setStatusMsg(null);
    try {
      const changed = methodology.stakeholders.filter(
        (s) =>
          draftWeights[s.stakeholder_id] !== undefined &&
          Math.abs(draftWeights[s.stakeholder_id] - s.active_weight) >= 0.01
      );
      for (const s of changed) {
        await api.updateStakeholderWeight(
          s.stakeholder_id,
          draftWeights[s.stakeholder_id],
          undefined,
          undefined,
          `Classroom weighting sensitivity override (from ${s.active_weight}x to ${draftWeights[s.stakeholder_id]}x)`
        );
      }
      await loadAllStudioData();
      onRefresh();
      setStatusMsg(
        changed.length > 0
          ? `Saved ${changed.length} manual stakeholder weight override(s) to database & audit trail.`
          : "All draft weights match active database values."
      );
    } catch (err: any) {
      setStatusMsg(`Failed to save manual weights: ${err.message}`);
    } finally {
      setSavingWeights(false);
    }
  };

  const handleResetAllToTheory = async (stakeholderId?: number) => {
    if (!assessmentPeriodId) return;
    setSavingWeights(true);
    setStatusMsg(null);
    try {
      const updated = await api.resetWeightsToTheoryDefaults(
        assessmentPeriodId,
        stakeholderId
      );
      setMethodology(updated);
      const nextDrafts: Record<number, number> = {};
      for (const s of updated.stakeholders) {
        nextDrafts[s.stakeholder_id] = s.active_weight;
      }
      setDraftWeights(nextDrafts);
      await loadAllStudioData();
      onRefresh();
      setStatusMsg(
        stakeholderId
          ? `Reset stakeholder weight back to Mitchell-Agle-Wood theory default.`
          : `Reset all stakeholders and expectations to post-document theory defaults (${updated.score_decomposition.overall_alignment_score}% overall score).`
      );
    } catch (err: any) {
      setStatusMsg(`Reset failed: ${err.message}`);
    } finally {
      setSavingWeights(false);
    }
  };

  const salienceColor = (cls: string) => {
    if (cls === "Definitive")
      return "bg-[#fdeef0] text-[#c9182b] border-[#f9abb4]";
    if (cls === "Dominant")
      return "bg-[#e8f2fe] text-[#0066cc] border-[#b3d7ff]";
    if (cls === "Dependent")
      return "bg-[#fff7e6] text-[#b25e00] border-[#ffd580]";
    return "bg-[#f2f2f7] text-[#515154] border-[#d1d1d6]";
  };

  const projectedOverall = computeProjectedOverallScore();
  const stages = auditReport?.pipeline_stages || [];
  const activeStage = stages[activeStageIdx] || stages[0] || null;
  const activeAudit = auditReport?.active_period_audit;
  const bench = auditReport?.benchmark_suite;

  return (
    <div className="space-y-6 text-[#1d1d1f]">
      {/* Studio Banner */}
      <div className="apple-card p-6 stagger-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0071e3] mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-[#e8f2fe] border border-[#b3d7ff] uppercase tracking-wider">
              Live Classroom Presentation Mode
            </span>
            {auditReport ? (
              <span className="text-[#86868b]">
                {auditReport.company_name} — {auditReport.period_title}
              </span>
            ) : null}
          </div>
          <h2 className="text-xl font-bold text-[#1d1d1f] tracking-tight">
            Diagnostic Flow, Theory-Grounded Weighting &amp; Accuracy Studio
          </h2>
          <p className="text-xs text-[#515154] mt-1">
            Demonstrate the end-to-end 6-stage pipeline live, inspect Mitchell-Agle-Wood (1997) salience defaults vs. manual overrides, and run real-time ground-truth accuracy benchmarks.
          </p>
        </div>

        {/* Sub-tab Switcher Pills */}
        <div className="flex flex-wrap items-center gap-1 bg-[#f5f5f7] p-1 rounded-full border border-black/8 shrink-0">
          <button
            onClick={() => setSubTab("flow")}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
              subTab === "flow"
                ? "bg-[#0071e3] text-white shadow-sm"
                : "text-[#515154] hover:text-[#1d1d1f]"
            }`}
          >
            <PlayIcon className="w-3.5 h-3.5" />
            <span>1. Live Flow Walkthrough</span>
          </button>
          <button
            onClick={() => setSubTab("weighting")}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
              subTab === "weighting"
                ? "bg-[#0071e3] text-white shadow-sm"
                : "text-[#515154] hover:text-[#1d1d1f]"
            }`}
          >
            <SlidersIcon className="w-3.5 h-3.5" />
            <span>2. Theory Weighting Lab</span>
          </button>
          <button
            onClick={() => setSubTab("accuracy")}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
              subTab === "accuracy"
                ? "bg-[#0071e3] text-white shadow-sm"
                : "text-[#515154] hover:text-[#1d1d1f]"
            }`}
          >
            <AwardIcon className="w-3.5 h-3.5" />
            <span>3. Accuracy &amp; Ground Truth</span>
          </button>
        </div>
      </div>

      {statusMsg ? (
        <div className="apple-card p-4 bg-[#e8f2fe] border-[#b3d7ff] text-xs text-[#0066cc] font-semibold flex items-center justify-between gap-3 animate-fade-in">
          <span>{statusMsg}</span>
          <button
            onClick={() => setStatusMsg(null)}
            className="text-[11px] font-bold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {loading && !auditReport ? (
        <div className="apple-card p-12 text-center text-sm text-[#86868b]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#0071e3] animate-pulse inline-block mr-2" />
          Computing live pipeline trace, salience weights, and benchmark suite...
        </div>
      ) : null}

      {/* ===================================================================
          SUB-TAB 1: INTERACTIVE 6-STAGE FLOW WALKTHROUGH
         =================================================================== */}
      {subTab === "flow" && auditReport ? (
        <div className="space-y-6 stagger-2">
          {/* Interactive Stepper Controls */}
          <div className="apple-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1d1d1f]">
                  Interactive 6-Stage End-to-End Evidence Pipeline
                </h3>
                <p className="text-xs text-[#86868b] mt-0.5">
                  Click any stage below or use Next / Auto-Play to walk through live data for {auditReport.company_name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    setActiveStageIdx((i) => (i - 1 + stages.length) % Math.max(1, stages.length))
                  }
                  className="apple-btn-secondary"
                >
                  Previous
                </button>
                <button
                  onClick={() => setAutoPlay(!autoPlay)}
                  className={autoPlay ? "apple-btn-primary" : "apple-btn-secondary"}
                >
                  <PlayIcon className="w-3.5 h-3.5" />
                  <span>{autoPlay ? "Pause Auto-Tour" : "Auto-Play Tour"}</span>
                </button>
                <button
                  onClick={() =>
                    setActiveStageIdx((i) => (i + 1) % Math.max(1, stages.length))
                  }
                  className="apple-btn-primary"
                >
                  <span>Next Stage</span>
                  <ArrowRightIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 6 Stage Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {stages.map((st, idx) => {
                const isSel = idx === activeStageIdx;
                return (
                  <div
                    key={st.step}
                    onClick={() => {
                      setAutoPlay(false);
                      setActiveStageIdx(idx);
                    }}
                    className={`cursor-pointer p-3.5 rounded-2xl border transition flex flex-col justify-between ${
                      isSel
                        ? "bg-white border-[#0071e3] ring-2 ring-[#0071e3]/25 shadow-md"
                        : "bg-[#f5f5f7] border-black/8 hover:bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                          isSel
                            ? "bg-[#0071e3] text-white"
                            : "bg-white text-[#86868b] border border-black/8"
                        }`}
                      >
                        STAGE {st.step}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isSel ? "bg-[#34c759]" : "bg-[#d1d1d6]"
                        }`}
                      />
                    </div>
                    <div className="text-xs font-bold text-[#1d1d1f] leading-snug">
                      {st.title}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Stage Deep-Dive Panel */}
          {activeStage ? (
            <div className="apple-card p-6 space-y-5 animate-fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-black/8 pb-4">
                <div>
                  <div className="text-xs font-bold text-[#0071e3] uppercase tracking-wider">
                    Stage {activeStage.step} Live Walkthrough
                  </div>
                  <h3 className="text-lg font-bold text-[#1d1d1f] mt-0.5">
                    {activeStage.title}
                  </h3>
                  <p className="text-xs text-[#515154] mt-0.5">
                    {activeStage.subtitle}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {activeStageIdx === 0 ? (
                    <button onClick={() => onNavigate("documents")} className="apple-btn-secondary">
                      Open Filings Library
                    </button>
                  ) : null}
                  {activeStageIdx === 3 ? (
                    <button onClick={() => setSubTab("weighting")} className="apple-btn-primary">
                      Open Weighting Lab
                    </button>
                  ) : null}
                  {activeStageIdx === 4 ? (
                    <button onClick={() => onNavigate("matrix")} className="apple-btn-secondary">
                      Open Matrix Inspector
                    </button>
                  ) : null}
                  {activeStageIdx === 5 ? (
                    <button onClick={() => onNavigate("recommendations")} className="apple-btn-secondary">
                      Open All Reforms
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Stage 1: Documents */}
              {activeStageIdx === 0 ? (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8">
                      <div className="text-[#86868b] font-semibold">Documents Processed</div>
                      <div className="text-2xl font-bold text-[#1d1d1f] mt-1 tabular-nums">
                        {activeStage.metrics.documents_processed}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8">
                      <div className="text-[#86868b] font-semibold">Metadata Chunks Indexed</div>
                      <div className="text-2xl font-bold text-[#0071e3] mt-1 tabular-nums">
                        {activeStage.metrics.chunks_indexed}
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#eaf8ee] border border-[#a3e4b7]">
                      <div className="text-[#1d7334] font-semibold">Prompt-Injection Guard</div>
                      <div className="text-2xl font-bold text-[#1d7334] mt-1">
                        {activeStage.metrics.injection_flags} Flags
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {activeStage.highlights.map((doc: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-[#fbfbfd] border border-black/8 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5">
                          <DocumentIcon className="w-4 h-4 text-[#0071e3]" />
                          <span className="font-bold text-[#1d1d1f]">{doc.title}</span>
                          <span className="text-[#86868b]">{doc.category}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#e8f2fe] text-[#0066cc] font-mono text-[11px] font-bold">
                            {doc.file_type}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#eaf8ee] text-[#1d7334] font-semibold text-[11px]">
                            {doc.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Stage 2: Live Interactive Vector RAG */}
              {activeStageIdx === 1 ? (
                <div className="space-y-4 text-xs">
                  <div className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8 space-y-3">
                    <div className="font-bold text-[#1d1d1f] flex items-center gap-2">
                      <SearchIcon className="w-4 h-4 text-[#0071e3]" />
                      <span>Try Live Vector RAG Semantic Retrieval (Interactive Demo)</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={ragDemoQuery}
                        onInput={(e: any) => setRagDemoQuery(e.target.value)}
                        className="flex-1 bg-white border border-black/10 rounded-xl px-3.5 py-2 text-xs text-[#1d1d1f] focus:outline-none focus:border-[#0071e3]"
                      />
                      <button
                        onClick={() => handleRunLiveRagDemo()}
                        disabled={runningRag}
                        className="apple-btn-primary shrink-0"
                      >
                        {runningRag ? "Retrieving..." : "Query Vector Index"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        "dual-class voting founder control",
                        "teen safety privacy governance",
                        "European Commission DSA regulatory fine",
                      ].map((preset) => (
                        <button
                          key={preset}
                          onClick={() => handleRunLiveRagDemo(preset)}
                          className="px-3 py-1 rounded-full bg-white border border-black/10 text-[11px] text-[#0071e3] font-semibold hover:border-[#0071e3]"
                        >
                          Try: &ldquo;{preset}&rdquo;
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(ragDemoHits.length > 0 ? ragDemoHits : activeStage.highlights).map(
                      (hit: any, i: number) => (
                        <div
                          key={i}
                          className="p-4 rounded-2xl bg-[#fbfbfd] border border-black/8 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#1d1d1f]">
                              Page {hit.page_number} — {hit.section_heading}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#e8f2fe] text-[#0066cc] font-mono font-bold text-[11px] shrink-0">
                              {(hit.similarity_score * 100).toFixed(1)}% Sim
                            </span>
                          </div>
                          <p className="text-[#515154] leading-relaxed">
                            {(hit.content || hit.excerpt || "").slice(0, 220)}...
                          </p>
                        </div>
                      )
                    )}
                  </div>
                </div>
              ) : null}

              {/* Stage 3: Evidence Gate */}
              {activeStageIdx === 2 ? (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {Object.entries(activeStage.metrics.breakdown || {}).map(([k, v]: any) => (
                      <div key={k} className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8">
                        <div className="mb-1">{evidenceClassBadge(k)}</div>
                        <div className="text-2xl font-bold text-[#1d1d1f] tabular-nums mt-1">
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2.5">
                    {activeStage.highlights.map((ev: any, i: number) => (
                      <div
                        key={i}
                        className="p-4 rounded-2xl bg-[#fbfbfd] border border-black/8 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {evidenceClassBadge(ev.classification)}
                            <span className="font-bold text-[#1d1d1f]">
                              {ev.document_name} (p. {ev.page_number})
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              ev.verified
                                ? "bg-[#eaf8ee] text-[#1d7334] border-[#a3e4b7]"
                                : "bg-[#fff7e6] text-[#b25e00] border-[#ffd580]"
                            }`}
                          >
                            {ev.verified
                              ? `Verified in Source (${Math.round(ev.match_ratio * 100)}%)`
                              : "Cross-Chunk Fallback"}
                          </span>
                        </div>
                        <p className="italic text-[#515154] border-l-2 border-[#0071e3] pl-3">
                          &ldquo;{ev.quotation_preview}...&rdquo;
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Stage 4: Theory Salience Weighting Snapshot */}
              {activeStageIdx === 3 ? (
                <div className="space-y-4 text-xs">
                  <div className="p-4 rounded-2xl bg-[#e8f2fe] border border-[#b3d7ff] text-[#1d1d1f]">
                    <strong>Mitchell, Agle &amp; Wood (1997) Coefficients:</strong>{" "}
                    Power = {Math.round(activeStage.metrics.alpha_power * 100)}% | Legitimacy ={" "}
                    {Math.round(activeStage.metrics.alpha_legitimacy * 100)}% | Urgency ={" "}
                    {Math.round(activeStage.metrics.alpha_urgency * 100)}% • Manual Overrides Active:{" "}
                    <strong>{activeStage.metrics.manual_overrides}</strong>
                  </div>
                  <div className="space-y-2.5">
                    {activeStage.highlights.map((s: any) => (
                      <div
                        key={s.stakeholder_id}
                        className="p-4 rounded-2xl bg-[#fbfbfd] border border-black/8 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-[#1d1d1f]">{s.name}</span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${salienceColor(
                                s.salience_class
                              )}`}
                            >
                              {s.salience_class}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#86868b] mt-1">
                            P: {s.power} • L: {s.legitimacy} • U: {s.urgency} — {s.empirical_drivers}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="text-sm font-bold text-[#0071e3]">
                            Weight: {s.active_weight}x
                          </div>
                          <div className="text-[11px] text-[#86868b]">
                            Theory Default: {s.theory_default_weight}x
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Stage 5: Exact Deterministic Formula */}
              {activeStageIdx === 4 ? (
                <div className="space-y-4 text-xs">
                  <div className="p-5 rounded-2xl bg-[#f5f5f7] border border-black/8 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#0071e3]">
                      Live Deterministic Score Equation (Zero LLM Math)
                    </div>
                    <div className="font-mono text-sm font-bold text-[#1d1d1f] break-all">
                      Overall Alignment = {activeStage.metrics.active_numerator} /{" "}
                      {activeStage.metrics.active_denominator} ={" "}
                      <span className="text-[#0071e3]">
                        {activeStage.metrics.overall_alignment_score}%
                      </span>
                    </div>
                    <div className="text-[#515154]">
                      Evidence Coverage: <strong>{activeStage.metrics.evidence_coverage_pct}%</strong> • Excluded Insufficient Evidence cells:{" "}
                      <strong>{activeStage.metrics.excluded_insufficient_count}</strong> (never coerced to 0)
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeStage.highlights.map((row: any, i: number) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-xl bg-[#fbfbfd] border border-black/8 flex items-center justify-between"
                      >
                        <span className="font-bold text-[#1d1d1f]">{row.name}</span>
                        <span className="font-mono text-[#0071e3] font-bold tabular-nums">
                          {row.alignment_score}% × {row.active_weight}w = {row.weighted_contribution}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Stage 6: Reforms & Conflicts */}
              {activeStageIdx === 5 ? (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {Object.entries(activeStage.metrics.priority_breakdown || {}).map(
                      ([prio, cnt]: any) => (
                        <div key={prio} className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8">
                          <div className="mb-1">{priorityBadge(prio)}</div>
                          <div className="text-2xl font-bold text-[#1d1d1f] mt-1 tabular-nums">
                            {cnt}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {activeStage.highlights.map((r: any) => (
                      <div
                        key={r.id}
                        className="p-4 rounded-2xl bg-[#fbfbfd] border border-black/8 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5">
                          {priorityBadge(r.priority)}
                          <span className="font-bold text-[#1d1d1f]">{r.title}</span>
                        </div>
                        <span className="text-[11px] font-mono text-[#0066cc] font-semibold">
                          {r.dimension} • {r.evidence_count} citations
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ===================================================================
          SUB-TAB 2: THEORY-GROUNDED WEIGHTING LAB
         =================================================================== */}
      {subTab === "weighting" && methodology ? (
        <div className="space-y-6 stagger-2">
          {/* Academic Foundations & Exact Formulas */}
          <div className="apple-card p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#0071e3] uppercase tracking-wider">
                  Theoretical Grounding &amp; Empirical Calibration
                </div>
                <h3 className="text-lg font-bold text-[#1d1d1f] mt-0.5">
                  {methodology.theory_framework.primary_theory}
                </h3>
                <p className="text-xs text-[#515154] mt-1">
                  Supported by {methodology.theory_framework.supporting_theories.join(" • ")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  onClick={() => handleResetAllToTheory()}
                  disabled={savingWeights}
                  className="apple-btn-secondary"
                >
                  <RotateCcwIcon className="w-4 h-4 text-[#0071e3]" />
                  <span>Reset All to Theory Defaults</span>
                </button>
                <button
                  onClick={handleSaveManualDraftWeights}
                  disabled={savingWeights}
                  className="apple-btn-primary"
                >
                  <SparklesIcon className="w-4 h-4" />
                  <span>{savingWeights ? "Saving..." : "Save Manual Overrides"}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8 space-y-1.5">
                <div className="font-bold text-[#0071e3] uppercase tracking-wider text-[10px]">
                  1. Salience Weight Formula
                </div>
                <div className="font-mono text-[#1d1d1f] leading-relaxed">
                  {methodology.theory_framework.stakeholder_formula}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8 space-y-1.5">
                <div className="font-bold text-[#5856d6] uppercase tracking-wider text-[10px]">
                  2. Parameter / Requirement Materiality Formula
                </div>
                <div className="font-mono text-[#1d1d1f] leading-relaxed">
                  {methodology.theory_framework.requirement_formula}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-[#e8f2fe] border border-[#b3d7ff] space-y-1.5">
                <div className="font-bold text-[#0066cc] uppercase tracking-wider text-[10px]">
                  Live What-If Impact vs. Theory Baseline
                </div>
                <div className="flex items-baseline gap-4 mt-1">
                  <div>
                    <span className="text-2xl font-bold text-[#0071e3] font-mono tabular-nums">
                      {projectedOverall ?? "N/A"}%
                    </span>
                    <span className="text-[11px] text-[#515154] ml-1">Projected</span>
                  </div>
                  <div>
                    <span className="text-base font-bold text-[#1d1d1f] font-mono tabular-nums">
                      {methodology.score_decomposition.theory_baseline_score ?? "N/A"}%
                    </span>
                    <span className="text-[11px] text-[#515154] ml-1">Theory Default</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Global Attribute Coefficient Sliders */}
            <div className="p-4 rounded-2xl bg-[#fbfbfd] border border-black/8 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#1d1d1f]">
                    Global Attribute Emphasis Coefficients (Power, Legitimacy, Urgency)
                  </div>
                  <div className="text-[11px] text-[#86868b]">
                    Adjust how much each Mitchell-Agle-Wood attribute drives post-document default stakeholder weights (auto-normalized to 100%)
                  </div>
                </div>
                <button
                  onClick={handleApplyCoefficients}
                  disabled={savingWeights}
                  className="apple-btn-secondary shrink-0"
                >
                  Apply Attribute Coefficients to Un-overridden Stakeholders
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-white border border-black/8 space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>Power Coefficient</span>
                    <span className="font-mono text-[#0071e3]">{alphaP.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={alphaP}
                    onInput={(e: any) => setAlphaP(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div className="p-3 rounded-xl bg-white border border-black/8 space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>Legitimacy Coefficient</span>
                    <span className="font-mono text-[#5856d6]">{alphaL.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={alphaL}
                    onInput={(e: any) => setAlphaL(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div className="p-3 rounded-xl bg-white border border-black/8 space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>Urgency Coefficient</span>
                    <span className="font-mono text-[#c9182b]">{alphaU.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={alphaU}
                    onInput={(e: any) => setAlphaU(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Stakeholder Salience & Manual Override Matrix */}
          <div className="apple-card overflow-hidden">
            <div className="p-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#1d1d1f]">
                  Stakeholder Salience Matrix (Computed from {methodology.documents_analyzed} Filings / {methodology.chunks_analyzed} Chunks)
                </h3>
                <p className="text-xs text-[#86868b] mt-0.5">
                  Theory default weights are derived from P/L/U + documentary evidence; drag any weight slider to simulate and save manual overrides
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#f5f5f7] border border-black/8 text-xs font-mono font-bold">
                {methodology.manual_override_count} Manual Overrides
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8">
                    <th className="p-3.5 font-bold">Stakeholder &amp; Empirical Drivers</th>
                    <th className="p-3.5 font-bold">Salience Class</th>
                    <th className="p-3.5 font-bold text-center">P / L / U (1–5)</th>
                    <th className="p-3.5 font-bold text-center">Theory Default</th>
                    <th className="p-3.5 font-bold">Manual Weight Adjust</th>
                    <th className="p-3.5 font-bold text-right">Score &amp; Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {methodology.stakeholders.map((s) => {
                    const draftW =
                      draftWeights[s.stakeholder_id] !== undefined
                        ? draftWeights[s.stakeholder_id]
                        : s.active_weight;
                    const projectedW = computeProjectedStakeholderWeight(s);
                    const isModifiedDraft = Math.abs(draftW - s.theory_default_weight) >= 0.05;

                    return (
                      <tr key={s.stakeholder_id} className="hover:bg-black/[0.015] transition">
                        <td className="p-3.5 max-w-md">
                          <div className="font-bold text-[#1d1d1f]">{s.name}</div>
                          <div className="text-[11px] text-[#515154] mt-0.5 leading-snug">
                            {s.empirical_drivers}
                          </div>
                        </td>
                        <td className="p-3.5 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${salienceColor(
                              s.salience_class
                            )}`}
                          >
                            {s.salience_class}
                          </span>
                        </td>
                        <td className="p-3.5 text-center font-mono whitespace-nowrap">
                          <span className="font-bold text-[#0071e3]">{s.power}</span> /{" "}
                          <span className="font-bold text-[#5856d6]">{s.legitimacy}</span> /{" "}
                          <span className="font-bold text-[#c9182b]">{s.urgency}</span>
                        </td>
                        <td className="p-3.5 text-center font-mono font-bold whitespace-nowrap">
                          <span className="text-[#1d1d1f]">{s.theory_default_weight}x</span>
                          {Math.abs(projectedW - s.theory_default_weight) >= 0.01 ? (
                            <div className="text-[10px] text-[#0071e3]">
                              (Proj: {projectedW}x)
                            </div>
                          ) : null}
                        </td>
                        <td className="p-3.5 min-w-[190px]">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="range"
                              min="0.5"
                              max="3.0"
                              step="0.1"
                              value={draftW}
                              onInput={(e: any) =>
                                setDraftWeights({
                                  ...draftWeights,
                                  [s.stakeholder_id]: parseFloat(e.target.value),
                                })
                              }
                              className="flex-1"
                            />
                            <span className="font-mono font-bold text-[#0071e3] w-11 text-right tabular-nums">
                              {draftW.toFixed(2)}x
                            </span>
                          </div>
                        </td>
                        <td className="p-3.5 text-right whitespace-nowrap space-y-1">
                          <div className="font-mono font-bold text-[#1d1d1f] tabular-nums">
                            {s.alignment_score !== null ? `${s.alignment_score}%` : "N/A"}
                          </div>
                          <div>
                            {isModifiedDraft || s.is_manual_override ? (
                              <button
                                onClick={() => handleResetAllToTheory(s.stakeholder_id)}
                                className="px-2 py-0.5 rounded-full bg-[#fff7e6] text-[#b25e00] border border-[#ffd580] text-[10px] font-bold hover:bg-[#ffefc9]"
                                title="Click to restore Mitchell-Agle-Wood theory default"
                              >
                                Manual (Reset)
                              </button>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-[#eaf8ee] text-[#1d7334] border border-[#a3e4b7] text-[10px] font-bold">
                                Theory Default
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Expandable Requirement-Level Double Materiality Table */}
          <div className="apple-card overflow-hidden">
            <button
              onClick={() => setShowRequirementsTable(!showRequirementsTable)}
              className="w-full p-5 flex items-center justify-between text-left hover:bg-black/[0.02] transition"
            >
              <div>
                <h4 className="text-sm font-bold text-[#1d1d1f]">
                  Requirement-Level Parameter Weights ({methodology.requirements.length} Requirements — Double Materiality &amp; Congruence Scope)
                </h4>
                <p className="text-xs text-[#86868b] mt-0.5">
                  Inspect how Regulatory Materiality, Multi-Dimension Scope, and Documentary Scrutiny set each expectation&rsquo;s default weight
                </p>
              </div>
              <span className="apple-btn-secondary">
                {showRequirementsTable ? "Hide Parameter Table" : "Inspect Requirement Weights"}
              </span>
            </button>
            {showRequirementsTable ? (
              <div className="overflow-x-auto border-t border-black/8">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8">
                      <th className="p-3 font-bold">Stakeholder</th>
                      <th className="p-3 font-bold">Requirement / Expectation</th>
                      <th className="p-3 font-bold text-center">Reg. Materiality</th>
                      <th className="p-3 font-bold text-center">Scope</th>
                      <th className="p-3 font-bold text-center">Scrutiny</th>
                      <th className="p-3 font-bold text-center">Theory Default</th>
                      <th className="p-3 font-bold text-center">Active Weight</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {methodology.requirements.map((req) => (
                      <tr key={req.expectation_id} className="hover:bg-black/[0.015]">
                        <td className="p-3 font-semibold text-[#515154]">
                          {req.stakeholder_name}
                        </td>
                        <td className="p-3 font-bold text-[#1d1d1f]">{req.title}</td>
                        <td className="p-3 text-center font-mono">{req.materiality_regulatory}</td>
                        <td className="p-3 text-center font-mono">{req.structural_scope}</td>
                        <td className="p-3 text-center font-mono">{req.documentary_scrutiny}</td>
                        <td className="p-3 text-center font-mono font-bold text-[#0071e3]">
                          {req.theory_default_weight}x
                        </td>
                        <td className="p-3 text-center font-mono font-bold">
                          {req.active_weight}x
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* ===================================================================
          SUB-TAB 3: ACCURACY & GROUND-TRUTH VERIFICATION AUDIT
         =================================================================== */}
      {subTab === "accuracy" && activeAudit && bench ? (
        <div className="space-y-6 stagger-2">
          {/* Top Accuracy KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="apple-card p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#86868b]">
                Benchmark Accuracy &amp; F1
              </div>
              <div className="text-3xl font-bold text-[#1d7334] mt-1 font-mono tabular-nums">
                {bench.accuracy_pct}%
              </div>
              <div className="text-xs text-[#515154] mt-1">
                Precision {bench.precision_pct}% • Recall {bench.recall_pct}% • F1 {bench.f1_score_pct}%
              </div>
            </div>

            <div className="apple-card p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#86868b]">
                Quotation Provenance Rate
              </div>
              <div className="text-3xl font-bold text-[#0071e3] mt-1 font-mono tabular-nums">
                {activeAudit.grounding_rate_pct}%
              </div>
              <div className="text-xs text-[#515154] mt-1">
                {activeAudit.verified_quotations_count} / {activeAudit.total_evidence_checked} citations matched to source chunks
              </div>
            </div>

            <div className="apple-card p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#86868b]">
                Formula Reproducibility
              </div>
              <div className="text-3xl font-bold text-[#1d1d1f] mt-1 font-mono tabular-nums">
                {activeAudit.max_formula_drift_pct}% Drift
              </div>
              <div className="text-xs text-[#1d7334] font-semibold mt-1">
                {activeAudit.is_formula_exact ? "100% Deterministic Exact Match" : "Recalibration Needed"}
              </div>
            </div>

            <div className="apple-card p-5 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#86868b]">
                  Guardrail Compliance
                </div>
                <div className="text-xl font-bold text-[#1d1d1f] mt-1 font-mono tabular-nums">
                  {activeAudit.citation_backed_conclusions_pct}% Cited • {activeAudit.anti_greenwashing_compliance_pct}% Cap
                </div>
              </div>
              <button
                onClick={loadAllStudioData}
                disabled={loading}
                className="apple-btn-primary mt-3 w-full"
              >
                <RotateCcwIcon className="w-3.5 h-3.5" />
                <span>{loading ? "Running Audit..." : "Re-Run Live Audit"}</span>
              </button>
            </div>
          </div>

          {/* 10-Case Gold-Standard Benchmark Suite */}
          <div className="apple-card overflow-hidden">
            <div className="p-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1d1d1f] flex items-center gap-2">
                  <ShieldIcon className="w-4 h-4 text-[#0071e3]" />
                  <span>
                    Gold-Standard Ground-Truth Benchmark Suite ({bench.passed_cases}/{bench.total_cases} Passed in {bench.execution_time_ms} ms)
                  </span>
                </h3>
                <p className="text-xs text-[#86868b] mt-0.5">
                  Tests live provenance verification, hallucination rejection, anti-greenwashing claim caps, security sanitization, and NLP classifiers
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                <span className="px-2.5 py-1 rounded-full bg-[#eaf8ee] text-[#1d7334] border border-[#a3e4b7] font-bold">
                  TP:{bench.confusion_matrix.tp} TN:{bench.confusion_matrix.tn}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[#515154] border border-black/8 font-bold">
                  FP:{bench.confusion_matrix.fp} FN:{bench.confusion_matrix.fn}
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8">
                    <th className="p-3.5 font-bold">Category</th>
                    <th className="p-3.5 font-bold">Verification Test Case</th>
                    <th className="p-3.5 font-bold">Expected Rule Behavior</th>
                    <th className="p-3.5 font-bold">Actual Engine Result</th>
                    <th className="p-3.5 font-bold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {bench.cases.map((tc) => (
                    <tr key={tc.id} className="hover:bg-black/[0.015]">
                      <td className="p-3.5 font-semibold text-[#0066cc] whitespace-nowrap">
                        {tc.category}
                      </td>
                      <td className="p-3.5 font-bold text-[#1d1d1f]">{tc.title}</td>
                      <td className="p-3.5 text-[#515154] font-mono text-[11px]">{tc.expected}</td>
                      <td className="p-3.5 text-[#1d1d1f] font-mono text-[11px]">{tc.actual}</td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        {tc.passed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#eaf8ee] text-[#1d7334] border border-[#a3e4b7] text-[11px] font-bold">
                            <CheckCircleIcon className="w-3.5 h-3.5" />
                            <span>PASS</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fdeef0] text-[#c9182b] border border-[#f9abb4] text-[11px] font-bold">
                            <AlertCircleIcon className="w-3.5 h-3.5" />
                            <span>FAIL</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Active Period Evidence Grounding Table */}
          <div className="apple-card overflow-hidden">
            <div className="p-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#1d1d1f]">
                  Active Assessment Quotation Provenance Audit ({activeAudit.total_evidence_checked} Records)
                </h3>
                <p className="text-xs text-[#86868b] mt-0.5">
                  Every stored evidence quotation verified directly against its originating DocumentChunk text
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#e8f2fe] border border-[#b3d7ff] text-[#0066cc] text-xs font-mono font-bold">
                Avg Overlap: {Math.round(activeAudit.avg_match_ratio * 100)}%
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8">
                    <th className="p-3 font-bold">ID &amp; Type</th>
                    <th className="p-3 font-bold">Source Document</th>
                    <th className="p-3 font-bold">Extracted Quotation</th>
                    <th className="p-3 font-bold text-center">Match Ratio</th>
                    <th className="p-3 font-bold text-right">Grounding Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {activeAudit.provenance_records.map((ev) => (
                    <tr key={ev.evidence_id} className="hover:bg-black/[0.015]">
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#0071e3]">#{ev.evidence_id}</span>
                          {evidenceClassBadge(ev.classification)}
                        </div>
                      </td>
                      <td className="p-3 text-[#515154]">
                        {ev.document_name} (p.{ev.page_number})
                      </td>
                      <td className="p-3 italic text-[#1d1d1f] max-w-md">
                        &ldquo;{ev.quotation_preview}...&rdquo;
                      </td>
                      <td className="p-3 text-center font-mono font-bold text-[#0071e3]">
                        {Math.round(ev.match_ratio * 100)}%
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        {ev.verified ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#eaf8ee] text-[#1d7334] border border-[#a3e4b7] text-[11px] font-bold">
                            Verified Match
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#fff7e6] text-[#b25e00] border border-[#ffd580] text-[11px] font-bold">
                            Unlinked Sample
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
