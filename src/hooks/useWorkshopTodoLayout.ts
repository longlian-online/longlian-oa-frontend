import { useCallback, useSyncExternalStore } from "react";

import {
  getStoredWorkshopTodoLayout,
  saveWorkshopTodoLayout,
  subscribeWorkshopTodoLayout,
  type WorkshopTodoLayout,
} from "@/lib/workshopTodoLayout";

export interface UseWorkshopTodoLayoutResult {
  layout: WorkshopTodoLayout;
  setLayout: (nextLayout: WorkshopTodoLayout) => void;
}

export function useWorkshopTodoLayout(): UseWorkshopTodoLayoutResult {
  const layout = useSyncExternalStore<WorkshopTodoLayout>(
    subscribeWorkshopTodoLayout,
    () => getStoredWorkshopTodoLayout(),
    () => "single",
  );

  const setLayout = useCallback((nextLayout: WorkshopTodoLayout): void => {
    saveWorkshopTodoLayout(nextLayout);
  }, []);

  return { layout, setLayout };
}
