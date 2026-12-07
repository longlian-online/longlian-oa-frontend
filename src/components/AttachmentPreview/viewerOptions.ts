import type { ViewerOptions } from "@file-viewer/react";
import { pdfRenderer } from "@file-viewer/renderer-pdf";
import { presentationRenderer } from "@file-viewer/renderer-presentation";
import { spreadsheetRenderer } from "@file-viewer/renderer-spreadsheet";
import { wordRenderer } from "@file-viewer/renderer-word";

const EXTENSIONS_BY_DEFINITION: Record<string, readonly string[]> = {
  pdf: ["pdf"],
  "office-word-openxml": ["docx"],
  "office-word-binary": ["doc"],
  "spreadsheet-openxml": ["xlsx", "xls"],
  "office-presentation-binary": ["ppt"],
  "office-presentation": ["pptx"],
};

interface PreviewRendererDefinition {
  id: string;
  extensions?: readonly string[];
}

interface PreviewRenderer {
  id: string;
  definitions?: readonly PreviewRendererDefinition[];
}

function limitDocumentRenderers<T extends PreviewRenderer>(renderers: readonly T[]): T[] {
  return renderers.flatMap((renderer) => {
    const definitions = (renderer.definitions ?? [])
      .filter((definition) => EXTENSIONS_BY_DEFINITION[definition.id])
      .map((definition) => ({
        ...definition,
        extensions: (definition.extensions ?? []).filter((extension) =>
          EXTENSIONS_BY_DEFINITION[definition.id]?.includes(extension),
        ),
      }))
      .filter((definition) => definition.extensions.length > 0);
    if (definitions.length === 0) return [];
    return [{ ...renderer, definitions }];
  });
}

const documentRenderers = limitDocumentRenderers([
  pdfRenderer,
  wordRenderer,
  spreadsheetRenderer,
  presentationRenderer,
]);

export function createPreviewOptions(theme: "light" | "dark"): ViewerOptions {
  return {
    theme,
    locale: "zh-CN",
    rendererMode: "replace",
    renderers: documentRenderers as unknown as ViewerOptions["renderers"],
    styleIsolation: "shadow",
    pdf: {
      streaming: true,
    },
    toolbar: {
      position: "bottom-right",
      download: false,
      print: false,
      exportHtml: false,
      theme: false,
      permissions: { print: false, "export-html": false },
    },
    beforeOperation: (context) =>
      context.operation !== "print" && context.operation !== "export-html",
  };
}
