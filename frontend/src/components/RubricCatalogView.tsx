import { api } from "../api";
import { h, useEffect, useState } from "../lib/react-lite";
import { V23RubricReport } from "../types";
import { classificationBadge } from "./badges";
import {
  CheckCircleIcon,
  RotateCcwIcon,
  SlidersIcon,
  UsersIcon,
} from "./icons";

export function RubricCatalogView(props: {
  assessmentPeriodId: number;
  onRefresh: () => void;
}) {
  const { assessmentPeriodId, onRefresh } = props;
  const [rubricReport, setRubricReport] = useState<V23RubricReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [dimFilter, setDimFilter] = useState<string>("ALL");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadRubric = async () => {
    if (!assessmentPeriodId) return;
    setLoading(true);
    try {
      const data = await api.getV23Rubric(assessmentPeriodId);
      setRubricReport(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRubric();
  }, [assessmentPeriodId]);

  const handleCpuChange = async (
    stakeholderId: number,
    c: number,
    p: number,
    u: number
  ) => {
    setSavingId(stakeholderId);
    setStatusMsg(null);
    try {
      const updated = await api.updateV23StakeholderRubric(
        assessmentPeriodId,
        stakeholderId,
        c,
        p,
        u,
        `Updated ordinal rubric tuple (${c}, ${p}, ${u})`
      );
      setRubricReport(updated);
      setStatusMsg(
        `Updated (C,P,U) = (${c}, ${p}, ${u}) -> W(s) = ${((c + p + u) / 9).toFixed(2)} and recalculated overall alignment.`
      );
      onRefresh();
    } catch (err: any) {
      setStatusMsg(`Failed to update rubric: ${err.message}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleReset = async (stakeholderId?: number) => {
    setSavingId(stakeholderId ?? -1);
    setStatusMsg(null);
    try {
      const updated = await api.resetV23RubricDefaults(
        assessmentPeriodId,
        stakeholderId
      );
      setRubricReport(updated);
      setStatusMsg(
        stakeholderId
          ? "Restored stakeholder (C, P, U) tuple to course default."
          : "Restored all stakeholders to v2.3.0 textbook (C, P, U) defaults."
      );
      onRefresh();
    } finally {
      setSavingId(null);
    }
  };

  const confidenceBadge = (tier: string) => {
    if (tier === "High")
      return "bg-[#eaf8ee] text-[#1d7334] border-[#a3e4b7]";
    if (tier === "Medium")
      return "bg-[#fff7e6] text-[#b25e00] border-[#ffd580]";
    return "bg-[#fdeef0] text-[#c9182b] border-[#f9abb4]";
  };

  if (loading && !rubricReport) {
    return (
      <div className="p-12 text-center text-sm text-[#86868b]">
        <span className="w-2.5 h-2.5 rounded-full bg-[#0071e3] animate-pulse inline-block mr-2" />
        Loading Layer 0 Theory Rubric &amp; 20-Item Catalog...
      </div>
    );
  }

  if (!rubricReport) return null;

  const catalogRows = rubricReport.requirement_catalog.filter(
    (r) => dimFilter === "ALL" || r.dimension_code === dimFilter
  );

  return (
    <div className="space-y-6 text-[#1d1d1f]">
      {/* Layer 0 Header & Equation Banner */}
      <div className="apple-card p-6 stagger-1 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0071e3] mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-[#e8f2fe] border border-[#b3d7ff] uppercase tracking-wider">
                Layer 0 · H1 Sign-Off
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border font-bold ${
                  rubricReport.provenance.is_mock_data
                    ? "bg-[#fff7e6] text-[#b25e00] border-[#ffd580]"
                    : "bg-[#eaf8ee] text-[#1d7334] border-[#a3e4b7]"
                }`}
              >
                {rubricReport.provenance.provenance_badge}
              </span>
            </div>
            <h2 className="text-xl font-bold text-[#1d1d1f] tracking-tight flex items-center gap-2">
              <SlidersIcon className="w-5 h-5 text-[#0071e3]" />
              <span>Stakeholder (C, P, U) Weighting Rubric &amp; 20-Item Locked Catalog</span>
            </h2>
            <p className="text-xs text-[#515154] mt-1">
              Grounded in Mitchell, Agle &amp; Wood (1997), Daft Ch. 4 Resource Dependence, and Kaushiva (2026). Adjust ordinal 1–3 scales to override weights with full auditability.
            </p>
          </div>
          <button
            onClick={() => handleReset()}
            disabled={savingId !== null}
            className="apple-btn-secondary shrink-0"
          >
            <RotateCcwIcon className="w-4 h-4 text-[#0071e3]" />
            <span>Reset All to Textbook Defaults</span>
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-[#f5f5f7] border border-black/8 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="font-mono font-bold text-[#1d1d1f]">
            {rubricReport.rubric_equation}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-white border border-black/10 font-mono font-semibold">
              Catalog: {rubricReport.catalog_version} ({rubricReport.requirement_catalog.length} Items)
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white border border-black/10 font-mono font-semibold">
              Overrides: {rubricReport.manual_override_count}
            </span>
          </div>
        </div>
      </div>

      {statusMsg ? (
        <div className="apple-card p-3.5 bg-[#e8f2fe] border-[#b3d7ff] text-xs text-[#0066cc] font-semibold animate-fade-in">
          {statusMsg}
        </div>
      ) : null}

      {/* Stakeholder (C, P, U) Ordinal Rubric Table + Confidence Matrix */}
      <div className="apple-card overflow-hidden stagger-2">
        <div className="p-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1d1d1f] flex items-center gap-2">
              <UsersIcon className="w-4 h-4 text-[#0071e3]" />
              <span>Stakeholder Segmentation, (C, P, U) Ordinal Rubric &amp; Confidence Matrix</span>
            </h3>
            <p className="text-xs text-[#86868b] mt-0.5">
              1 = Low, 2 = Moderate, 3 = High across Resource Criticality (C), Institutional Power (P), and Environmental Urgency (U)
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8">
                <th className="p-3.5 font-bold">Stakeholder &amp; Criterion</th>
                <th className="p-3.5 font-bold text-center">Tier</th>
                <th className="p-3.5 font-bold text-center">C (1–3)</th>
                <th className="p-3.5 font-bold text-center">P (1–3)</th>
                <th className="p-3.5 font-bold text-center">U (1–3)</th>
                <th className="p-3.5 font-bold text-center">W(s)</th>
                <th className="p-3.5 font-bold text-center">Align / Cov</th>
                <th className="p-3.5 font-bold text-right">Confidence Matrix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {rubricReport.stakeholder_rubric.map((row) => (
                <tr key={row.stakeholder_id} className="hover:bg-black/[0.015]">
                  <td className="p-3.5 max-w-sm">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[#1d1d1f]">{row.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#f5f5f7] text-[#515154] text-[10px] border border-black/8">
                        {row.course_criterion}
                      </span>
                      {row.conditional ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#e8f2fe] text-[#0066cc] text-[10px] font-semibold">
                          {row.conditional_active ? "Active (10-K)" : "Conditional"}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[#86868b] mt-1 leading-snug">
                      {row.theoretical_rationale}
                    </div>
                  </td>
                  <td className="p-3.5 text-center whitespace-nowrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        row.tier === "Major"
                          ? "bg-[#e8f2fe] text-[#0066cc] border-[#b3d7ff]"
                          : "bg-[#f2f2f7] text-[#515154] border-[#d1d1d6]"
                      }`}
                    >
                      {row.tier}
                    </span>
                  </td>
                  {(["c", "p", "u"] as const).map((field) => (
                    <td key={field} className="p-3 text-center">
                      <select
                        disabled={savingId === row.stakeholder_id}
                        value={String(row[field])}
                        onChange={(e: any) => {
                          const nextVal = parseInt(e.target.value, 10);
                          handleCpuChange(
                            row.stakeholder_id,
                            field === "c" ? nextVal : row.c,
                            field === "p" ? nextVal : row.p,
                            field === "u" ? nextVal : row.u
                          );
                        }}
                        className="border border-black/10 rounded-lg px-2 py-1 bg-white font-mono font-bold text-[#1d1d1f] focus:outline-none focus:border-[#0071e3]"
                      >
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                      </select>
                    </td>
                  ))}
                  <td className="p-3.5 text-center whitespace-nowrap">
                    <div className="font-mono font-bold text-[#0071e3] text-sm tabular-nums">
                      {row.active_weight.toFixed(2)}
                    </div>
                    {row.is_manual ? (
                      <button
                        onClick={() => handleReset(row.stakeholder_id)}
                        className="text-[10px] font-bold text-[#b25e00] underline mt-0.5"
                      >
                        Reset ({row.default_weight.toFixed(2)})
                      </button>
                    ) : (
                      <div className="text-[10px] text-[#1d7334] font-semibold">Default</div>
                    )}
                  </td>
                  <td className="p-3.5 text-center font-mono whitespace-nowrap tabular-nums">
                    <div className="font-bold text-[#1d1d1f]">
                      {row.alignment_score !== null ? `${row.alignment_score}%` : "N/A"}
                    </div>
                    <div className="text-[11px] text-[#86868b]">
                      Cov: {row.evidence_coverage_pct}%
                    </div>
                  </td>
                  <td className="p-3.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${confidenceBadge(
                        row.confidence_tier
                      )}`}
                    >
                      <CheckCircleIcon className="w-3 h-3" />
                      <span>{row.confidence_tier}</span>
                    </span>
                    <div className="text-[10px] text-[#86868b] font-mono mt-0.5">
                      FACT/3P: {row.fact_share_pct}%
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 20-Item Theory-Locked Master Requirement Catalog */}
      <div className="apple-card overflow-hidden stagger-3">
        <div className="p-5 border-b border-black/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#1d1d1f]">
              Master Requirement Catalog R(s) ({catalogRows.length} Canonical Items)
            </h3>
            <p className="text-xs text-[#86868b] mt-0.5">
              Zero LLM-invented requirements — fixed across Meta, Snap, and Pinterest for valid cross-company comparison
            </p>
          </div>
          <select
            value={dimFilter}
            onChange={(e: any) => setDimFilter(e.target.value)}
            className="text-xs border border-black/10 rounded-full px-3.5 py-1.5 bg-[#f5f5f7] font-semibold text-[#1d1d1f] focus:outline-none"
          >
            <option value="ALL">All 7 Daft Dimensions</option>
            <option value="governance">GOVN · Governance</option>
            <option value="centralization">CENT · Centralization</option>
            <option value="formalization">FORM · Formalization</option>
            <option value="specialization">SPEC · Specialization</option>
            <option value="delegation">DELE · Delegation</option>
            <option value="coordination">COOR · Coordination</option>
            <option value="hierarchy">HIER · Hierarchy</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f5f5f7] text-[#86868b] border-b border-black/8">
                <th className="p-3 font-bold">Req ID</th>
                <th className="p-3 font-bold">Stakeholder</th>
                <th className="p-3 font-bold">Dim</th>
                <th className="p-3 font-bold">Canonical Structural Mechanism</th>
                <th className="p-3 font-bold text-center">Weight</th>
                <th className="p-3 font-bold text-center">Confidence</th>
                <th className="p-3 font-bold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {catalogRows.map((req) => (
                <tr key={req.expectation_id} className="hover:bg-black/[0.015]">
                  <td className="p-3 font-mono font-bold text-[#0071e3] whitespace-nowrap">
                    {req.req_id}
                  </td>
                  <td className="p-3 font-semibold text-[#1d1d1f] whitespace-nowrap">
                    {req.stakeholder_name}
                  </td>
                  <td className="p-3 font-mono uppercase text-[#5856d6] font-bold">
                    {req.dimension_code.slice(0, 4)}
                  </td>
                  <td className="p-3 max-w-md">
                    <div className="font-bold text-[#1d1d1f]">{req.title}</div>
                    <div className="text-[11px] text-[#515154] mt-0.5">{req.description}</div>
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        req.weight >= 1.8
                          ? "bg-[#fdeef0] text-[#c9182b] border-[#f9abb4]"
                          : "bg-[#f2f2f7] text-[#515154] border-[#d1d1d6]"
                      }`}
                    >
                      w={req.weight.toFixed(1)} ({req.criticality})
                    </span>
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${confidenceBadge(
                        req.confidence_tier
                      )}`}
                    >
                      {req.confidence_tier}
                    </span>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {classificationBadge(req.classification)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
