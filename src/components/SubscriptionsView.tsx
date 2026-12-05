import React, { useMemo, useState } from "react";
import { CalendarClock, Check, Pencil, PiggyBank, Plus, Scissors, Target, Trash2, X } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { toIsoDate } from "../data/seed";
import type {
  BillingCadence,
  ItemScope,
  LifeDomain,
  SavingsGoal,
  SubscriptionItem,
  SubscriptionStatus,
} from "../types";
import { EmptyState, SectionHeader, SectionSurface, SegmentedSwitch } from "./ui/OnelessPrimitives";

interface SubscriptionsViewProps {
  subscriptions: SubscriptionItem[];
  monthlyBudgetLimit?: number;
  savingsGoals?: SavingsGoal[];
  onAddSubscription: (input: {
    name: string;
    amount: number;
    cadence: BillingCadence;
    nextBillingDate: string;
    domain: LifeDomain;
    scope?: ItemScope;
    notes?: string;
  }) => void;
  onUpdateStatus: (id: string, status: SubscriptionStatus) => void;
  onUpdateSubscription: (id: string, patch: Partial<Omit<SubscriptionItem, "id">>) => void;
  onDeleteSubscription: (id: string) => void;
  onArchiveCancelled: () => void;
  onSetMonthlyBudgetLimit?: (limit: number) => void;
  onAddSavingsGoal?: (input: {
    title: string;
    targetAmount: number;
    currentAmount?: number;
    targetDate?: string;
  }) => void;
  onUpdateSavingsGoal?: (id: string, patch: Partial<Omit<SavingsGoal, "id">>) => void;
  onDeleteSavingsGoal?: (id: string) => void;
}

const DOMAINS: LifeDomain[] = ["Personal", "Work", "Health", "Home", "Finance"];

function monthlyEquivalent(item: SubscriptionItem): number {
  return item.cadence === "yearly" ? item.amount / 12 : item.amount;
}

function daysUntil(isoDate: string, todayIso: string): number {
  const a = new Date(`${todayIso}T00:00:00`).getTime();
  const b = new Date(`${isoDate}T00:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

export function SubscriptionsView({
  subscriptions,
  monthlyBudgetLimit = 0,
  savingsGoals = [],
  onAddSubscription,
  onUpdateStatus,
  onUpdateSubscription,
  onDeleteSubscription,
  onArchiveCancelled,
  onSetMonthlyBudgetLimit,
  onAddSavingsGoal,
  onUpdateSavingsGoal,
  onDeleteSavingsGoal,
}: SubscriptionsViewProps) {
  const { t } = useI18n();
  const todayIso = toIsoDate(new Date());
  const [filter, setFilter] = useState<"all" | SubscriptionStatus>("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | ItemScope>("all");
  const [sortBy, setSortBy] = useState<"renewal" | "cost">("renewal");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<BillingCadence>("monthly");
  const [nextBillingDate, setNextBillingDate] = useState(todayIso);
  const [domain, setDomain] = useState<LifeDomain>("Personal");
  const [scope, setScope] = useState<ItemScope>("personal");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCadence, setEditCadence] = useState<BillingCadence>("monthly");
  const [editDate, setEditDate] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [simCutIds, setSimCutIds] = useState<Record<string, boolean>>({});

  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudgetLimit || 120));
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalCurrent, setGoalCurrent] = useState("");

  const stats = useMemo(() => {
    const activeItems = subscriptions.filter((s) => s.status !== "cancelled");
    const reviewItems = subscriptions.filter((s) => s.status === "review");
    const cancelledItems = subscriptions.filter((s) => s.status === "cancelled");

    const monthlyTotal = activeItems.reduce((sum, s) => sum + monthlyEquivalent(s), 0);
    const reviewMonthly = reviewItems.reduce((sum, s) => sum + monthlyEquivalent(s), 0);
    const savedMonthly = cancelledItems.reduce((sum, s) => sum + monthlyEquivalent(s), 0);

    const personalMonthly = activeItems
      .filter((s) => (s.scope ?? "personal") === "personal")
      .reduce((sum, s) => sum + monthlyEquivalent(s), 0);
    const householdMonthly = activeItems
      .filter((s) => s.scope === "household")
      .reduce((sum, s) => sum + monthlyEquivalent(s), 0);

    const renewingSoon = activeItems.filter((s) => {
      const diff = daysUntil(s.nextBillingDate, todayIso);
      return diff >= 0 && diff <= 14;
    });
    const renewingSoonTotal = renewingSoon.reduce((sum, s) => sum + s.amount, 0);

    const simCutMonthly = activeItems
      .filter((s) => simCutIds[s.id])
      .reduce((sum, s) => sum + monthlyEquivalent(s), 0);
    const simCutCount = activeItems.filter((s) => simCutIds[s.id]).length;
    const simAnnualSavings = simCutMonthly * 12;
    const r = 0.07 / 12;
    const simTenYearValue = simCutMonthly > 0 ? simCutMonthly * ((Math.pow(1 + r, 120) - 1) / r) : 0;

    return {
      monthlyTotal,
      annualTotal: monthlyTotal * 12,
      reviewMonthly,
      reviewCount: reviewItems.length,
      savedMonthly,
      cancelledCount: cancelledItems.length,
      activeCount: activeItems.length,
      personalMonthly,
      householdMonthly,
      renewingSoon,
      renewingSoonTotal,
      simCutMonthly,
      simCutCount,
      simAnnualSavings,
      simTenYearValue,
    };
  }, [subscriptions, todayIso, simCutIds]);

  const filtered = useMemo(() => {
    const list = subscriptions.filter((s) => {
      if (filter !== "all" && s.status !== filter) return false;
      if (scopeFilter !== "all" && (s.scope ?? "personal") !== scopeFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "cost") {
        return monthlyEquivalent(b) - monthlyEquivalent(a);
      }
      return a.nextBillingDate.localeCompare(b.nextBillingDate);
    });
  }, [subscriptions, filter, scopeFilter, sortBy]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!name.trim() || Number.isNaN(num) || num < 0) return;
    onAddSubscription({
      name,
      amount: num,
      cadence,
      nextBillingDate,
      domain,
      scope,
    });
    setName("");
    setAmount("");
  };

  const startEdit = (item: SubscriptionItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditAmount(String(item.amount));
    setEditCadence(item.cadence);
    setEditDate(item.nextBillingDate);
    setEditNotes(item.notes ?? "");
  };

  const saveEdit = (id: string) => {
    const num = Number(editAmount);
    if (!editName.trim() || Number.isNaN(num) || num < 0) return;
    onUpdateSubscription(id, {
      name: editName.trim(),
      amount: Number(num.toFixed(2)),
      cadence: editCadence,
      nextBillingDate: editDate,
      notes: editNotes.trim() || undefined,
    });
    setEditingId(null);
  };

  const personalSharePct =
    stats.monthlyTotal > 0 ? Math.round((stats.personalMonthly / stats.monthlyTotal) * 100) : 100;

  return (
    <div className="space-y-6">
      {/* Unified Ledger Overview Strip */}
      <SectionSurface className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] overflow-hidden sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
            {t.subscriptions.monthlyRunRate}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              ${stats.monthlyTotal.toFixed(2)}
            </span>
            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
              / mo (${stats.annualTotal.toFixed(0)} / yr)
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${personalSharePct}%` }} />
          </div>
          <div className="mt-2 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
            ${stats.personalMonthly.toFixed(0)} personal · ${stats.householdMonthly.toFixed(0)} household ({stats.activeCount} bills)
          </div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
            {t.subscriptions.whatIfTrim} ({stats.reviewCount})
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              ${stats.reviewMonthly.toFixed(2)}
            </span>
            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
              / mo (${(stats.reviewMonthly * 12).toFixed(0)} / yr)
            </span>
          </div>
          <div className="mt-2.5 text-xs text-[var(--text-secondary)]">
            {stats.reviewCount > 0
              ? "Dropping flagged items saves this much yearly"
              : "No bills currently flagged for trim"}
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              {t.subscriptions.reclaimedMonthly}
            </span>
            {stats.cancelledCount > 0 && (
              <button
                type="button"
                onClick={onArchiveCancelled}
                className="text-[11px] font-medium text-[var(--accent-ink)] hover:underline"
              >
                Clear cancelled
              </button>
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              ${stats.savedMonthly.toFixed(2)}
            </span>
            <span className="text-xs text-[var(--text-muted)]">/ mo saved</span>
          </div>
          <div className="mt-2.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            ${(stats.savedMonthly * 12).toFixed(0)} freed annually
          </div>
        </div>
      </SectionSurface>

      {/* Budget Cap & Savings Goals */}
      {(onSetMonthlyBudgetLimit || onAddSavingsGoal) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {onSetMonthlyBudgetLimit && (
            <SectionSurface className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-[var(--accent-ink)]" />
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Monthly Recurring Budget Cap
                  </h3>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSetMonthlyBudgetLimit(Number(budgetDraft) || 0);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={budgetDraft}
                    onChange={(e) => setBudgetDraft(e.target.value)}
                    aria-label="Monthly recurring budget limit"
                    className="oneless-input h-9 w-24 px-2.5 font-mono text-xs tabular-nums"
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
                  >
                    Set Cap
                  </button>
                </form>
              </div>
              {(() => {
                const cap = monthlyBudgetLimit || 0;
                const pct = cap > 0 ? Math.min(100, Math.round((stats.monthlyTotal / cap) * 100)) : 0;
                const over = cap > 0 && stats.monthlyTotal > cap;
                return (
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        ${stats.monthlyTotal.toFixed(2)} / {cap > 0 ? `$${cap.toFixed(0)} cap` : "No cap set"}
                      </span>
                      {cap > 0 && (
                        <span
                          className={`font-medium ${
                            over ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {over
                            ? `Over by $${(stats.monthlyTotal - cap).toFixed(2)}/mo`
                            : `$${(cap - stats.monthlyTotal).toFixed(2)} headroom`}
                        </span>
                      )}
                    </div>
                    {cap > 0 && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            over ? "bg-amber-600" : "bg-emerald-600 dark:bg-emerald-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}
            </SectionSurface>
          )}

          {onAddSavingsGoal && (
            <SectionSurface className="overflow-hidden">
              <SectionHeader
                title={`Savings Goals (${savingsGoals.length})`}
                icon={<PiggyBank className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const target = Number(goalTarget);
                  if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0) return;
                  onAddSavingsGoal({
                    title: goalTitle,
                    targetAmount: target,
                    currentAmount: Number(goalCurrent) || 0,
                  });
                  setGoalTitle("");
                  setGoalTarget("");
                  setGoalCurrent("");
                }}
                className="flex flex-wrap items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/45 px-5 py-3"
              >
                <input
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Goal (e.g., Calm Buffer)"
                  className="oneless-input h-9 min-w-[130px] flex-1 px-2.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  placeholder="Saved $"
                  aria-label="Current saved amount"
                  className="oneless-input h-9 w-20 px-2 font-mono text-xs tabular-nums"
                />
                <input
                  type="number"
                  min={1}
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="Target $"
                  aria-label="Target goal amount"
                  className="oneless-input h-9 w-20 px-2 font-mono text-xs tabular-nums"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add</span>
                </button>
              </form>

              {savingsGoals.length > 0 && (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {savingsGoals.map((goal) => {
                    const pct = Math.min(
                      100,
                      Math.round((goal.currentAmount / Math.max(1, goal.targetAmount)) * 100)
                    );
                    return (
                      <li key={goal.id} className="px-5 py-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--text-primary)]">{goal.title}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                              ${goal.currentAmount.toLocaleString()} / ${goal.targetAmount.toLocaleString()} ({pct}%)
                            </span>
                            {onUpdateSavingsGoal && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateSavingsGoal(goal.id, {
                                    currentAmount: Math.min(
                                      goal.targetAmount * 2,
                                      goal.currentAmount + 50
                                    ),
                                  })
                                }
                                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                              >
                                +$50
                              </button>
                            )}
                            {onDeleteSavingsGoal && (
                              <button
                                type="button"
                                onClick={() => onDeleteSavingsGoal(goal.id)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                                aria-label={`Delete savings goal ${goal.title}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionSurface>
          )}
        </div>
      )}

      {/* Upcoming 14-Day Renewal Strip */}
      {stats.renewingSoon.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-5 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-300">
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span>
              <strong>
                {stats.renewingSoon.length} renewal{stats.renewingSoon.length > 1 ? "s" : ""}
              </strong>{" "}
              due within 14 days ({stats.renewingSoon.map((r) => r.name).join(", ")})
            </span>
          </div>
          <span className="font-mono font-semibold tabular-nums text-amber-800 dark:text-amber-300">
            ${stats.renewingSoonTotal.toFixed(2)} upcoming
          </span>
        </div>
      )}

      {/* What-If Trim Simulator Banner */}
      {stats.simCutCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-5 py-3.5 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 font-semibold text-[var(--accent-ink)]">
              <Scissors className="h-3.5 w-3.5" />
              <span>
                What-If Simulator: Cutting {stats.simCutCount} bill{stats.simCutCount > 1 ? "s" : ""} drops run-rate to{" "}
                <span className="font-mono tabular-nums">
                  ${(stats.monthlyTotal - stats.simCutMonthly).toFixed(2)}/mo
                </span>
              </span>
            </div>
            <div className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
              Saves ${stats.simAnnualSavings.toFixed(0)}/yr · ~${stats.simTenYearValue.toFixed(0)} over 10 yrs (7% est. compound)
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                Object.entries(simCutIds).forEach(([id, active]) => {
                  if (active) onUpdateStatus(id, "review");
                });
                setSimCutIds({});
              }}
              className="h-9 rounded-xl bg-[var(--accent)] px-3.5 font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Flag for Review
            </button>
            <button
              type="button"
              onClick={() => setSimCutIds({})}
              className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Filter & Sort Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <SegmentedSwitch
          value={filter}
          onChange={setFilter}
          options={(["all", "active", "review", "cancelled"] as const).map((tab) => ({
            id: tab,
            label: t.subscriptions[tab],
          }))}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as "all" | ItemScope)}
            aria-label="Filter recurring bills by scope"
            className="oneless-input h-10 px-3 text-xs"
          >
            <option value="all">All Scopes</option>
            <option value="personal">Personal Only</option>
            <option value="household">Household Shared</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "renewal" | "cost")}
            aria-label="Sort recurring bills"
            className="oneless-input h-10 px-3 text-xs"
          >
            <option value="renewal">Sort: Next Renewal</option>
            <option value="cost">Sort: Highest Monthly Cost</option>
          </select>
        </div>
      </div>

      {/* Add Form */}
      <SectionSurface className="p-3.5">
        <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.subscriptions.billPlaceholder}
            className="min-w-[200px] flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <input
            type="number"
            required
            min={0}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            aria-label="Amount"
            className="oneless-input h-9 w-24 px-2.5 font-mono text-xs tabular-nums"
          />
          <select
            value={cadence}
            onChange={(e) => setCadence(e.target.value as BillingCadence)}
            aria-label="Billing cadence"
            className="oneless-input h-9 px-2.5 text-xs"
          >
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
          <input
            type="date"
            value={nextBillingDate}
            onChange={(e) => setNextBillingDate(e.target.value)}
            aria-label="Next billing date"
            className="oneless-input h-9 px-2.5 font-mono text-xs tabular-nums"
          />
          <select
            value={domain}
            onChange={(e) => setDomain(e.target.value as LifeDomain)}
            aria-label="Category"
            className="oneless-input h-9 px-2.5 text-xs"
          >
            {DOMAINS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as ItemScope)}
            aria-label="Bill scope"
            className="oneless-input h-9 px-2.5 text-xs"
          >
            <option value="personal">Personal</option>
            <option value="household">Household</option>
          </select>
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.subscriptions.addBill}</span>
          </button>
        </form>
      </SectionSurface>

      {/* Ledger Table */}
      <SectionSurface className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="No recurring items in this view."
            description="Add a recurring bill above to keep track of renewals and trim waste."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  <th className="px-5 py-3">Item</th>
                  <th className="px-3 py-3 text-center">Simulate</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3">Next Renewal</th>
                  <th className="px-4 py-3 text-right">Billed</th>
                  <th className="px-4 py-3 text-right">Monthly Eq.</th>
                  <th className="px-4 py-3">Decision</th>
                  <th className="px-5 py-3 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.map((item) => {
                  const monthly = monthlyEquivalent(item);
                  const isEditing = editingId === item.id;
                  const diff = daysUntil(item.nextBillingDate, todayIso);

                  if (isEditing) {
                    return (
                      <tr key={item.id} className="bg-[var(--bg-subtle)]/45">
                        <td className="px-5 py-3" colSpan={3}>
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="oneless-input h-8 w-full px-2.5 text-xs font-medium"
                            />
                            <input
                              type="text"
                              value={editNotes}
                              onChange={(e) => setEditNotes(e.target.value)}
                              placeholder="Optional note..."
                              className="oneless-input h-8 w-full px-2.5 text-xs"
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="oneless-input h-8 px-2 font-mono text-xs"
                          />
                        </td>
                        <td className="px-4 py-3 text-right" colSpan={2}>
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              className="oneless-input h-8 w-20 px-2 text-right font-mono text-xs"
                            />
                            <select
                              value={editCadence}
                              onChange={(e) => setEditCadence(e.target.value as BillingCadence)}
                              className="oneless-input h-8 px-2 text-xs"
                            >
                              <option value="monthly">mo</option>
                              <option value="yearly">yr</option>
                            </select>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap" colSpan={2}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEdit(item.id)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-medium text-white"
                            >
                              <Check className="h-3 w-3" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                              aria-label="Cancel edit"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors hover:bg-[var(--bg-subtle)]/40 ${
                        item.status === "cancelled" ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div
                          className={`font-medium ${
                            item.status === "cancelled"
                              ? "text-[var(--text-muted)] line-through"
                              : "text-[var(--text-primary)]"
                          }`}
                        >
                          {item.name}
                        </div>
                        {item.notes && (
                          <div className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.notes}</div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {item.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() =>
                              setSimCutIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                            }
                            aria-pressed={Boolean(simCutIds[item.id])}
                            title="Simulate cutting this bill"
                            className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium transition-colors ${
                              simCutIds[item.id]
                                ? "bg-[var(--accent)] text-white"
                                : "border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            <Scissors className="h-3 w-3" />
                            <span>{simCutIds[item.id] ? "Cut" : "Sim"}</span>
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                        {item.domain}
                        {item.scope === "household" && (
                          <span className="text-[var(--text-muted)]"> · Household</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        {item.nextBillingDate}
                        {item.status !== "cancelled" && diff >= 0 && diff <= 14 && (
                          <span className="ml-1.5 text-amber-700 dark:text-amber-400">
                            ({diff === 0 ? "today" : `in ${diff}d`})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        ${item.amount.toFixed(2)} / {item.cadence === "monthly" ? "mo" : "yr"}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                        ${monthly.toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <select
                          value={item.status}
                          onChange={(e) => onUpdateStatus(item.id, e.target.value as SubscriptionStatus)}
                          aria-label={`Status for ${item.name}`}
                          className={`oneless-input h-8 px-2.5 text-xs font-medium ${
                            item.status === "review"
                              ? "text-amber-700 dark:text-amber-400"
                              : item.status === "cancelled"
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-[var(--text-primary)]"
                          }`}
                        >
                          <option value="active">Active</option>
                          <option value="review">Review / Trim</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSubscription(item.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                            aria-label={`Delete ${item.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionSurface>
    </div>
  );
}
