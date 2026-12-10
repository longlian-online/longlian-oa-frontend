import { DocsBody, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { use, type ComponentProps, type ReactElement } from "react";
import { ScrollRestoration } from "react-router";

import { getDocsIcon } from "@/lib/docsIcons";
import { cn } from "@/lib/utils";
import type { DocsPageEntry } from "@/lib/docs";

const DOCS_SCREENSHOT_DIMENSIONS: Readonly<Record<string, { width: number; height: number }>> = {
  "base-tasks.webp": { width: 1024, height: 821 },
  "notification-settings.webp": { width: 492, height: 226 },
  "openapi-keys.webp": { width: 492, height: 242 },
  "org-files.webp": { width: 1024, height: 821 },
  "org-invites.webp": { width: 1024, height: 821 },
  "org-switcher.webp": { width: 1024, height: 824 },
  "planning-plaza.webp": { width: 1024, height: 576 },
  "project-detail.webp": { width: 1024, height: 821 },
  "project-progress.webp": { width: 1024, height: 821 },
  "task-claim.webp": { width: 1024, height: 821 },
  "workflow-editor.webp": { width: 1024, height: 821 },
  "workflows-list.webp": { width: 1024, height: 821 },
  "workshop.webp": { width: 1024, height: 821 },
};

function resolveDocsImageDimensions(
  src: string | undefined,
): { width: number; height: number } | undefined {
  if (!src) return undefined;
  const cleanPath = src.split(/[?#]/, 1)[0] ?? "";
  const fileName = cleanPath.split("/").at(-1);
  if (!fileName) return undefined;
  if (fileName in DOCS_SCREENSHOT_DIMENSIONS) {
    return DOCS_SCREENSHOT_DIMENSIONS[fileName];
  }
  // 生产构建时 Vite 会在扩展名前注入 hash（如 planning-plaza-Bwr5DbAl.webp，hash 本身可能含连字符）。
  for (const [name, dims] of Object.entries(DOCS_SCREENSHOT_DIMENSIONS)) {
    const dot = name.lastIndexOf(".");
    if (dot < 0) continue;
    const stem = name.slice(0, dot);
    const ext = name.slice(dot);
    if (fileName.startsWith(`${stem}-`) && fileName.endsWith(ext)) {
      return dims;
    }
  }
  return undefined;
}

function DocsImage({
  src,
  width,
  height,
  className,
  alt = "",
  ...props
}: ComponentProps<"img">): ReactElement {
  const known = width == null && height == null ? resolveDocsImageDimensions(src) : undefined;
  return (
    <img
      {...props}
      src={src}
      alt={alt}
      width={width ?? known?.width}
      height={height ?? known?.height}
      className={cn("h-auto max-w-full", className)}
    />
  );
}

const docsMdxComponents = {
  ...defaultMdxComponents,
  img: DocsImage,
};

interface DocsArticleProps {
  page: DocsPageEntry;
}

export default function DocsArticle({ page }: DocsArticleProps): ReactElement {
  const { body: Content, toc } = use(page.data.load());
  const icon = getDocsIcon(page.data.icon);

  return (
    <DocsPage toc={toc}>
      <ScrollRestoration getKey={(location) => location.pathname + location.hash} />
      <DocsTitle className="flex items-start gap-3 font-medium">
        {icon && (
          <span className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/5 text-primary ring-1 ring-foreground/10 [&_svg]:size-5">
            {icon}
          </span>
        )}
        <span className="min-w-0 wrap-anywhere">{page.data.title}</span>
      </DocsTitle>
      <DocsBody className="prose-headings:font-medium dark:prose-img:brightness-80">
        <Content components={docsMdxComponents} />
      </DocsBody>
    </DocsPage>
  );
}
