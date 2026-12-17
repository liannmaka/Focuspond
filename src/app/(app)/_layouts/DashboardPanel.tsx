"use client";

// Rendered inside Sidebar, which is a Client Component, so this sits behind
// the same boundary: `getTranslations` from next-intl/server cannot run here.
import { useTranslations } from "next-intl";
import TaskNav from "../_components/TaskNav";
import EnergyOverview from "../_components/EnergyOverview";
import FrogsSummary from "../_components/FrogsSummary";

export default function DashboardPanel() {
  const t = useTranslations("nav.panel");

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent">
      {/* Row 1 */}
      <h2 className="text-lg font-sora font-semibold text-ink py-4 px-6 border-b border-line mb-0 bg-surface-overlay">
        {t("heading")}
      </h2>
      <div className="space-y-6 pt-4">
        {/* Row 2 */}
        <TaskNav />

        {/* Row 3 */}
        <EnergyOverview />

        {/* Row 4 — the streak, now that there is one to show (M6). */}
        <FrogsSummary />
      </div>
    </div>
  );
}
