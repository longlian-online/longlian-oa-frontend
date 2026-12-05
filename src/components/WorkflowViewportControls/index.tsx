import { Controls, Panel } from "@xyflow/react";

export default function WorkflowViewportControls() {
  return (
    <>
      <Controls
        showInteractive={false}
        aria-label="画布导航"
        className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none [&>button]:!border-border [&>button]:!bg-card [&>button]:!text-foreground [&>button:hover]:!bg-muted [&>button>svg]:!fill-current"
      />
      <Panel
        position="bottom-right"
        className="!pointer-events-none hidden rounded-xl border border-border bg-card/95 px-3 py-1.5 text-[11px] leading-5 text-muted-foreground shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none sm:block"
      >
        <p>滚轮移动 · Ctrl / ⌘ + 滚轮缩放</p>
        <p>拖拽空白处移动 · 双指捏合缩放</p>
      </Panel>
    </>
  );
}
