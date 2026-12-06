import { useLayoutEffect, useMemo, useRef, type ReactElement } from "react";
import FileViewer from "@file-viewer/react";

import { createPreviewOptions } from "./viewerOptions";

interface AttachmentFileViewerProps {
  sourceKey: string;
  fileName: string;
  file?: File;
  url?: string;
  viewerTheme: "light" | "dark";
}

const LIGHT_HOST_TOKENS: ReadonlyArray<[string, string]> = [
  ["--file-viewer-bg", "var(--muted)"],
  ["--file-viewer-content-bg", "var(--muted)"],
  ["--file-viewer-text", "var(--foreground)"],
  ["--file-viewer-muted", "var(--muted-foreground)"],
  ["--file-viewer-font", "var(--font-sans)"],
  ["--file-viewer-border", "var(--border)"],
  ["--file-viewer-toolbar-bg", "color-mix(in oklab, var(--popover) 92%, transparent)"],
  ["--file-viewer-toolbar-border", "var(--border)"],
  ["--file-viewer-toolbar-shadow", "0 8px 24px rgb(0 0 0 / 0.08)"],
  ["--file-viewer-group-bg", "var(--secondary)"],
  ["--file-viewer-group-border", "var(--border)"],
  ["--file-viewer-button-color", "var(--foreground)"],
  ["--file-viewer-button-hover-bg", "var(--accent)"],
  ["--file-viewer-button-hover-color", "var(--accent-foreground)"],
  ["--file-viewer-focus-ring", "color-mix(in oklab, var(--ring) 35%, transparent)"],
];

const DARK_HOST_TOKENS: ReadonlyArray<[string, string]> = [
  ["--file-viewer-bg", "var(--background)"],
  ["--file-viewer-content-bg", "var(--background)"],
  ["--file-viewer-text", "var(--foreground)"],
  ["--file-viewer-muted", "var(--muted-foreground)"],
  ["--file-viewer-font", "var(--font-sans)"],
  ["--file-viewer-border", "var(--border)"],
  ["--file-viewer-toolbar-bg", "color-mix(in oklab, var(--popover) 94%, transparent)"],
  ["--file-viewer-toolbar-border", "var(--border)"],
  ["--file-viewer-toolbar-shadow", "none"],
  ["--file-viewer-group-bg", "var(--secondary)"],
  ["--file-viewer-group-border", "var(--border)"],
  ["--file-viewer-button-color", "var(--foreground)"],
  ["--file-viewer-button-hover-bg", "var(--accent)"],
  ["--file-viewer-button-hover-color", "var(--accent-foreground)"],
  ["--file-viewer-focus-ring", "color-mix(in oklab, var(--ring) 40%, transparent)"],
];

export default function AttachmentFileViewer({
  sourceKey,
  fileName,
  file,
  url,
  viewerTheme,
}: AttachmentFileViewerProps): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const options = useMemo(() => createPreviewOptions(viewerTheme), [viewerTheme]);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const tokens = viewerTheme === "dark" ? DARK_HOST_TOKENS : LIGHT_HOST_TOKENS;
    for (const [prop, value] of tokens) {
      el.style.setProperty(prop, value);
    }
  }, [viewerTheme]);

  return (
    <div ref={hostRef} className="size-full min-h-0 min-w-0">
      <FileViewer
        key={sourceKey}
        className="h-full"
        file={file}
        url={file ? undefined : url}
        name={fileName}
        options={options}
      />
    </div>
  );
}
