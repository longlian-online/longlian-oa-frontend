import { createContext, lazy, Suspense, useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";

const ConfirmDialogModal = lazy(() => import("./ConfirmDialogModal"));

export interface ConfirmDialogOptions {
  title?: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "default" | "destructive";
}

interface ConfirmDialogRequest extends Required<ConfirmDialogOptions> {
  id: number;
  resolve: (confirmed: boolean) => void;
}

export type ConfirmDialogContextValue = (options?: ConfirmDialogOptions) => Promise<boolean>;

export const ConfirmDialogContext = createContext<ConfirmDialogContextValue | null>(null);

interface ConfirmDialogProviderProps {
  children: ReactNode;
}

let nextConfirmId = 1;

const DEFAULT_OPTIONS: Required<ConfirmDialogOptions> = {
  title: "确认操作",
  description: "该操作执行后可能无法撤销，请确认是否继续。",
  confirmText: "确认",
  cancelText: "取消",
  variant: "default",
};

export function ConfirmDialogProvider({ children }: ConfirmDialogProviderProps) {
  const [hasOpened, setHasOpened] = useState(false);
  const [currentRequest, setCurrentRequest] = useState<ConfirmDialogRequest | null>(null);

  const confirm = useCallback<ConfirmDialogContextValue>((options) => {
    return new Promise<boolean>((resolve) => {
      setHasOpened(true);
      setCurrentRequest({
        ...DEFAULT_OPTIONS,
        ...options,
        id: nextConfirmId,
        resolve,
      });
      nextConfirmId += 1;
    });
  }, []);

  const contextValue = useMemo(() => confirm, [confirm]);

  const handleClose = useCallback(
    (confirmed: boolean): void => {
      if (!currentRequest) return;
      currentRequest.resolve(confirmed);
      setCurrentRequest(null);
    },
    [currentRequest],
  );

  return (
    <ConfirmDialogContext.Provider value={contextValue}>
      {children}
      {hasOpened && (
        <Suspense fallback={null}>
          <ConfirmDialogModal request={currentRequest} onResolve={handleClose} />
        </Suspense>
      )}
    </ConfirmDialogContext.Provider>
  );
}
