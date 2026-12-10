import { useMemo, useState, type ReactElement } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  OVERVIEW_QUICK_PRESETS,
  diffDaysInclusive,
  formatCustomTriggerLabel,
  formatIsoDate,
  isQuickPreset,
  listNaturalWeeksOfYear,
  parseIsoDate,
  resolveQuickPresetRange,
  type OverviewQuickPreset,
  type OverviewRangeMode,
  type OverviewUrlState,
} from "@/pages/dashboard/org-admin/overviewView";

type PickerTab = "day" | "week" | "month" | "year" | "custom";

const PICKER_TABS: readonly { value: PickerTab; label: string }[] = [
  { value: "day", label: "指定日" },
  { value: "week", label: "指定周" },
  { value: "month", label: "指定月" },
  { value: "year", label: "指定年" },
  { value: "custom", label: "区间" },
];

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;
const MAX_SPAN_DAYS = 1830;

interface OverviewTimeFilterProps {
  state: OverviewUrlState;
  today?: Date;
  onChangeRange: (mode: OverviewRangeMode, startDate: string, endDate: string) => void;
}

export default function OverviewTimeFilter({
  state,
  today = new Date(),
  onChangeRange,
}: OverviewTimeFilterProps): ReactElement {
  const todayClean = useMemo(
    () => new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    [today],
  );
  const todayIso = useMemo(() => formatIsoDate(todayClean), [todayClean]);
  const currentYear = todayClean.getFullYear();

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PickerTab>("day");
  const [calYear, setCalYear] = useState(currentYear);
  const [calMonth, setCalMonth] = useState(todayClean.getMonth()); // 0..11
  const [weekYear, setWeekYear] = useState(currentYear);
  const [monthYear, setMonthYear] = useState(currentYear);
  const [draftStart, setDraftStart] = useState(state.startDate);
  const [draftEnd, setDraftEnd] = useState(state.endDate);
  const [rangeError, setRangeError] = useState("");

  function handleOpenChange(nextOpen: boolean): void {
    if (nextOpen) {
      const anchor = parseIsoDate(state.endDate) ?? todayClean;
      setActiveTab(isQuickPreset(state.mode) ? "day" : state.mode);
      setCalYear(anchor.getFullYear());
      setCalMonth(anchor.getMonth());
      setWeekYear(anchor.getFullYear());
      setMonthYear(anchor.getFullYear());
      setDraftStart(state.startDate);
      setDraftEnd(state.endDate);
      setRangeError("");
    }
    setOpen(nextOpen);
  }

  function handleSelectPreset(preset: OverviewQuickPreset): void {
    const range = resolveQuickPresetRange(preset, todayClean);
    onChangeRange(preset, range.startDate, range.endDate);
  }

  function applyAndClose(mode: OverviewRangeMode, startDate: string, endDate: string): void {
    onChangeRange(mode, startDate, endDate);
    setOpen(false);
  }

  const calendarDays = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const leadingBlanks = (first.getDay() + 6) % 7; // Monday=0
    const cells: Array<{ iso: string; day: number; disabled: boolean } | null> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = formatIsoDate(new Date(calYear, calMonth, d));
      cells.push({ iso, day: d, disabled: iso > todayIso });
    }
    return cells;
  }, [calYear, calMonth, todayIso]);

  const naturalWeeks = useMemo(
    () => listNaturalWeeksOfYear(weekYear, todayClean),
    [weekYear, todayClean],
  );

  const yearOptions = useMemo(
    () => Array.from({ length: 6 }, (_, idx) => currentYear - idx),
    [currentYear],
  );

  function shiftCalendarMonth(delta: number): void {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  }

  function handleApplyCustomRange(): void {
    const s = parseIsoDate(draftStart);
    const e = parseIsoDate(draftEnd);
    if (!s || !e) {
      setRangeError("请选择有效的开始和结束日期");
      return;
    }
    if (draftStart > draftEnd) {
      setRangeError("开始日期不能晚于结束日期");
      return;
    }
    if (draftEnd > todayIso) {
      setRangeError("结束日期不能晚于今天");
      return;
    }
    if (diffDaysInclusive(draftStart, draftEnd) > MAX_SPAN_DAYS) {
      setRangeError("查询时间跨度不能超过 5 年");
      return;
    }
    setRangeError("");
    applyAndClose("custom", draftStart, draftEnd);
  }

  const isCustomActive = !isQuickPreset(state.mode);
  const customSpanDays =
    parseIsoDate(draftStart) && parseIsoDate(draftEnd) && draftStart <= draftEnd
      ? diffDaysInclusive(draftStart, draftEnd)
      : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="快捷时间范围"
        className="inline-flex h-9 items-center rounded-full border border-border/80 bg-muted/50 p-0.5"
      >
        {OVERVIEW_QUICK_PRESETS.map((preset) => {
          const active = state.mode === preset.value;
          return (
            <button
              key={preset.value}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectPreset(preset.value)}
              className={cn(
                "h-8 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors",
                active
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label="选择指定时间区间"
              className={cn(
                "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                isCustomActive
                  ? "border-primary/40 bg-accent-soft text-foreground"
                  : "border-border/80 bg-card text-foreground hover:bg-muted/60",
              )}
            >
              <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span className="tabular-nums">{formatCustomTriggerLabel(state)}</span>
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </button>
          }
        />
        <PopoverContent align="end" className="w-[316px] p-3">
          <div className="grid grid-cols-5 gap-0.5 rounded-lg bg-muted/60 p-0.5">
            {PICKER_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setActiveTab(tab.value);
                  setRangeError("");
                }}
                className={cn(
                  "cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors",
                  activeTab === tab.value
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "day" && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-label="上个月"
                  onClick={() => shiftCalendarMonth(-1)}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-xs font-medium text-foreground tabular-nums">
                  {calYear} 年 {calMonth + 1} 月
                </span>
                <button
                  type="button"
                  aria-label="下个月"
                  disabled={
                    calYear > currentYear ||
                    (calYear === currentYear && calMonth >= todayClean.getMonth())
                  }
                  onClick={() => shiftCalendarMonth(1)}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
                {WEEKDAYS.map((day) => (
                  <span key={day} className="py-0.5">
                    {day}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell, idx) =>
                  cell === null ? (
                    <span key={`blank-${idx}`} className="h-7" />
                  ) : (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={cell.disabled}
                      onClick={() => applyAndClose("day", cell.iso, cell.iso)}
                      className={cn(
                        "h-7 cursor-pointer rounded-md text-xs tabular-nums transition-colors",
                        state.mode === "day" && state.startDate === cell.iso
                          ? "bg-primary font-medium text-primary-foreground"
                          : cell.iso === todayIso
                            ? "border border-primary/40 font-medium text-foreground hover:bg-muted"
                            : "text-foreground hover:bg-muted",
                        cell.disabled && "cursor-not-allowed opacity-35 hover:bg-transparent",
                      )}
                    >
                      {cell.day}
                    </button>
                  ),
                )}
              </div>
            </div>
          )}

          {activeTab === "week" && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-label="上一年"
                  onClick={() => setWeekYear((y) => y - 1)}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-xs font-medium text-foreground tabular-nums">
                  {weekYear} 年
                </span>
                <button
                  type="button"
                  aria-label="下一年"
                  disabled={weekYear >= currentYear}
                  onClick={() => setWeekYear((y) => Math.min(currentYear, y + 1))}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="flex max-h-56 flex-col gap-1 overflow-y-auto pr-1">
                {naturalWeeks
                  .filter((w) => !w.disabled)
                  .reverse()
                  .map((week) => {
                    const selected =
                      state.mode === "week" &&
                      state.startDate === week.startDate &&
                      state.endDate === week.endDate;
                    return (
                      <button
                        key={week.weekNumber}
                        type="button"
                        onClick={() => applyAndClose("week", week.startDate, week.endDate)}
                        className={cn(
                          "flex cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs tabular-nums transition-colors",
                          selected
                            ? "bg-primary font-medium text-primary-foreground"
                            : "text-foreground hover:bg-muted",
                        )}
                      >
                        <span>{week.title}</span>
                        <span
                          className={cn(
                            selected ? "text-primary-foreground/80" : "text-muted-foreground",
                          )}
                        >
                          {week.rangeLabel}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {activeTab === "month" && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-label="上一年"
                  onClick={() => setMonthYear((y) => y - 1)}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-xs font-medium text-foreground tabular-nums">
                  {monthYear} 年
                </span>
                <button
                  type="button"
                  aria-label="下一年"
                  disabled={monthYear >= currentYear}
                  onClick={() => setMonthYear((y) => Math.min(currentYear, y + 1))}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {Array.from({ length: 12 }, (_, idx) => {
                  const mStart = new Date(monthYear, idx, 1);
                  const mEndRaw = new Date(monthYear, idx + 1, 0);
                  const startIso = formatIsoDate(mStart);
                  const disabled = startIso > todayIso;
                  const endIso =
                    formatIsoDate(mEndRaw) > todayIso ? todayIso : formatIsoDate(mEndRaw);
                  const selected =
                    state.mode === "month" &&
                    state.startDate === startIso &&
                    state.endDate === endIso;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={disabled}
                      onClick={() => applyAndClose("month", startIso, endIso)}
                      className={cn(
                        "h-8 cursor-pointer rounded-md text-xs font-medium tabular-nums transition-colors",
                        selected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted/40 text-foreground hover:bg-muted",
                        disabled && "cursor-not-allowed opacity-35 hover:bg-muted/40",
                      )}
                    >
                      {idx + 1} 月
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "year" && (
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {yearOptions.map((year) => {
                const startIso = `${year}-01-01`;
                const endIso = year === currentYear ? todayIso : `${year}-12-31`;
                const selected =
                  (state.mode === "year" &&
                    state.startDate === startIso &&
                    state.endDate === endIso) ||
                  (state.mode === "this_year" && year === currentYear);
                return (
                  <button
                    key={year}
                    type="button"
                    onClick={() =>
                      year === currentYear
                        ? applyAndClose("this_year", startIso, endIso)
                        : applyAndClose("year", startIso, endIso)
                    }
                    className={cn(
                      "h-9 cursor-pointer rounded-md text-xs font-medium tabular-nums transition-colors",
                      selected
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/40 text-foreground hover:bg-muted",
                    )}
                  >
                    {year} 年
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === "custom" && (
            <div className="flex flex-col gap-3 pt-1">
              <div className="flex flex-col gap-1">
                <label htmlFor="overview-start-date" className="text-xs text-muted-foreground">
                  开始日期
                </label>
                <input
                  id="overview-start-date"
                  type="date"
                  max={todayIso}
                  value={draftStart}
                  onChange={(e) => {
                    setDraftStart(e.target.value);
                    setRangeError("");
                  }}
                  className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground tabular-nums outline-none focus:border-primary"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="overview-end-date" className="text-xs text-muted-foreground">
                  结束日期
                </label>
                <input
                  id="overview-end-date"
                  type="date"
                  max={todayIso}
                  value={draftEnd}
                  onChange={(e) => {
                    setDraftEnd(e.target.value);
                    setRangeError("");
                  }}
                  className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground tabular-nums outline-none focus:border-primary"
                />
              </div>
              {rangeError && (
                <p role="alert" className="text-xs text-destructive">
                  {rangeError}
                </p>
              )}
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {customSpanDays !== null ? `共 ${customSpanDays} 天` : "请选择有效区间"}
                </span>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 rounded-full px-4 text-xs"
                  onClick={handleApplyCustomRange}
                >
                  应用区间
                </Button>
              </div>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
