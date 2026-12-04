import type { ReactElement } from "react";

import ProjectItemNodeList from "@/components/ProjectItem/ProjectItemNodeList";
import type { ProjectItemNodeVO } from "@/types/projectItem";

interface LegendExample {
  label: string;
  nodes: ProjectItemNodeVO[];
}

const EXAMPLES: LegendExample[] = [
  {
    label: "常规流转",
    nodes: [
      {
        name: "图源",
        sort: 1,
        parallelSort: 0,
        parallelCount: 1,
        state: "COMPLETED",
        taskStatus: "COMPLETED",
      },
      {
        name: "翻译",
        sort: 2,
        parallelSort: 0,
        parallelCount: 1,
        state: "IN_PROGRESS",
        taskStatus: "CLAIMED",
      },
      {
        name: "校对",
        sort: 3,
        parallelSort: 0,
        parallelCount: 1,
        state: "IN_PROGRESS",
        taskStatus: "CLAIMED",
      },
      {
        name: "嵌字",
        sort: 4,
        parallelSort: 0,
        parallelCount: 1,
        state: "IN_PROGRESS",
        taskStatus: "PENDING",
      },
      {
        name: "发布",
        sort: 5,
        parallelSort: 0,
        parallelCount: 1,
        state: "LOCKED",
        taskStatus: null,
      },
    ],
  },
  {
    label: "并行协作",
    nodes: [
      {
        name: "图源",
        sort: 1,
        parallelSort: 0,
        parallelCount: 1,
        state: "COMPLETED",
        taskStatus: "COMPLETED",
      },
      {
        name: "翻译",
        sort: 2,
        parallelSort: 0,
        parallelCount: 2,
        state: "IN_PROGRESS",
        taskStatus: "CLAIMED",
      },
      {
        name: "翻译",
        sort: 2,
        parallelSort: 1,
        parallelCount: 2,
        state: "IN_PROGRESS",
        taskStatus: "PENDING",
      },
      {
        name: "校对",
        sort: 3,
        parallelSort: 0,
        parallelCount: 1,
        state: "IN_PROGRESS",
        taskStatus: "PENDING",
      },
    ],
  },
  {
    label: "当前待接取",
    nodes: [
      {
        name: "图源",
        sort: 1,
        parallelSort: 0,
        parallelCount: 1,
        state: "IN_PROGRESS",
        taskStatus: "PENDING",
      },
      {
        name: "翻译",
        sort: 2,
        parallelSort: 0,
        parallelCount: 1,
        state: "IN_PROGRESS",
        taskStatus: "PENDING",
      },
      {
        name: "校对",
        sort: 3,
        parallelSort: 0,
        parallelCount: 1,
        state: "IN_PROGRESS",
        taskStatus: "CLAIMED",
      },
    ],
  },
];

export function ProjectItemNodeLegend(): ReactElement {
  return (
    <div className="not-prose my-4 flex flex-col gap-2 rounded-xl border border-border bg-card p-3">
      {EXAMPLES.map((example) => (
        <div
          key={example.label}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-secondary/45 px-3 py-2"
        >
          <span className="w-20 shrink-0 text-xs font-medium text-muted-foreground">
            {example.label}
          </span>
          <div className="min-w-0 flex-1">
            <ProjectItemNodeList nodes={example.nodes} />
          </div>
        </div>
      ))}
    </div>
  );
}
