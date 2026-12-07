import { api } from "../api";
import { h, useEffect, useState } from "../lib/react-lite";
import {
  EvidenceRecord,
  RecommendationItem,
  StakeholderConflict,
  V23RubricReport,
} from "../types";
import { priorityBadge } from "./badges";
import { ConflictsView } from "./ConflictsView";
import { LightbulbIcon, ScaleIcon } from "./icons";

export function TensionsActionsView(props: {
  assessmentPeriodId: number;
  conflicts: StakeholderConflict[];
  recommendations: RecommendationItem[];
  evidenceList: EvidenceRecord[];
  onRefresh: () => void;
}) {
  const {
    assessmentPeriodId,
    conflicts,
    recommendations,
    evidenceList,
    onRefresh,
  } = props;
  const [subMode, setSubMode] = useState<"actions" | "conflicts">("actions");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [v23Report, setV23Report] = useState<V23RubricReport | null>(null);

  useEffect(() => {
    if (!assessmentPeriodId) return;
    api.getV23Rubric(assessmentPeriodId).then(setV23Report).catch(() => {});
  }, [assessmentPeriodId, recommendations]);

  const handleStatusChange = async (recId: number, status: string) => {
    setUpdatingId(recId);
    try {
      await api.updateRecommendationStatus(recId, status);
      onRefresh();
    } finally {
      setUpdatingId(null);
    }
  };

  const optionsByDim: Record<
    string,
    { option_a: string; option_b: string }
  > = {};
  for (const row of v23Report?.requirement_catalog || []) {
    if (row.action_options) {
      optionsByDim[row.dimension_code] = row.action_options;
    }
  }

  const filteredRecs = recommendations.filter(
    (r) => priorityFilter === "ALL" || r.priority === priorityFilter
  );

  const statusStyles: Record<string, string> = {
    Proposed: "bg-[#f2f2f7] text-[#515154] border-[#d1d1d6]",
    Accepted: "bg-[#e8f2fe] text-[#0066cc] border-[#b3d7ff]",
    Implemented: "bg-[#eaf8ee] text-[#1d7334] border-[#a3e4b7]",
    Rejected: "bg-[#fdeef0] text-[#c9182b] border-[#f9abb4]",
  };

  return (
    <div className="space-y-6 text-[#1d1d1f]">
      {/* Header & Mode Switcher */}
      <div className="apple-card p-6 stagger-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="text-xs font-bold text-[#0071e3] uppercase tracking-wider mb-1">
            Layer C · Human Checkpoints H4 &amp; H5
          </div>
          <h2 className="text-xl font-bold text-[#1d1d1f] tracking-tight">
            Strategy–Structure Tensions &amp; Two-Option Action Reforms
          </h2>
          <p className="text-xs text-[#515154] mt-1">
            Pairs every structural gap with two Miles &amp; Snow / Daft course-grounded remedies (Option A Control vs. Option B Balanced) and visualizes cross-stakeholder conflicts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[#f5f5f7] p-1 rounded-full border border-black/8 shrink-0">
          <button
            onClick={() => setSubMode("actions")}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
              subMode === "actions"
                ? "bg-[#0071e3] text-white shadow-sm"
                : "text-[#515154] hover:text-[#1d1d1f]"
            }`}
          >
            <LightbulbIcon className="w-3.5 h-3.5" />
            <span>Action Options ({recommendations.length})</span>
          </button>
          <button
            onClick={() => setSubMode("conflicts")}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
              subMode === "conflicts"
                ? "bg-[#0071e3] text-white shadow-sm"
                : "text-[#515154] hover:text-[#1d1d1f]"
            }`}
          >
            <ScaleIcon className="w-3.5 h-3.5" />
            <span>Tension Diagram ({conflicts.length})</span>
          </button>
        </div>
      </div>

      {subMode === "conflicts" ? (
        <ConflictsView conflicts={conflicts} evidenceList={evidenceList} />
      ) : (
        <div className="space-y-4 stagger-2">
          {/* Priority Filter Strip */}
          <div className="apple-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold text-[#515154]">
              Showing {filteredRecs.length} of {recommendations.length} Prioritized Structural Reforms
            </span>
            <div className="flex flex-wrap items-center gap-1 bg-[#f5f5f7] p-1 rounded-full border border-black/8">
              {["ALL", "Critical", "High", "Medium", "Low"].map((p) => (
                <button
                  key={p}
                  onClick={() => setPriorityFilter(p)}
                  className={`px-3 py-1 rounded-full font-semibold transition ${
                    priorityFilter === p
                      ? "bg-[#0071e3] text-white shadow-sm"
                      : "text-[#515154] hover:text-[#1d1d1f]"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {filteredRecs.length === 0 ? (
            <div className="apple-card p-10 text-center text-xs text-[#86868b]">
              No recommendations match the current priority filter.
            </div>
          ) : (
            filteredRecs.map((rec) => {
              const pairOpts = optionsByDim[rec.organizational_dimension];
              const parts = rec.suggested_organizational_change.split(" | Option B ");
              const optAText = parts.length === 2
                ? parts[0].replace("Option A (Control): ", "")
                : pairOpts?.option_a || rec.suggested_organizational_change;
              const optBText = parts.length === 2
                ? parts[1].replace("(Balanced): ", "")
                : pairOpts?.option_b ||
                  "Retain Prospector product agility paired with automated cross-functional compliance monitoring and annual audit sign-off.";

              return (
                <div key={rec.id} className="apple-card p-6 space-y-4 card-hover">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-black/8 pb-3.5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {priorityBadge(rec.priority)}
                        <span className="px-2.5 py-0.5 rounded-full bg-[#e8f2fe] text-[#0066cc] text-[11px] font-mono font-bold border border-[#b3d7ff] uppercase">
                          {rec.organizational_dimension}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#f5f5f7] text-[#515154] text-[11px] font-medium border border-black/8">
                          Difficulty: <strong>{rec.implementation_difficulty}</strong>
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[#1d1d1f]">
                        {rec.title}
                      </h3>
                    </div>

                    <select
                      disabled={updatingId === rec.id}
                      value={rec.status}
                      onChange={(e: any) => handleStatusChange(rec.id, e.target.value)}
                      className={`text-xs font-bold px-3.5 py-1.5 rounded-full border focus:outline-none ${
                        statusStyles[rec.status] || statusStyles.Proposed
                      }`}
                    >
                      <option value="Proposed">Proposed</option>
                      <option value="Accepted">Accepted</option>
                      <option value="Implemented">Implemented</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#fdeef0] border border-[#f9abb4] text-xs">
                    <div className="font-bold text-[#c9182b] uppercase tracking-wider text-[10px] mb-1">
                      Diagnosed Gap &amp; Evidence Basis
                    </div>
                    <p className="text-[#1d1d1f] leading-relaxed">{rec.identified_issue}</p>
                  </div>

                  {/* Two Course-Grounded Action Trade-Off Options */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-2xl bg-[#e8f2fe] border border-[#b3d7ff] space-y-1.5">
                      <div className="font-bold text-[#0066cc] uppercase tracking-wider text-[10px]">
                        Option A · Mechanistic / Control Assurance
                      </div>
                      <p className="text-[#1d1d1f] leading-relaxed font-medium">
                        {optAText}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#eaf8ee] border border-[#a3e4b7] space-y-1.5">
                      <div className="font-bold text-[#1d7334] uppercase tracking-wider text-[10px]">
                        Option B · Balanced Prospector Agility
                      </div>
                      <p className="text-[#1d1d1f] leading-relaxed font-medium">
                        {optBText}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#fff7e6] border border-[#ffd580] text-xs text-[#1d1d1f]">
                    <strong className="text-[#b25e00]">Course Trade-Off Note: </strong>
                    {rec.possible_tradeoffs}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
