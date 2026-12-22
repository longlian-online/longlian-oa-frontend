import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/api/apiError";
import { abortMultipartUpload, createFileUpload, initMultipartUpload } from "@/api/file";
import { useApiMutation } from "@/hooks/queries/useApiQuery";
import { $tip } from "@/components/tip";
import {
  formatFileSizeBucket,
  normalizeFileExtension,
  trackEvent,
  type FileUploadFailStage,
  type FileUploadMode,
} from "@/lib/analytics";
import { requestImageCrop, UploadCancelledError } from "@/lib/imageCropRequest";
import {
  isOptimizableImageBizType,
  optimizeImageForUpload,
  PROJECT_IMAGE_MAX_BYTES,
  SITE_ICON_MAX_BYTES,
  STATIC_IMAGE_ACCEPT,
} from "@/lib/imageCrop";
import {
  computeCompletedBytes,
  executeMultipartSession,
  MULTIPART_THRESHOLD_BYTES,
  MultipartInterruptedError,
  type MultipartSession,
} from "@/lib/multipartUpload";
import { getSessionSnapshot, type SessionSnapshot } from "@/lib/session";
import { isScopeCurrent } from "@/lib/queryKeys";
import { AuthExpiredError } from "@/lib/authError";

import type {
  CreateFileReqDTO,
  FileValidationOptions,
  UploadedFileInfo,
  UploadBizType,
  UploadProgress,
} from "@/types/file";

const DEFAULT_MAX_SIZE = 50 * 1024 * 1024;
const ARCHIVE_MAX_SIZE = 500 * 1024 * 1024;
const ARCHIVE_EXTENSIONS: Record<string, true> = { zip: true, rar: true, "7z": true };
const DEFAULT_ACCEPT = [
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
  "bmp",
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "txt",
  "csv",
  "zip",
  "rar",
  "7z",
  "mp4",
  "webm",
  "mp3",
  "wav",
  "ogg",
  "oga",
  "opus",
  "m4a",
  "aac",
  "flac",
  "weba",
];

const MIME_BY_EXT: Record<string, string[]> = {
  jpg: ["image/jpeg", "image/jpg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  gif: ["image/gif"],
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  xls: ["application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ppt: ["application/vnd.ms-powerpoint"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  txt: ["text/plain"],
  csv: ["text/csv", "application/vnd.ms-excel"],
  webp: ["image/webp"],
  avif: ["image/avif"],
  bmp: ["image/bmp"],
  zip: ["application/zip", "application/x-zip-compressed"],
  rar: ["application/vnd.rar", "application/x-rar-compressed"],
  "7z": ["application/x-7z-compressed"],
  mp4: ["video/mp4"],
  webm: ["video/webm"],
  mp3: ["audio/mpeg", "audio/mp3"],
  wav: ["audio/wav", "audio/x-wav", "audio/wave"],
  ogg: ["audio/ogg"],
  oga: ["audio/ogg"],
  opus: ["audio/ogg", "audio/opus"],
  m4a: ["audio/mp4", "audio/x-m4a", "audio/m4a"],
  aac: ["audio/aac"],
  flac: ["audio/flac"],
  weba: ["audio/webm"],
};

const ARCHIVE_MIME_ALIASES: Record<string, string[]> = {
  zip: [
    "application/x-zip",
    "application/zip-compressed",
    "multipart/x-zip",
    "application/x-compressed",
    "application/octet-stream",
  ],
  rar: [
    "application/x-rar",
    "application/rar",
    "application/x-compressed",
    "application/octet-stream",
  ],
  "7z": [
    "application/7z",
    "application/x-7z",
    "application/x-compressed",
    "application/octet-stream",
  ],
};

interface UploadFileOptions extends FileValidationOptions {
  bizType: UploadBizType;
  bizId: string;
  /** 文件已经裁成目标比例时跳过裁剪窗。 */
  skipCrop?: boolean;
}

interface InterruptedMultipartState {
  session: MultipartSession;
  scope: "account" | "org";
  started: SessionSnapshot;
  bizType: UploadBizType;
  webpConverted: boolean;
}

export interface UseUploadFileResult {
  uploading: boolean;
  progress: UploadProgress | null;
  uploadFile: (file: File, options: UploadFileOptions) => Promise<UploadedFileInfo>;
  retryUpload: () => Promise<UploadedFileInfo | null>;
  cancelUpload: () => void;
}

export function getFileExt(fileName: string): string {
  const lastDotIndex = fileName.lastIndexOf(".");
  if (lastDotIndex < 0 || lastDotIndex === fileName.length - 1) return "";
  return fileName.slice(lastDotIndex + 1).toLowerCase();
}

function normalizeMimeType(file: File, fileExt: string): string {
  const rawMime = file.type.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  if (rawMime === "image/jpg") return "image/jpeg";
  if (rawMime) {
    if (ARCHIVE_MIME_ALIASES[fileExt]?.includes(rawMime)) {
      return MIME_BY_EXT[fileExt]?.[0] ?? rawMime;
    }
    return rawMime;
  }
  return MIME_BY_EXT[fileExt]?.[0] ?? "application/octet-stream";
}

function formatFileSize(size: number): string {
  if (size < 1024 * 1024) {
    return `${Math.ceil(size / 1024)}KB`;
  }
  return `${(size / 1024 / 1024).toFixed(1)}MB`;
}

export function validateFile(file: File, options: FileValidationOptions): string | null {
  const accept = options.accept ?? DEFAULT_ACCEPT;
  const fileExt = getFileExt(file.name);
  const maxSize =
    options.maxSize ?? (ARCHIVE_EXTENSIONS[fileExt] ? ARCHIVE_MAX_SIZE : DEFAULT_MAX_SIZE);
  const fileMime = normalizeMimeType(file, fileExt);

  if (!fileExt || !accept.map((item) => item.toLowerCase()).includes(fileExt)) {
    return `仅支持 ${accept.join("、")} 格式`;
  }

  const expectedMimeTypes = MIME_BY_EXT[fileExt] ?? [];
  if (expectedMimeTypes.length > 0 && !expectedMimeTypes.includes(fileMime)) {
    return "文件类型与扩展名不匹配";
  }

  if (file.size > maxSize) {
    return `文件大小不能超过 ${formatFileSize(maxSize)}`;
  }

  return null;
}

async function uploadToPresignedUrl(
  uploadUrl: string,
  file: File,
  contentDisposition?: string,
  signal?: AbortSignal,
): Promise<void> {
  if (!uploadUrl) return;

  const fileExt = getFileExt(file.name);
  const fileMime = normalizeMimeType(file, fileExt);
  const init: RequestInit = {
    method: "PUT",
    headers: contentDisposition
      ? { "Content-Type": fileMime, "Content-Disposition": contentDisposition }
      : { "Content-Type": fileMime },
    body: file,
  };
  if (signal) {
    init.signal = signal;
  }
  const response = await fetch(uploadUrl, init);

  if (!response.ok) {
    throw new Error(`文件上传失败：${response.status}`);
  }
}

function abortRemoteMultipartQuietly(fileId: string, uploadId: string): void {
  void abortMultipartUpload({ fileId, uploadId }).catch(() => {
    /* 释放远端碎片失败时由 COS 生命周期规则兜底清理。 */
  });
}

export function useUploadFile(): UseUploadFileResult {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const activeUploads = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const activeMultipartRef = useRef<{ fileId: string; uploadId: string } | null>(null);
  const interruptedRef = useRef<InterruptedMultipartState | null>(null);

  const allocation = useApiMutation({
    mutationFn: (dto: CreateFileReqDTO) => createFileUpload(dto),
    allowConcurrent: true,
  });
  const avatarAllocation = useApiMutation({
    mutationFn: (dto: CreateFileReqDTO) => createFileUpload(dto),
    allowConcurrent: true,
    scope: "account",
  });
  const multipartAllocation = useApiMutation({
    mutationFn: (dto: CreateFileReqDTO) => initMultipartUpload(dto),
    allowConcurrent: true,
  });

  const cancelUpload = useCallback((): void => {
    const controller = controllerRef.current;
    controllerRef.current = null;
    if (controller) {
      controller.abort();
    }
    const target = activeMultipartRef.current ?? interruptedRef.current?.session ?? null;
    activeMultipartRef.current = null;
    interruptedRef.current = null;
    if (target) {
      abortRemoteMultipartQuietly(target.fileId, target.uploadId);
    }
    setProgress(null);
  }, []);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
      const target = activeMultipartRef.current ?? interruptedRef.current?.session ?? null;
      if (target) {
        abortRemoteMultipartQuietly(target.fileId, target.uploadId);
      }
    };
  }, []);

  const runMultipart = async (
    session: MultipartSession,
    scope: "account" | "org",
    started: SessionSnapshot,
    bizType: UploadBizType,
    webpConverted: boolean,
    isManualRetry = false,
  ): Promise<UploadedFileInfo> => {
    const ensureCurrent = (): void => {
      if (!isScopeCurrent(scope, started)) throw new DOMException("会话已切换", "AbortError");
    };
    const controller = new AbortController();
    controllerRef.current = controller;
    activeMultipartRef.current = { fileId: session.fileId, uploadId: session.uploadId };
    interruptedRef.current = null;

    let retried = isManualRetry;
    let multipartStage: FileUploadFailStage = "upload";
    activeUploads.current += 1;
    setUploading(true);
    try {
      await executeMultipartSession(session, {
        signal: controller.signal,
        onProgress: (nextProgress) => {
          if (nextProgress.phase === "retrying") retried = true;
          if (nextProgress.phase === "completing") multipartStage = "complete";
          setProgress(nextProgress);
        },
        ensureCurrent,
      });

      ensureCurrent();
      activeMultipartRef.current = null;
      controllerRef.current = null;
      setProgress(null);

      trackEvent("file_upload_complete", {
        biz_type: bizType,
        mode: "multipart",
        file_ext: normalizeFileExtension(session.fileName),
        size_bucket: formatFileSizeBucket(session.fileSize),
        webp_converted: webpConverted,
        retried,
      });

      const uploadedFile: UploadedFileInfo = {
        fileId: session.fileId,
        fileName: session.fileName,
        fileSize: session.fileSize,
        fileMime: session.fileMime,
        previewUrl: session.fileMime.startsWith("image/")
          ? URL.createObjectURL(session.file)
          : undefined,
        file: session.file,
      };
      $tip("文件上传成功", "success");
      return uploadedFile;
    } catch (error) {
      controllerRef.current = null;
      activeMultipartRef.current = null;

      if (error instanceof MultipartInterruptedError) {
        trackEvent("file_upload_fail", {
          biz_type: bizType,
          mode: "multipart",
          file_ext: normalizeFileExtension(session.fileName),
          size_bucket: formatFileSizeBucket(session.fileSize),
          stage: multipartStage,
        });
        const completedBytes = computeCompletedBytes(session);
        const percent =
          session.fileSize > 0
            ? Math.min(99, Math.floor((completedBytes / session.fileSize) * 100))
            : 0;
        interruptedRef.current = { session, scope, started, bizType, webpConverted };
        setProgress({
          fileName: session.fileName,
          loadedBytes: completedBytes,
          totalBytes: session.fileSize,
          percent,
          phase: "interrupted",
        });
        $tip(error.message, "error");
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        setProgress(null);
        throw error;
      }

      if (!(error instanceof AuthExpiredError)) {
        trackEvent("file_upload_fail", {
          biz_type: bizType,
          mode: "multipart",
          file_ext: normalizeFileExtension(session.fileName),
          size_bucket: formatFileSizeBucket(session.fileSize),
          stage: multipartStage,
        });
      }

      abortRemoteMultipartQuietly(session.fileId, session.uploadId);
      setProgress(null);
      if (!(error instanceof ApiError) && !(error instanceof AuthExpiredError)) {
        $tip(error instanceof Error ? error.message : "文件上传失败", "error");
      }
      throw error;
    } finally {
      activeUploads.current -= 1;
      setUploading(activeUploads.current > 0);
    }
  };

  const retryUpload = async (): Promise<UploadedFileInfo | null> => {
    const saved = interruptedRef.current;
    if (!saved) return null;
    return runMultipart(
      saved.session,
      saved.scope,
      saved.started,
      saved.bizType,
      saved.webpConverted,
      true,
    );
  };

  const uploadFile = async (file: File, options: UploadFileOptions): Promise<UploadedFileInfo> => {
    if (interruptedRef.current) {
      cancelUpload();
    }

    const optimizableImage = isOptimizableImageBizType(options.bizType);
    const isProjectImage = options.bizType === "cover" || options.bizType === "thumbnail";
    const isSiteIcon = options.bizType === "site_icon";
    const resolvedAccept = optimizableImage
      ? (options.accept ?? [...STATIC_IMAGE_ACCEPT]).filter((ext) => ext.toLowerCase() !== "gif")
      : options.accept;
    const validationOptions: FileValidationOptions = {
      ...options,
      accept: resolvedAccept,
      maxSize: isProjectImage
        ? Math.min(options.maxSize ?? PROJECT_IMAGE_MAX_BYTES, PROJECT_IMAGE_MAX_BYTES)
        : isSiteIcon
          ? Math.min(options.maxSize ?? SITE_ICON_MAX_BYTES, SITE_ICON_MAX_BYTES)
          : options.maxSize,
    };
    const processedValidationOptions: FileValidationOptions = optimizableImage
      ? {
          ...validationOptions,
          accept: Array.from(new Set([...(resolvedAccept ?? []), "webp"])),
        }
      : validationOptions;
    const sourceError = validateFile(file, validationOptions);
    if (sourceError) {
      trackEvent("file_upload_fail", {
        biz_type: options.bizType,
        mode: "unknown",
        file_ext: normalizeFileExtension(file.name),
        size_bucket: formatFileSizeBucket(file.size),
        stage: "validate",
      });
      $tip(sourceError, "error");
      throw new Error(sourceError);
    }

    const started = getSessionSnapshot();
    const scope = options.bizType === "avatar" ? "account" : "org";
    const ensureCurrent = (): void => {
      if (!isScopeCurrent(scope, started)) throw new DOMException("会话已切换", "AbortError");
    };
    activeUploads.current += 1;
    setUploading(true);
    let handedOffToMultipart = false;
    let failStage: FileUploadFailStage = "validate";
    let resolvedMode: FileUploadMode | "unknown" = "unknown";
    try {
      const originalFile = file;
      const originalExt = getFileExt(originalFile.name);
      let cropped = false;
      if (
        !options.skipCrop &&
        normalizeMimeType(file, getFileExt(file.name)).startsWith("image/")
      ) {
        const result =
          options.bizType === "thumbnail"
            ? await requestImageCrop(file, 1, {
                shape: "rect",
                allowOriginal: false,
                bizType: "thumbnail",
              })
            : options.bizType === "site_icon"
              ? await requestImageCrop(file, 1, {
                  shape: "round",
                  allowOriginal: false,
                  bizType: "site_icon",
                })
              : await requestImageCrop(
                  file,
                  options.bizType === "avatar"
                    ? 1
                    : options.bizType === "cover"
                      ? 2 / 3
                      : undefined,
                  isOptimizableImageBizType(options.bizType)
                    ? { bizType: options.bizType }
                    : undefined,
                );
        cropped = result !== originalFile;
        file = result;
        const croppedValidationError = validateFile(file, processedValidationOptions);
        if (croppedValidationError) throw new Error(croppedValidationError);
      }
      if (isOptimizableImageBizType(options.bizType) && !cropped) {
        const optimized = await optimizeImageForUpload(file, options.bizType);
        const optimizedError = validateFile(optimized, processedValidationOptions);
        if (optimizedError) throw new Error(optimizedError);
        file = optimized;
      }
      ensureCurrent();
      const fileExt = getFileExt(file.name);
      const webpConverted = originalExt !== "webp" && fileExt === "webp";
      const fileMime = normalizeMimeType(file, fileExt);
      const createDto: CreateFileReqDTO = {
        fileName: file.name,
        fileExt,
        fileSize: file.size,
        fileMime,
        bizType: options.bizType,
        bizId: options.bizId,
      };
      failStage = "init";

      if (file.size > MULTIPART_THRESHOLD_BYTES && !isOptimizableImageBizType(options.bizType)) {
        setProgress({
          fileName: file.name,
          loadedBytes: 0,
          totalBytes: file.size,
          percent: 0,
          phase: "uploading",
        });
        const initRes = await multipartAllocation.mutateAsync(createDto);
        ensureCurrent();
        if (
          initRes.mode === "MULTIPART" &&
          initRes.uploadId &&
          initRes.partSize &&
          initRes.partCount
        ) {
          const session: MultipartSession = {
            file,
            fileName: file.name,
            fileSize: file.size,
            fileMime,
            fileId: initRes.fileId,
            uploadId: initRes.uploadId,
            partSize: initRes.partSize,
            partCount: initRes.partCount,
            completedParts: new Map<number, string>(),
            partUrls: new Map<number, string>(),
          };
          handedOffToMultipart = true;
          activeUploads.current -= 1;
          return await runMultipart(session, scope, started, options.bizType, webpConverted, false);
        }

        resolvedMode = "single";
        failStage = "upload";
        const singleController = new AbortController();
        controllerRef.current = singleController;
        try {
          await uploadToPresignedUrl(
            initRes.uploadUrl ?? "",
            file,
            initRes.contentDisposition,
            singleController.signal,
          );
        } finally {
          controllerRef.current = null;
          setProgress(null);
        }

        ensureCurrent();
        trackEvent("file_upload_complete", {
          biz_type: options.bizType,
          mode: "single",
          file_ext: normalizeFileExtension(file.name),
          size_bucket: formatFileSizeBucket(file.size),
          webp_converted: webpConverted,
          retried: false,
        });
        const uploadedFile: UploadedFileInfo = {
          fileId: initRes.fileId,
          fileName: file.name,
          fileSize: file.size,
          fileMime,
          previewUrl: fileMime.startsWith("image/") ? URL.createObjectURL(file) : undefined,
          file,
        };
        $tip("文件上传成功", "success");
        return uploadedFile;
      }

      resolvedMode = "single";
      const resource = await (
        options.bizType === "avatar" ? avatarAllocation : allocation
      ).mutateAsync(createDto);

      failStage = "upload";
      await uploadToPresignedUrl(resource.uploadUrl, file, resource.contentDisposition);

      ensureCurrent();
      trackEvent("file_upload_complete", {
        biz_type: options.bizType,
        mode: "single",
        file_ext: normalizeFileExtension(file.name),
        size_bucket: formatFileSizeBucket(file.size),
        webp_converted: webpConverted,
        retried: false,
      });
      const uploadedFile: UploadedFileInfo = {
        fileId: resource.fileId,
        fileName: file.name,
        fileSize: file.size,
        fileMime,
        previewUrl: fileMime.startsWith("image/") ? URL.createObjectURL(file) : undefined,
        file,
      };

      $tip("文件上传成功", "success");
      return uploadedFile;
    } catch (error) {
      if (!handedOffToMultipart) {
        setProgress(null);
        const isCancelledOrExpired =
          error instanceof UploadCancelledError ||
          (error instanceof Error && error.name === "AbortError") ||
          error instanceof AuthExpiredError;
        if (!isCancelledOrExpired) {
          trackEvent("file_upload_fail", {
            biz_type: options.bizType,
            mode: resolvedMode,
            file_ext: normalizeFileExtension(file.name),
            size_bucket: formatFileSizeBucket(file.size),
            stage: failStage,
          });
          if (!(error instanceof ApiError)) {
            $tip(error instanceof Error ? error.message : "文件上传失败", "error");
          }
        }
      }
      throw error;
    } finally {
      if (!handedOffToMultipart) {
        activeUploads.current -= 1;
        setUploading(activeUploads.current > 0);
      }
    }
  };

  return { uploading, progress, uploadFile, retryUpload, cancelUpload };
}
