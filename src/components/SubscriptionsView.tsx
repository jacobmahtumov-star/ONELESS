import React, { useMemo, useState } from "react";
import { CalendarClock, Check, Pencil, Plus, Scissors, Trash2, X } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { toIsoDate } from "../data/seed";
import type { BillingCadence, ItemScope, LifeDomain, SubscriptionItem, SubscriptionStatus } from "../types";

interface SubscriptionsViewProps {
  subscriptions: SubscriptionItem[];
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
  onAddSubscription,
  onUpdateStatus,
  onUpdateSubscription,
  onDeleteSubscription,
  onArchiveCancelled,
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
    // Future value of monthly savings compounded at 7% annually over 10 years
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
      {/* Ledger Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.subscriptions.monthlyRunRate}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              ${stats.monthlyTotal.toFixed(2)}
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              / mo (${stats.annualTotal.toFixed(0)} / yr)
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-slate-900 dark:bg-violet-500"
              style={{ width: `${personalSharePct}%` }}
            />
          </div>
          <div className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            ${stats.personalMonthly.toFixed(0)} personal · ${stats.householdMonthly.toFixed(0)} household ({stats.activeCount} bills)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.subscriptions.whatIfTrim} ({stats.reviewCount})
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              ${stats.reviewMonthly.toFixed(2)}
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              / mo (${(stats.reviewMonthly * 12).toFixed(0)} / yr)
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {stats.reviewCount > 0
              ? "Dropping flagged items saves this much yearly"
              : "No bills currently flagged for trim"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.subscriptions.reclaimedMonthly}</span>
            {stats.cancelledCount > 0 && (
              <button
                type="button"
                onClick={onArchiveCancelled}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                Clear cancelled
              </button>
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              ${stats.savedMonthly.toFixed(2)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">/ mo saved</span>
          </div>
          <div className="mt-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            ${(stats.savedMonthly * 12).toFixed(0)} freed annually
          </div>
        </div>
      </div>

      {/* Upcoming 14-Day Renewal Strip */}
      {stats.renewingSoon.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
          <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-300">
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span>
              <strong>{stats.renewingSoon.length} renewal{stats.renewingSoon.length > 1 ? "s" : ""}</strong>{" "}
              due within 14 days ({stats.renewingSoon.map((r) => r.name).join(", ")})
            </span>
          </div>
          <span className="font-mono font-semibold tabular-nums text-amber-900 dark:text-amber-300">
            ${stats.renewingSoonTotal.toFixed(2)} upcoming
          </span>
        </div>
      )}

      {/* What-If Trim Simulator Banner */}
      {stats.simCutCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-violet-200 bg-violet-50/70 px-5 py-3.5 text-xs dark:border-violet-800/70 dark:bg-violet-950/30">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 font-semibold text-violet-900 dark:text-violet-200">
              <Scissors className="h-3.5 w-3.5" />
              <span>
                What-If Simulator: Cutting {stats.simCutCount} bill{stats.simCutCount > 1 ? "s" : ""} drops run-rate to{" "}
                <span className="font-mono tabular-nums">${(stats.monthlyTotal - stats.simCutMonthly).toFixed(2)}/mo</span>
              </span>
            </div>
            <div className="font-mono text-[11px] tabular-nums text-violet-700 dark:text-violet-300">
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
              className="rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
            >
              Flag for Review
            </button>
            <button
              type="button"
              onClick={() => setSimCutIds({})}
              className="rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-violet-800 dark:bg-slate-900 dark:text-slate-300"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Filter & Sort Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          {(["all", "active", "review", "cancelled"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                filter === tab
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              {t.subscriptions[tab]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as "all" | ItemScope)}
            aria-label="Filter recurring bills by scope"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All Scopes</option>
            <option value="personal">Personal Only</option>
            <option value="household">Household Shared</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "renewal" | "cost")}
            aria-label="Sort recurring bills"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="renewal">Sort: Next Renewal</option>
            <option value="cost">Sort: Highest Monthly Cost</option>
          </select>
        </div>
      </div>

      {/* Add Form */}
      <form
        onSubmit={handleAdd}
        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.subscriptions.billPlaceholder}
          className="min-w-[200px] flex-1 bg-transparent px-2 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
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
          className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        />
        <select
          value={cadence}
          onChange={(e) => setCadence(e.target.value as BillingCadence)}
          aria-label="Billing cadence"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
        <input
          type="date"
          value={nextBillingDate}
          onChange={(e) => setNextBillingDate(e.target.value)}
          aria-label="Next billing date"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        />
        <select
          value={domain}
          onChange={(e) => setDomain(e.target.value as LifeDomain)}
          aria-label="Category"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="personal">Personal</option>
          <option value="household">Household</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t.subscriptions.addBill}</span>
        </button>
      </form>

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No recurring items in this view.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add a recurring bill above to keep track of renewals and trim waste.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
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
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((item) => {
                  const monthly = monthlyEquivalent(item);
                  const isEditing = editingId === item.id;
                  const diff = daysUntil(item.nextBillingDate, todayIso);

                  if (isEditing) {
                    return (
                      <tr key={item.id} className="bg-slate-50/80 dark:bg-slate-950/50">
                        <td className="px-5 py-3" colSpan={3}>
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            />
                            <input
                              type="text"
                              value={editNotes}
                              onChange={(e) => setEditNotes(e.target.value)}
                              placeholder="Optional note..."
                              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                              className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            />
                            <select
                              value={editCadence}
                              onChange={(e) => setEditCadence(e.target.value as BillingCadence)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                              className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white dark:bg-violet-600"
                            >
                              <Check className="h-3 w-3" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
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
                      className={`transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30 ${
                        item.status === "cancelled" ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div
                          className={`font-medium ${
                            item.status === "cancelled"
                              ? "text-slate-500 line-through dark:text-slate-400"
                              : "text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {item.name}
                        </div>
                        {item.notes && (
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {item.notes}
                          </div>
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
                            className={`inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors ${
                              simCutIds[item.id]
                                ? "bg-violet-600 text-white"
                                : "border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                            }`}
                          >
                            <Scissors className="h-3 w-3" />
                            <span>{simCutIds[item.id] ? "Cut" : "Sim"}</span>
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap dark:text-slate-300">
                        {item.domain}
                        {item.scope === "household" && (
                          <span className="text-slate-400 dark:text-slate-500"> · Household</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap dark:text-slate-400">
                        {item.nextBillingDate}
                        {item.status !== "cancelled" && diff >= 0 && diff <= 14 && (
                          <span className="ml-1.5 text-amber-700 dark:text-amber-400">
                            ({diff === 0 ? "today" : `in ${diff}d`})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap dark:text-slate-300">
                        ${item.amount.toFixed(2)} / {item.cadence === "monthly" ? "mo" : "yr"}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-medium tabular-nums text-slate-900 whitespace-nowrap dark:text-slate-100">
                        ${monthly.toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <select
                          value={item.status}
                          onChange={(e) => onUpdateStatus(item.id, e.target.value as SubscriptionStatus)}
                          aria-label={`Status for ${item.name}`}
                          className={`rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium focus:outline-none dark:border-slate-700 dark:bg-slate-950 ${
                            item.status === "review"
                              ? "text-amber-700 dark:text-amber-400"
                              : item.status === "cancelled"
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-slate-700 dark:text-slate-200"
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
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSubscription(item.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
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
      </div>
    </div>
  );
}
