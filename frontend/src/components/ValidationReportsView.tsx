import { api, getAuthContext, setAuthContext } from "../api";
import { h, useEffect, useState } from "../lib/react-lite";
import {
  AiUseLogEntry,
  AssessmentPeriod,
  CohensKappaResult,
  Company,
  DemoAccuracyAuditReport,
  V23RubricReport,
} from "../types";
import { ComparisonView } from "./ComparisonView";
import { ReportView } from "./ReportView";
import {
  AlertCircleIcon,
  AwardIcon,
  CheckCircleIcon,
  DownloadIcon,
  PlayIcon,
  RotateCcwIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
} from "./icons";

export function ValidationReportsView(props: {
  companyId: number;
  assessmentPeriodId: number;
  companies: Company[];
  allPeriods: AssessmentPeriod[];
  evidenceList: any[];
  onAuthChange: () => void;
}) {
  const {
    companyId,
    assessmentPeriodId,
    companies,
    allPeriods,
    evidenceList,
    onAuthChange,
  } = props;

  const [subTab, setSubTab] = useState<
    "validation" | "flow" | "compare" | "report" | "ailog"
  >("validation");
  const [auditReport, setAuditReport] = useState<DemoAccuracyAuditReport | null>(
    null
  );
  const [rubricReport, setRubricReport] = useState<V23RubricReport | null>(null);
  const [aiLogs, setAiLogs] = useState<AiUseLogEntry[]>([]);
  const [thresholdMode, setThresholdMode] = useState<1 | 2>(1);
  const [loading, setLoading] = useState<boolean>(false);

  // V2 Cohen's Kappa interactive coder state
  const [humanCodings, setHumanCodings] = useState<Record<string, string>>({});
  const [kappaResult, setKappaResult] = useState<CohensKappaResult | null>(null);

  // Live Flow Stepper + RAG
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);
  const [ragQuery, setRagQuery] = useState<string>(
    "dual-class voting founder control and board audit oversight"
  );
  const [ragHits, setRagHits] = useState<any[]>([]);
  const [searchingRag, setSearchingRag] = useState<boolean>(false);

  // Groq Settings & Auth
  const auth = getAuthContext();
  const [userName, setUserName] = useState(auth.name);
  const [userRole, setUserRole] = useState(auth.role);
  const [llmConfig, setLlmConfig] = useState<any>({
    llm_provider: "groq",
    llm_model: "openai/gpt-oss-120b",
    groq_configured: false,
    masked_groq_key: "Checking...",
  });
  const [llmModelInput, setLlmModelInput] = useState<string>("openai/gpt-oss-120b");
  const [newGroqKey, setNewGroqKey] = useState<string>("");
  const [llmMsg, setLlmMsg] = useState<string | null>(null);

  const loadData = async () => {
    if (!assessmentPeriodId) return;
    setLoading(true);
    try {
      const [auditData, v23Data, logsData, cfgData] = await Promise.all([
        api.getDemoAudit(assessmentPeriodId),
        api.getV23Rubric(assessmentPeriodId),
        api.getAiUseLogs(60),
        api.getLlmConfig(),
      ]);
      setAuditReport(auditData);
      setRubricReport(v23Data);
      setAiLogs(logsData);
      setLlmConfig(cfgData);
      if (cfgData.llm_model) setLlmModelInput(cfgData.llm_model);
      if (auditData.v23_validation?.v2_cohens_kappa) {
        setKappaResult(auditData.v23_validation.v2_cohens_kappa);
      }

      const initCodings: Record<string, string> = {};
      for (const req of v23Data.requirement_catalog) {
        initCodings[String(req.expectation_id)] = req.classification;
      }
      setHumanCodings(initCodings);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [assessmentPeriodId]);

  const handleComputeKappa = async () => {
    const res = await api.computeCohensKappa(assessmentPeriodId, humanCodings);
    setKappaResult(res);
  };

  const handleRunLiveRag = async () => {
    if (!ragQuery.trim()) return;
    setSearchingRag(true);
    try {
      const res = await api.searchChunks(ragQuery, companyId, assessmentPeriodId);
      setRagHits(res.slice(0, 4));
    } finally {
      setSearchingRag(false);
    }
  };

  const handleSaveLlm = async (ev: Event) => {
    ev.preventDefault();
    setLlmMsg(null);
    const updated = await api.updateLlmConfig({
      groq_api_key: newGroqKey.trim() || undefined,
      llm_provider: "groq",
      llm_model: llmModelInput,
    });
    setLlmConfig(updated);
    setNewGroqKey("");
    setLlmMsg(`Active Groq Model: ${updated.llm_model} (${updated.masked_groq_key})`);
  };

  const handleSaveAuth = (ev: Event) => {
    ev.preventDefault();
    setAuthContext(userName, userRole);
    onAuthChange();
  };

  const v23Val = auditReport?.v23_validation;
  const activeAudit = auditReport?.active_period_audit;
  const bench = auditReport?.benchmark_suite;
  const stages = auditReport?.pipeline_stages || [];
  const activeStage = stages[activeStageIdx] || stages[0] || null;
  const sens = rubricReport?.threshold_sensitivity || v23Val?.v6_threshold_sensitivity;

  return (
    <div className="space-y-6 text-[#1d1d1f]">
      {/* Header & Clean Sub-Tabs */}
      <div className="apple-card p-6 stagger-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="text-xs font-bold text-[#0071e3] uppercase tracking-wider mb-1">
            Validation Suite V1–V6 · Cross-Company Benchmark · Reports &amp; AI Log
          </div>
          <h2 className="text-xl font-bold text-[#1d1d1f] tracking-tight flex items-center gap-2">
            <AwardIcon className="w-5 h-5 text-[#0071e3]" />
            <span>Class Demo, Benchmarks &amp; Academic Validation Studio</span>
          </h2>
          <p className="text-xs text-[#515154] mt-1">
            Verify V1–V6 acceptance criteria (Cohen&rsquo;s kappa, adversarial pack, threshold 1 to 2 sensitivity), inspect AI Use Logs, compare companies, and export PDF/DOCX/XLSX.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[#f5f5f7] p-1 rounded-full border border-black/8 shrink-0">
          {(
            [
              ["validation", "V1–V6 Validation & Kappa"],
              ["flow", "Class Flow Tour"],
              ["compare", "Compare Companies"],
              ["report", "14-Section Report & Export"],
              ["ailog", "AI Use Log & Groq"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                subTab === id
                  ? "bg-[#0071e3] text-white shadow-sm"
                  : "text-[#515154] hover:text-[#1d1d1f]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ===================================================================
          SUB-TAB 1: V1-V6 VALIDATION DASHBOARD & COHEN'S KAPPA
         =================================================================== */}
      {subTab === "validation" && auditReport && activeAudit && bench ? (
        <div className="space-y-6 stagger-2">
          {/* V1-V6 KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="apple-card p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#86868b]">
                V1 · Quotation Provenance
              </div>
              <div className="text-3xl font-bold text-[#0071e3] mt-1 font-mono tabular-nums">
                {activeAudit.grounding_rate_pct}%
              </div>
              <div className="text-xs text-[#515154] mt-1">
                {activeAudit.verified_quotations_count}/{activeAudit.total_evidence_checked} verbatim quotes matched
              </div>
            </div>

            <div className="apple-card p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#86868b]">
                V2 · Human–AI Cohen&rsquo;s Kappa
              </div>
              <div
                className={`text-3xl font-bold mt-1 font-mono tabular-nums ${
                  (kappaResult?.cohens_kappa ?? 0) >= 0.7 ? "text-[#1d7334]" : "text-[#b25e00]"
                }`}
              >
                {kappaResult ? kappaResult.cohens_kappa.toFixed(3) : "—"}
              </div>
              <div className="text-xs text-[#515154] mt-1">
                Target &ge; 0.70 ({kappaResult?.observed_agreement ?? 0}% agreement)
              </div>
            </div>

            <div className="apple-card p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#86868b]">
                V4 · Adversarial &amp; F1 Suite
              </div>
              <div className="text-3xl font-bold text-[#1d7334] mt-1 font-mono tabular-nums">
                {bench.passed_cases}/{bench.total_cases}
              </div>
              <div className="text-xs text-[#515154] mt-1">
                Precision {bench.precision_pct}% • Recall {bench.recall_pct}% • F1 {bench.f1_score_pct}%
              </div>
            </div>

            {/* V6 Threshold 1 -> 2 Live Sensitivity Card */}
            <div className="apple-card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#86868b]">
                  V6 · Threshold 1 to 2 Sensitivity
                </span>
                <div className="inline-flex bg-[#f5f5f7] p-0.5 rounded-full border border-black/10 text-[10px] font-bold">
                  <button
                    onClick={() => setThresholdMode(1)}
                    className={`px-2 py-0.5 rounded-full ${
                      thresholdMode === 1 ? "bg-[#0071e3] text-white" : "text-[#515154]"
                    }`}
                  >
                    T=1
                  </button>
                  <button
                    onClick={() => setThresholdMode(2)}
                    className={`px-2 py-0.5 rounded-full ${
                      thresholdMode === 2 ? "bg-[#0071e3] text-white" : "text-[#515154]"
                    }`}
                  >
                    T=2
                  </button>
                </div>
              </div>
              <div className="text-2xl font-bold text-[#1d1d1f] font-mono tabular-nums">
                {thresholdMode === 1
                  ? `${sens?.score_at_threshold_1 ?? "N/A"}%`
                  : `${sens?.score_at_threshold_2 ?? "N/A"}%`}
              </div>
              <div className="text-[11px] text-[#515154]">
                Shift (T1 to T2): <strong>{(sens?.delta_t1_to_t2 ?? 0) >= 0 ? "+" : ""}{sens?.delta_t1_to_t2 ?? 0}%</strong>
                {sens && sens.dropped_at_threshold_2.length > 0
                  ? ` • Excluded at T=2: ${sens.dropped_at_threshold_2.join(", ")}`
                  : " • All assessed stakeholders meet T>=2"}
              </div>
            </div>
          </div>

          {/* Interactive V2 Two-Coder Cohen's Kappa Benchmarker */}
          {rubricReport ? (
            <div className="apple-card overflow-hidden">
              <div className="p-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#1d1d1f]">
                    V2 · Interactive Human vs. AI Inter-Rater Reliability (Cohen&rsquo;s Kappa)
                  </h3>
                  <p className="text-xs text-[#86868b] mt-0.5">
                    Assign independent human coder classifications for canonical REQ-* items and compute live Cohen&rsquo;s kappa (&ge; 0.70 target)
                  </p>
                </div>
                <button onClick={handleComputeKappa} className="apple-btn-primary">
                  Compute Live Cohen&rsquo;s Kappa
                </button>
              </div>
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8 sticky top-0">
                      <th className="p-3 font-bold">Req ID</th>
                      <th className="p-3 font-bold">Requirement</th>
                      <th className="p-3 font-bold">AI Classification</th>
                      <th className="p-3 font-bold">Human Coder Rating</th>
                      <th className="p-3 font-bold text-right">Agreement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {rubricReport.requirement_catalog.slice(0, 12).map((req) => {
                      const hVal = humanCodings[String(req.expectation_id)] || req.classification;
                      const match = hVal === req.classification;
                      return (
                        <tr key={req.expectation_id} className="hover:bg-black/[0.015]">
                          <td className="p-3 font-mono font-bold text-[#0071e3]">{req.req_id}</td>
                          <td className="p-3 font-semibold text-[#1d1d1f] max-w-sm truncate">{req.title}</td>
                          <td className="p-3 font-mono">{req.classification}</td>
                          <td className="p-3">
                            <select
                              value={hVal}
                              onChange={(e: any) =>
                                setHumanCodings({
                                  ...humanCodings,
                                  [String(req.expectation_id)]: e.target.value,
                                })
                              }
                              className="border border-black/10 rounded-lg px-2.5 py-1 bg-white font-semibold"
                            >
                              <option value="Strong Alignment">Strong Alignment</option>
                              <option value="Partial Alignment">Partial Alignment</option>
                              <option value="Potential Misalignment">Potential Misalignment</option>
                              <option value="Insufficient Evidence">Insufficient Evidence</option>
                              <option value="Not Applicable">Not Applicable</option>
                            </select>
                          </td>
                          <td className="p-3 text-right">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                match
                                  ? "bg-[#eaf8ee] text-[#1d7334] border-[#a3e4b7]"
                                  : "bg-[#fdeef0] text-[#c9182b] border-[#f9abb4]"
                              }`}
                            >
                              {match ? "Match" : "Disagree"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* V4 Adversarial & Stress Test Suite */}
          <div className="apple-card overflow-hidden">
            <div className="p-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1d1d1f] flex items-center gap-2">
                <ShieldIcon className="w-4 h-4 text-[#0071e3]" />
                <span>V4 &amp; V5 · Adversarial Stress &amp; Deterministic Guardrail Suite ({bench.passed_cases}/{bench.total_cases} Passed in {bench.execution_time_ms} ms)</span>
              </h3>
              <button onClick={loadData} disabled={loading} className="apple-btn-secondary">
                <RotateCcwIcon className="w-3.5 h-3.5 text-[#0071e3]" />
                <span>Re-Run Validation</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8">
                    <th className="p-3 font-bold">Category</th>
                    <th className="p-3 font-bold">Verification Case</th>
                    <th className="p-3 font-bold">Expected</th>
                    <th className="p-3 font-bold">Live Engine Output</th>
                    <th className="p-3 font-bold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {bench.cases.map((tc) => (
                    <tr key={tc.id} className="hover:bg-black/[0.015]">
                      <td className="p-3 font-semibold text-[#0066cc] whitespace-nowrap">{tc.category}</td>
                      <td className="p-3 font-bold text-[#1d1d1f]">{tc.title}</td>
                      <td className="p-3 font-mono text-[11px] text-[#515154]">{tc.expected}</td>
                      <td className="p-3 font-mono text-[11px] text-[#1d1d1f]">{tc.actual}</td>
                      <td className="p-3 text-right">
                        {tc.passed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#eaf8ee] text-[#1d7334] border border-[#a3e4b7] text-[11px] font-bold">
                            <CheckCircleIcon className="w-3 h-3" />
                            <span>PASS</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fdeef0] text-[#c9182b] border border-[#f9abb4] text-[11px] font-bold">
                            <AlertCircleIcon className="w-3 h-3" />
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
        </div>
      ) : null}

      {/* ===================================================================
          SUB-TAB 2: INTERACTIVE CLASS FLOW TOUR
         =================================================================== */}
      {subTab === "flow" && activeStage ? (
        <div className="space-y-5 stagger-2">
          <div className="apple-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1d1d1f] flex items-center gap-2">
                <PlayIcon className="w-4 h-4 text-[#0071e3]" />
                <span>6-Stage Diagnostic Architecture Walkthrough</span>
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={() => setActiveStageIdx((i) => (i - 1 + stages.length) % Math.max(1, stages.length))}
                  className="apple-btn-secondary"
                >
                  Previous
                </button>
                <button
                  onClick={() => setActiveStageIdx((i) => (i + 1) % Math.max(1, stages.length))}
                  className="apple-btn-primary"
                >
                  Next Stage
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {stages.map((st, idx) => (
                <button
                  key={st.step}
                  onClick={() => setActiveStageIdx(idx)}
                  className={`text-left p-3 rounded-2xl border transition ${
                    idx === activeStageIdx
                      ? "bg-white border-[#0071e3] ring-2 ring-[#0071e3]/25 shadow-sm"
                      : "bg-[#f5f5f7] border-black/8 hover:bg-white"
                  }`}
                >
                  <div className="text-[10px] font-mono font-bold text-[#0071e3]">STAGE {st.step}</div>
                  <div className="text-xs font-bold text-[#1d1d1f] mt-1 leading-snug">{st.title}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="apple-card p-6 space-y-4">
            <div>
              <div className="text-xs font-bold text-[#0071e3] uppercase">Stage {activeStage.step}</div>
              <h4 className="text-lg font-bold text-[#1d1d1f]">{activeStage.title}</h4>
              <p className="text-xs text-[#515154] mt-0.5">{activeStage.subtitle}</p>
            </div>
            {activeStageIdx === 1 ? (
              <div className="space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={ragQuery}
                    onInput={(e: any) => setRagQuery(e.target.value)}
                    className="flex-1 bg-[#f5f5f7] border border-black/10 rounded-xl px-3.5 py-2"
                  />
                  <button onClick={handleRunLiveRag} disabled={searchingRag} className="apple-btn-primary">
                    <SearchIcon className="w-3.5 h-3.5" />
                    <span>{searchingRag ? "Searching..." : "Query Vector Index"}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(ragHits.length > 0 ? ragHits : activeStage.highlights).map((hItem: any, idx: number) => (
                    <div key={idx} className="p-3.5 rounded-2xl bg-[#f5f5f7] border border-black/8 space-y-1">
                      <div className="flex justify-between font-bold">
                        <span>Page {hItem.page_number} — {hItem.section_heading}</span>
                        <span className="text-[#0071e3] font-mono">{(hItem.similarity_score * 100).toFixed(1)}%</span>
                      </div>
                      <p className="text-[#515154]">{(hItem.content || hItem.excerpt || "").slice(0, 200)}...</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <pre className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8 text-xs font-mono overflow-x-auto max-h-80">
                {JSON.stringify({ metrics: activeStage.metrics, sample: activeStage.highlights.slice(0, 3) }, null, 2)}
              </pre>
            )}
          </div>
        </div>
      ) : null}

      {/* ===================================================================
          SUB-TAB 3: CROSS-COMPANY COMPARISON (META VS SNAP VS MOCK PINTEREST)
         =================================================================== */}
      {subTab === "compare" ? (
        <ComparisonView
          companies={companies}
          allPeriods={allPeriods}
          currentPeriodId={assessmentPeriodId}
        />
      ) : null}

      {/* ===================================================================
          SUB-TAB 4: 14-SECTION REPORT & EXPORTS
         =================================================================== */}
      {subTab === "report" ? (
        <ReportView
          assessmentPeriodId={assessmentPeriodId}
          evidenceList={evidenceList}
          mode="report"
        />
      ) : null}

      {/* ===================================================================
          SUB-TAB 5: AI USE LOG, GROQ MODEL CONFIG & EVALUATOR ROLE
         =================================================================== */}
      {subTab === "ailog" ? (
        <div className="space-y-6 stagger-2">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="apple-card p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#1d1d1f] flex items-center gap-2">
                <SettingsIcon className="w-4 h-4 text-[#0071e3]" />
                <span>Live Groq Cloud AI Configuration</span>
              </h3>
              <p className="text-xs text-[#86868b]">
                Active Model: <strong className="text-[#0071e3] font-mono">{llmConfig.llm_model}</strong> • Status:{" "}
                <strong className="text-[#1d7334] font-mono">{llmConfig.masked_groq_key}</strong>
              </p>
              <form onSubmit={handleSaveLlm} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Select Accessible Groq Model</label>
                  <select
                    value={llmModelInput}
                    onChange={(e: any) => setLlmModelInput(e.target.value)}
                    className="w-full border border-black/10 rounded-xl p-2.5 bg-[#f5f5f7] font-mono"
                  >
                    <option value="openai/gpt-oss-120b">openai/gpt-oss-120b (Primary Qualitative Coder)</option>
                    <option value="openai/gpt-oss-20b">openai/gpt-oss-20b (Secondary Verifier)</option>
                    <option value="qwen/qwen3.8-27b">qwen/qwen3.8-27b</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Update Groq API Key (Optional)</label>
                  <input
                    type="password"
                    value={newGroqKey}
                    onInput={(e: any) => setNewGroqKey(e.target.value)}
                    placeholder="gsk_..."
                    className="w-full border border-black/10 rounded-xl p-2.5 bg-[#f5f5f7] font-mono"
                  />
                </div>
                <button type="submit" className="apple-btn-primary">
                  Save Groq Model Config
                </button>
              </form>
              {llmMsg ? (
                <div className="p-2.5 rounded-xl bg-[#eaf8ee] border border-[#a3e4b7] text-xs text-[#1d7334] font-mono">
                  {llmMsg}
                </div>
              ) : null}
            </div>

            <div className="apple-card p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#1d1d1f]">Evaluator Role Context (Audit Trail Actor)</h3>
              <form onSubmit={handleSaveAuth} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Evaluator Name</label>
                  <input
                    type="text"
                    value={userName}
                    onInput={(e: any) => setUserName(e.target.value)}
                    className="w-full border border-black/10 rounded-xl p-2.5 bg-[#f5f5f7]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">RBAC Role</label>
                  <select
                    value={userRole}
                    onChange={(e: any) => setUserRole(e.target.value)}
                    className="w-full border border-black/10 rounded-xl p-2.5 bg-[#f5f5f7] font-semibold"
                  >
                    <option value="Admin">Admin</option>
                    <option value="Analyst">Analyst</option>
                    <option value="Viewer">Viewer</option>
                  </select>
                </div>
                <button type="submit" className="apple-btn-secondary">
                  Update Active Evaluator
                </button>
              </form>
              <div className="pt-2 border-t border-black/8 flex flex-wrap gap-2">
                <a href={`/api/reports/${assessmentPeriodId}/export/pdf`} className="apple-btn-secondary">
                  <DownloadIcon className="w-3.5 h-3.5 text-[#0071e3]" />
                  <span>PDF Report</span>
                </a>
                <a href={`/api/reports/${assessmentPeriodId}/export/evidence-xlsx`} className="apple-btn-secondary">
                  <DownloadIcon className="w-3.5 h-3.5 text-[#1d7334]" />
                  <span>Evidence XLSX</span>
                </a>
              </div>
            </div>
          </div>

          {/* Live AI Use Log Table */}
          <div className="apple-card overflow-hidden">
            <div className="p-5 border-b border-black/8 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#1d1d1f]">
                  Auditable AI Use Log ({aiLogs.length} Recent Model Invocations)
                </h3>
                <p className="text-xs text-[#86868b] mt-0.5">
                  Records every Groq prompt stage, model ID, latency, cache hit, and rate-limit fallback for academic transparency
                </p>
              </div>
              <button onClick={loadData} className="apple-btn-secondary">
                Refresh Log
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8">
                    <th className="p-3 font-bold">Timestamp</th>
                    <th className="p-3 font-bold">Prompt Stage</th>
                    <th className="p-3 font-bold">Model</th>
                    <th className="p-3 font-bold text-center">Status</th>
                    <th className="p-3 font-bold text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {aiLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-[#86868b]">
                        No AI invocations logged in this session yet. Trigger Run AI Diagnostic or Executive Briefing.
                      </td>
                    </tr>
                  ) : (
                    aiLogs.map((log, idx) => (
                      <tr key={idx} className="hover:bg-black/[0.015]">
                        <td className="p-3 font-mono text-[11px] text-[#86868b] whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="p-3 font-semibold text-[#1d1d1f]">{log.prompt_key}</td>
                        <td className="p-3 font-mono text-[#0066cc]">{log.model}</td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              log.status === "success" || log.status === "cache_hit"
                                ? "bg-[#eaf8ee] text-[#1d7334] border-[#a3e4b7]"
                                : "bg-[#fff7e6] text-[#b25e00] border-[#ffd580]"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums">
                          {log.cache_hit ? "Cached (0 ms)" : `${log.latency_ms} ms`}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
