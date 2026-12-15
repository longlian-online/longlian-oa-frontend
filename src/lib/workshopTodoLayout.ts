import { getUserId, subscribeSession } from "@/lib/session";

export type WorkshopTodoLayout = "single" | "split";

const STORAGE_KEY_PREFIX = "workshop-todo-layout";

let memoryFallbackLayout: WorkshopTodoLayout = "single";
const listeners = new Set<() => void>();

function resolveStorageKey(userId: string | null = getUserId()): string {
  const normalized = userId?.trim();
  return normalized ? `${STORAGE_KEY_PREFIX}:${normalized}` : STORAGE_KEY_PREFIX;
}

export function isWorkshopTodoLayout(value: string | null): value is WorkshopTodoLayout {
  return value === "single" || value === "split";
}

export function getStoredWorkshopTodoLayout(
  userId: string | null = getUserId(),
): WorkshopTodoLayout {
  try {
    const stored = localStorage.getItem(resolveStorageKey(userId));
    if (isWorkshopTodoLayout(stored)) return stored;
    return "single";
  } catch {
    return memoryFallbackLayout;
  }
}

export function saveWorkshopTodoLayout(
  layout: WorkshopTodoLayout,
  userId: string | null = getUserId(),
): void {
  memoryFallbackLayout = layout;
  try {
    localStorage.setItem(resolveStorageKey(userId), layout);
  } catch {
    // 浏览器禁用存储时仅在当前内存中保留偏好。
  }
  for (const listener of listeners) listener();
}

export function subscribeWorkshopTodoLayout(listener: () => void): () => void {
  listeners.add(listener);
  const unsubscribeSession = subscribeSession(listener);
  const handleStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key.startsWith(STORAGE_KEY_PREFIX)) {
      listener();
    }
  };
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("storage", handleStorage);
  }
  return (): void => {
    listeners.delete(listener);
    unsubscribeSession();
    if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}
