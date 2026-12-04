import { useMemo, useState, type ReactElement } from "react";
import { ChevronDown, Copy, Eye } from "lucide-react";

import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  hasRosterParticipants,
  renderStaffRoster,
  type StaffRosterContext,
} from "@/lib/staffRoster";
import type { StaffTemplateVO } from "@/types/staffTemplate";

interface StaffRosterCopyControlProps {
  templates: readonly StaffTemplateVO[];
  context: StaffRosterContext;
  itemTitle: string;
}

export default function StaffRosterCopyControl({
  templates,
  context,
  itemTitle,
}: StaffRosterCopyControlProps): ReactElement {
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [draftText, setDraftText] = useState("");

  const defaultTemplate = useMemo(
    () => templates.find((template) => template.isDefault) ?? templates[0],
    [templates],
  );
  const defaultRoster = useMemo(
    () => (defaultTemplate ? renderStaffRoster(defaultTemplate, context) : ""),
    [context, defaultTemplate],
  );
  const hasAnyParticipant = useMemo(
    () => hasRosterParticipants(context.instances),
    [context.instances],
  );

  async function copyText(text: string, templateName?: string): Promise<boolean> {
    if (!text) {
      $tip("当前模板下暂无可复制的参与人", "error");
      return false;
    }
    try {
      await navigator.clipboard.writeText(text);
      const suffix = templateName ? `（${templateName}）` : "";
      $tip(`${itemTitle} · 参与名单已复制${suffix}`, "success");
      return true;
    } catch {
      $tip("复制失败，请手动复制", "error");
      return false;
    }
  }

  async function handleCopyWithTemplate(template: StaffTemplateVO): Promise<void> {
    setMenuOpen(false);
    const rendered = renderStaffRoster(template, context);
    await copyText(rendered, template.name);
  }

  function handleOpenPreview(): void {
    if (!defaultTemplate) return;
    setMenuOpen(false);
    setSelectedTemplateId(defaultTemplate.id);
    setDraftText(renderStaffRoster(defaultTemplate, context));
    setPreviewOpen(true);
  }

  function handleSelectPreviewTemplate(templateId: string | null): void {
    if (!templateId) return;
    const found = templates.find((template) => template.id === templateId);
    if (!found) return;
    setSelectedTemplateId(found.id);
    setDraftText(renderStaffRoster(found, context));
  }

  async function handleCopyPreview(): Promise<void> {
    const selected = templates.find((template) => template.id === selectedTemplateId);
    const copied = await copyText(draftText, selected?.name);
    if (copied) setPreviewOpen(false);
  }

  const activePreviewTemplate =
    templates.find((template) => template.id === selectedTemplateId) ?? defaultTemplate;

  return (
    <>
      <div className="inline-flex shrink-0 items-center">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 rounded-l-full rounded-r-none border-r-0 px-3.5"
          disabled={!defaultRoster}
          title={defaultRoster ? "复制参与名单" : "暂无参与人"}
          onClick={() => void copyText(defaultRoster)}
        >
          <Copy data-icon="inline-start" />
          复制参与名单
        </Button>
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-l-none rounded-r-full px-2"
                disabled={!hasAnyParticipant}
                aria-label="选择参与名单模板"
                title={hasAnyParticipant ? "选择模板或预览" : "暂无参与人"}
              >
                <ChevronDown className="size-3.5" />
              </Button>
            }
          />
          <PopoverContent align="end" className="w-56 p-1.5">
            <div className="flex flex-col gap-0.5">
              {templates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-muted"
                  onClick={() => void handleCopyWithTemplate(template)}
                >
                  <span className="truncate">{template.name}</span>
                  {template.isDefault ? (
                    <Badge variant="secondary" className="shrink-0 text-[11px]">
                      默认
                    </Badge>
                  ) : null}
                </button>
              ))}
              <Separator className="my-1" />
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-muted"
                onClick={handleOpenPreview}
              >
                <Eye className="size-3.5 shrink-0 text-muted-foreground" />
                <span>预览并复制</span>
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>参与名单预览</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="roster-preview-template">模板</Label>
              <Select
                value={activePreviewTemplate?.id ?? ""}
                onValueChange={handleSelectPreviewTemplate}
              >
                <SelectTrigger id="roster-preview-template" className="w-full">
                  <SelectValue>{activePreviewTemplate?.name ?? ""}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {templates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="roster-preview-text">名单内容</Label>
              <Textarea
                id="roster-preview-text"
                aria-label="名单内容"
                rows={10}
                value={draftText}
                onChange={(event) => setDraftText(event.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPreviewOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={!draftText.trim()}
              onClick={() => void handleCopyPreview()}
            >
              <Copy data-icon="inline-start" />
              复制
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
