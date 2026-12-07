import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type WheelEvent,
} from "react";
import {
  ArrowLeftRight,
  Download,
  Grid2x2,
  Loader2,
  Maximize2,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ImagePreviewRendererProps {
  fileName: string;
  file?: File;
  url?: string;
  onDownload?: () => void;
  onRenderError?: () => void;
}

type FitPreset = "contain" | "width" | "actual" | "custom";

const MIN_SCALE = 0.1;
const MAX_SCALE = 8;
const ZOOM_STEP = 1.25;

function clampScale(next: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
}

export default function ImagePreviewRenderer({
  fileName,
  file,
  url,
  onDownload,
  onRenderError,
}: ImagePreviewRendererProps): ReactElement {
  const viewportRef = useRef<HTMLDivElement>(null);
  const transformLayerRef = useRef<HTMLDivElement>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [preset, setPreset] = useState<FitPreset>("contain");
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [checkerboard, setCheckerboard] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragOriginRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  useEffect(() => {
    if (!file) {
      setObjectUrl(null);
      return;
    }
    const created = URL.createObjectURL(file);
    setObjectUrl(created);
    return () => {
      URL.revokeObjectURL(created);
    };
  }, [file]);

  const activeSrc = objectUrl ?? url ?? "";

  useEffect(() => {
    setStatus("loading");
    setNaturalSize(null);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    setPreset("contain");
    setScale(1);
  }, [activeSrc]);

  const computePresetView = useCallback(
    (
      targetPreset: Exclude<FitPreset, "custom">,
      dims: { width: number; height: number },
      rot: number,
    ): { nextScale: number; nextOffset: { x: number; y: number } } => {
      const viewport = viewportRef.current;
      if (!viewport || dims.width <= 0 || dims.height <= 0) {
        return { nextScale: 1, nextOffset: { x: 0, y: 0 } };
      }
      const quarterTurn = Math.abs(rot / 90) % 2 === 1;
      const effectiveW = quarterTurn ? dims.height : dims.width;
      const effectiveH = quarterTurn ? dims.width : dims.height;
      const pad = 32;
      const availW = Math.max(120, viewport.clientWidth - pad);
      const availH = Math.max(120, viewport.clientHeight - pad);

      if (targetPreset === "actual") {
        return { nextScale: 1, nextOffset: { x: 0, y: 0 } };
      }
      if (targetPreset === "width") {
        const fitWidthScale = clampScale(Math.min(2, availW / effectiveW));
        const scaledH = effectiveH * fitWidthScale;
        const startTopOffset = scaledH > availH ? (scaledH - availH) / 2 : 0;
        return { nextScale: fitWidthScale, nextOffset: { x: 0, y: startTopOffset } };
      }
      const fitScale = clampScale(Math.min(1, availW / effectiveW, availH / effectiveH));
      return { nextScale: fitScale, nextOffset: { x: 0, y: 0 } };
    },
    [],
  );

  const applyPreset = useCallback(
    (nextPreset: Exclude<FitPreset, "custom">, rot = rotation, dims = naturalSize): void => {
      setPreset(nextPreset);
      if (!dims) return;
      const { nextScale, nextOffset } = computePresetView(nextPreset, dims, rot);
      setScale(nextScale);
      setOffset(nextOffset);
    },
    [computePresetView, naturalSize, rotation],
  );

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !naturalSize || preset === "custom") return;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const { nextScale, nextOffset } = computePresetView(preset, naturalSize, rotation);
      setScale(nextScale);
      setOffset(nextOffset);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [computePresetView, naturalSize, preset, rotation]);

  useLayoutEffect(() => {
    const layer = transformLayerRef.current;
    if (!layer) return;
    layer.style.transform = `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale}) rotate(${rotation}deg)`;
  }, [offset.x, offset.y, rotation, scale]);

  function handleImageLoad(width: number, height: number): void {
    const dims = { width, height };
    setNaturalSize(dims);
    setStatus("ready");
    const initialPreset: Exclude<FitPreset, "custom"> =
      height / Math.max(1, width) >= 2.2 ? "width" : "contain";
    setPreset(initialPreset);
    const { nextScale, nextOffset } = computePresetView(initialPreset, dims, 0);
    setScale(nextScale);
    setOffset(nextOffset);
  }

  function zoomAroundPoint(factor: number, clientX?: number, clientY?: number): void {
    const viewport = viewportRef.current;
    const nextScale = clampScale(scale * factor);
    if (nextScale === scale) return;
    setPreset("custom");
    if (!viewport || clientX === undefined || clientY === undefined) {
      setScale(nextScale);
      return;
    }
    const rect = viewport.getBoundingClientRect();
    const relX = clientX - (rect.left + rect.width / 2);
    const relY = clientY - (rect.top + rect.height / 2);
    const ratio = nextScale / scale;
    setOffset((prev) => ({
      x: relX - (relX - prev.x) * ratio,
      y: relY - (relY - prev.y) * ratio,
    }));
    setScale(nextScale);
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>): void {
    if (status !== "ready") return;
    if (!event.ctrlKey && !event.metaKey && preset === "width" && Math.abs(event.deltaY) > 0) {
      setOffset((prev) => ({ x: prev.x, y: prev.y - event.deltaY }));
      return;
    }
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.14 : 1 / 1.14;
    zoomAroundPoint(factor, event.clientX, event.clientY);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>): void {
    if (status !== "ready" || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragOriginRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
    };
    setDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>): void {
    const drag = dragOriginRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setOffset({
      x: drag.originX + dx,
      y: drag.originY + dy,
    });
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>): void {
    if (dragOriginRef.current?.pointerId === event.pointerId) {
      dragOriginRef.current = null;
      setDragging(false);
    }
  }

  function handleDoubleClick(event: MouseEvent<HTMLDivElement>): void {
    if (status !== "ready" || !naturalSize) return;
    if (preset === "actual") {
      applyPreset("contain");
    } else {
      zoomAroundPoint(1 / scale, event.clientX, event.clientY);
      setPreset("actual");
      setScale(1);
    }
  }

  function rotateBy(delta: number): void {
    const nextRot = (rotation + delta + 360) % 360;
    setRotation(nextRot);
    if (preset !== "custom" && naturalSize) {
      const { nextScale, nextOffset } = computePresetView(preset, naturalSize, nextRot);
      setScale(nextScale);
      setOffset(nextOffset);
    }
  }

  if (status === "error" || !activeSrc) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-muted-foreground">无法加载该图片预览，请下载原文件后查看。</p>
        {onDownload && (
          <Button type="button" variant="outline" size="sm" onClick={onDownload}>
            <Download data-icon="inline-start" />
            下载原图
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex size-full min-h-0 flex-col overflow-hidden bg-muted/35 select-none dark:bg-background">
      <div
        ref={viewportRef}
        data-slot="image-preview-stage"
        className={cn(
          "relative flex min-h-0 flex-1 items-center justify-center overflow-hidden touch-none",
          checkerboard &&
            "bg-[radial-gradient(color-mix(in_oklab,var(--foreground)_10%,transparent)_1px,transparent_1px)] [background-size:16px_16px]",
          status === "ready" && (dragging ? "cursor-grabbing" : "cursor-grab"),
        )}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
      >
        {status === "loading" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
              正在加载图片…
            </span>
          </div>
        )}
        <div
          ref={transformLayerRef}
          className={cn(
            "origin-center will-change-transform",
            !dragging && "transition-transform duration-150 ease-out motion-reduce:transition-none",
            status === "ready" ? "opacity-100" : "opacity-0",
          )}
        >
          <img
            src={activeSrc}
            alt={fileName}
            draggable={false}
            className="block max-h-none max-w-none select-none rounded-sm ring-1 ring-foreground/8"
            onLoad={(event) =>
              handleImageLoad(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)
            }
            onError={() => {
              setStatus("error");
              onRenderError?.();
            }}
          />
        </div>
      </div>

      {status === "ready" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-3">
          <div
            role="toolbar"
            aria-label="图片预览控制栏"
            className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-full border border-border bg-popover/92 px-2 py-1 text-xs shadow-[0_8px_24px_rgb(0_0_0/0.08)] backdrop-blur-md dark:shadow-none"
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="缩小"
              title="缩小"
              disabled={scale <= MIN_SCALE}
              onClick={() => zoomAroundPoint(1 / ZOOM_STEP)}
            >
              <ZoomOut />
            </Button>
            <span className="min-w-12 px-1 text-center font-medium tabular-nums text-foreground">
              {Math.round(scale * 100)}%
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="放大"
              title="放大"
              disabled={scale >= MAX_SCALE}
              onClick={() => zoomAroundPoint(ZOOM_STEP)}
            >
              <ZoomIn />
            </Button>

            <span className="mx-0.5 h-3.5 w-px bg-border" aria-hidden="true" />

            <Button
              type="button"
              variant={preset === "contain" ? "secondary" : "ghost"}
              size="xs"
              aria-label="适应窗口"
              title="适应窗口"
              onClick={() => applyPreset("contain")}
            >
              <Maximize2 className="size-3.5" />
              适应
            </Button>
            <Button
              type="button"
              variant={preset === "width" ? "secondary" : "ghost"}
              size="xs"
              aria-label="适应页宽"
              title="适应页宽（适合长条漫纵向滚读）"
              onClick={() => applyPreset("width")}
            >
              <ArrowLeftRight className="size-3.5" />
              适宽
            </Button>
            <Button
              type="button"
              variant={preset === "actual" ? "secondary" : "ghost"}
              size="xs"
              className="tabular-nums"
              aria-label="原始像素 1:1"
              title="原始像素 1:1"
              onClick={() => applyPreset("actual")}
            >
              1:1
            </Button>

            <span className="mx-0.5 h-3.5 w-px bg-border" aria-hidden="true" />

            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="逆时针旋转"
              title="逆时针旋转 90°"
              onClick={() => rotateBy(-90)}
            >
              <RotateCcw />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="顺时针旋转"
              title="顺时针旋转 90°"
              onClick={() => rotateBy(90)}
            >
              <RotateCw />
            </Button>
            <Button
              type="button"
              variant={checkerboard ? "secondary" : "ghost"}
              size="icon-xs"
              aria-label="切换透明背景网格"
              aria-pressed={checkerboard}
              title="切换透明背景网格"
              onClick={() => setCheckerboard((prev) => !prev)}
            >
              <Grid2x2 />
            </Button>

            {naturalSize && (
              <>
                <span className="mx-0.5 h-3.5 w-px bg-border" aria-hidden="true" />
                <span className="px-1.5 text-[11px] tabular-nums text-muted-foreground">
                  {naturalSize.width} × {naturalSize.height}
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
