import { useCallback, useEffect, useMemo, useRef, type ReactElement } from "react";
import FileViewer, { type ViewerState } from "@file-viewer/react";

import { createPreviewOptions } from "./viewerOptions";

interface AttachmentFileViewerProps {
  file: File;
  viewerTheme: "light" | "dark";
  onRenderError?: () => void;
}

export default function AttachmentFileViewer({
  file,
  viewerTheme,
  onRenderError,
}: AttachmentFileViewerProps): ReactElement {
  const options = useMemo(() => createPreviewOptions(viewerTheme), [viewerTheme]);
  const reportedRef = useRef(false);

  useEffect(() => {
    reportedRef.current = false;
  }, [file]);

  const handleStateChange = useCallback(
    (state: ViewerState): void => {
      if (state.error && !reportedRef.current) {
        reportedRef.current = true;
        onRenderError?.();
      }
    },
    [onRenderError],
  );

  return (
    <FileViewer
      key={`${file.name}:${file.size}:${viewerTheme}`}
      className="h-full"
      file={file}
      name={file.name}
      options={options}
      onStateChange={handleStateChange}
    />
  );
}
