import type { AttachmentPreviewSource } from "@/lib/analytics";

export interface AttachmentPreviewItem {
  key?: string;
  fileName: string;
  fileSize?: number;
  file?: File;
  resolveUrl?: (signal: AbortSignal) => Promise<string>;
  onDownload?: () => void;
}

export interface AttachmentPreviewRequest extends AttachmentPreviewItem {
  owner: symbol;
  source: AttachmentPreviewSource;
  items?: AttachmentPreviewItem[];
  initialIndex?: number;
}

type PreviewListener = (request: AttachmentPreviewRequest) => void;
type PreviewCloser = (owner?: symbol) => void;

let listener: PreviewListener | null = null;
let closer: PreviewCloser | null = null;
let activeOwner: symbol | null = null;
let previewDocked = false;
const dockedListeners = new Set<() => void>();

export function registerAttachmentPreview(
  nextListener: PreviewListener,
  nextCloser: PreviewCloser,
): () => void {
  listener = nextListener;
  closer = nextCloser;
  return () => {
    if (listener === nextListener) listener = null;
    if (closer === nextCloser) closer = null;
    activeOwner = null;
    setAttachmentPreviewDocked(false);
  };
}

export function setAttachmentPreviewDocked(next: boolean): void {
  if (previewDocked === next) return;
  previewDocked = next;
  for (const fn of dockedListeners) fn();
}

export function subscribeAttachmentPreviewDocked(fn: () => void): () => void {
  dockedListeners.add(fn);
  return () => {
    dockedListeners.delete(fn);
  };
}

export function getAttachmentPreviewDocked(): boolean {
  return previewDocked;
}

export function notifyAttachmentPreviewOwner(owner: symbol | null): void {
  activeOwner = owner;
}

export function isAttachmentPreviewOpen(owner?: symbol): boolean {
  if (activeOwner === null) return false;
  return owner ? activeOwner === owner : true;
}

export function openAttachmentPreview(request: AttachmentPreviewRequest): void {
  listener?.(request);
}

export function closeAttachmentPreview(owner?: symbol): void {
  closer?.(owner);
}
