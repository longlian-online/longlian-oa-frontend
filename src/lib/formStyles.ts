/**
 * 全站统一的文档流表单样式原语，基准对齐「创建企划」表单。
 * 仅用于表单录入控件与结构容器，不影响列表页顶部筛选栏（FilterToolbar / KeywordSearch）。
 */

export const DOC_FORM_CARD_CLASS =
  "@container min-w-0 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] sm:p-6 dark:shadow-none";

export const DOC_FORM_HEADER_CLASS =
  "flex flex-col gap-3 rounded-2xl border border-border bg-card px-5 py-3.5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] sm:flex-row sm:items-center sm:justify-between dark:shadow-none";

export const DOC_TITLE_INPUT_CLASS =
  "h-auto w-full rounded-none border-0 border-b border-border/60 bg-transparent px-0 pb-2.5 text-2xl font-semibold tracking-tight shadow-none transition-colors hover:border-foreground/25 focus-visible:border-foreground/50 focus-visible:bg-transparent focus-visible:ring-0 md:text-2xl dark:bg-transparent dark:focus-visible:bg-transparent";

export const DOC_COMPACT_TITLE_INPUT_CLASS =
  "h-auto w-full rounded-none border-0 border-b border-border/60 bg-transparent px-0 pb-2 text-lg font-semibold tracking-tight shadow-none transition-colors hover:border-foreground/25 focus-visible:border-foreground/50 focus-visible:bg-transparent focus-visible:ring-0 md:text-lg dark:bg-transparent dark:focus-visible:bg-transparent";

export const DOC_INPUT_CLASS =
  "h-9 min-w-0 flex-1 rounded-none border-0 border-b border-border/60 bg-transparent px-1.5 text-sm shadow-none transition-colors hover:border-foreground/20 group-hover:border-foreground/20 focus-visible:border-foreground/45 focus-visible:bg-transparent focus-visible:ring-0 dark:bg-transparent dark:focus-visible:bg-transparent";

export const DOC_DASHED_INPUT_CLASS =
  "h-9 min-w-0 flex-1 rounded-none border-0 border-b border-dashed border-border/70 bg-transparent px-1.5 text-sm font-medium text-muted-foreground shadow-none transition-colors placeholder:font-normal placeholder:text-muted-foreground/60 group-hover:border-foreground/25 focus-visible:border-solid focus-visible:border-foreground/45 focus-visible:bg-transparent focus-visible:text-foreground focus-visible:ring-0 group-focus-within:text-foreground dark:bg-transparent dark:focus-visible:bg-transparent";

export const DOC_SELECT_TRIGGER_CLASS =
  "h-9 min-w-0 flex-1 justify-between rounded-none border-0 border-b border-border/60 bg-transparent px-1.5 text-sm font-medium shadow-none transition-colors hover:bg-transparent hover:border-foreground/20 group-hover:border-foreground/20 focus-visible:border-foreground/45 focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent";

export const DOC_TRIGGER_BUTTON_CLASS =
  "h-9 w-full min-w-0 flex-1 justify-between rounded-none border-0 border-b border-border/60 bg-transparent px-1.5 text-sm font-normal shadow-none transition-colors hover:bg-transparent hover:border-foreground/20 group-hover:border-foreground/20 focus-visible:border-foreground/45 focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent";

export const DOC_TEXTAREA_CLASS =
  "min-h-[104px] resize-none rounded-xl border-transparent bg-muted/25 px-3.5 py-3 shadow-none transition-colors hover:bg-muted/40 focus-visible:border-foreground/25 focus-visible:bg-background focus-visible:ring-0 dark:bg-muted/20 dark:hover:bg-muted/30 dark:focus-visible:bg-background/60";

export const DOC_SUB_PANEL_CLASS = "rounded-xl bg-muted/25 p-3.5 dark:bg-muted/20";

export const DOC_ADD_BUTTON_CLASS =
  "h-8 rounded-xl px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground";

export const DOC_FIELD_LABEL_CLASS = "block text-xs font-medium text-muted-foreground";

export const DOC_SECTION_LABEL_CLASS = "text-sm font-medium text-muted-foreground";
