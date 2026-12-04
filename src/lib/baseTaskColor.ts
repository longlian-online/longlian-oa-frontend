export const BASE_TASK_COLORS = [
  "blue",
  "green",
  "amber",
  "rose",
  "violet",
  "cyan",
  "orange",
  "indigo",
] as const;

export type BaseTaskColor = (typeof BASE_TASK_COLORS)[number];

export const BASE_TASK_COLOR_LABELS: Record<BaseTaskColor, string> = {
  blue: "蓝色",
  green: "绿色",
  amber: "琥珀色",
  rose: "玫瑰色",
  violet: "紫色",
  cyan: "青色",
  orange: "橙色",
  indigo: "靛蓝色",
};

export const BASE_TASK_COLOR_BADGE_CLASSES: Record<BaseTaskColor, string> = {
  blue: "border-blue-300 bg-blue-100 text-blue-950 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-100",
  green:
    "border-green-300 bg-green-100 text-green-950 dark:border-green-700 dark:bg-green-950 dark:text-green-100",
  amber:
    "border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100",
  rose: "border-rose-300 bg-rose-100 text-rose-950 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-100",
  violet:
    "border-violet-300 bg-violet-100 text-violet-950 dark:border-violet-700 dark:bg-violet-950 dark:text-violet-100",
  cyan: "border-cyan-300 bg-cyan-100 text-cyan-950 dark:border-cyan-700 dark:bg-cyan-950 dark:text-cyan-100",
  orange:
    "border-orange-300 bg-orange-100 text-orange-950 dark:border-orange-700 dark:bg-orange-950 dark:text-orange-100",
  indigo:
    "border-indigo-300 bg-indigo-100 text-indigo-950 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-100",
};

export const BASE_TASK_COLOR_SWATCH_CLASSES: Record<BaseTaskColor, string> = {
  blue: "bg-blue-500",
  green: "bg-green-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
  cyan: "bg-cyan-500",
  orange: "bg-orange-500",
  indigo: "bg-indigo-500",
};

export const BASE_TASK_DEFAULT_BADGE_CLASS =
  "border-accent-soft-border bg-accent-soft text-accent-soft-foreground";

export function normalizeBaseTaskColor(value: unknown): BaseTaskColor | undefined {
  if (typeof value !== "string") return undefined;
  switch (value.trim().toLowerCase()) {
    case "blue":
      return "blue";
    case "green":
      return "green";
    case "amber":
      return "amber";
    case "rose":
      return "rose";
    case "violet":
      return "violet";
    case "cyan":
      return "cyan";
    case "orange":
      return "orange";
    case "indigo":
      return "indigo";
    default:
      return undefined;
  }
}

export function getBaseTaskBadgeClass(color?: string | null): string {
  const normalized = normalizeBaseTaskColor(color);
  return normalized ? BASE_TASK_COLOR_BADGE_CLASSES[normalized] : BASE_TASK_DEFAULT_BADGE_CLASS;
}

export function pickRandomBaseTaskColor(
  current?: BaseTaskColor,
  random: () => number = Math.random,
): BaseTaskColor {
  const candidates = current
    ? BASE_TASK_COLORS.filter((color) => color !== current)
    : [...BASE_TASK_COLORS];
  const index = Math.min(Math.floor(random() * candidates.length), candidates.length - 1);
  return candidates[index] ?? BASE_TASK_COLORS[0];
}
