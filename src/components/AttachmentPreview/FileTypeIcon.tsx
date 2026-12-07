import type { ReactElement } from "react";
import {
  FileArchive,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Presentation,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { fileExtension, previewCategoryOf } from "./previewable";

interface FileTypeIconProps {
  fileName: string;
  className?: string;
}

export default function FileTypeIcon({ fileName, className }: FileTypeIconProps): ReactElement {
  const category = previewCategoryOf(fileName);
  const ext = fileExtension(fileName);
  const iconClass = cn("size-4 shrink-0", className);

  if (category === "image") return <ImageIcon className={iconClass} />;
  if (category === "video") return <Film className={iconClass} />;
  if (category === "audio") return <Music className={iconClass} />;
  if (category === "archive") return <FileArchive className={iconClass} />;
  if (category === "csv" || ext === "xls" || ext === "xlsx") {
    return <FileSpreadsheet className={iconClass} />;
  }
  if (ext === "ppt" || ext === "pptx") {
    return <Presentation className={iconClass} />;
  }
  return <FileText className={iconClass} />;
}
