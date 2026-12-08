export type UploadBizType =
  | "avatar"
  | "cover"
  | "thumbnail"
  | "site_icon"
  | "task_submit"
  | "project_attachment";

export type StorageType = "NONE" | "LOCAL" | "OSS" | "COS";

export interface CreateFileReqDTO {
  fileName: string;
  fileExt: string;
  fileSize: number;
  fileMime: string;
  bizType: UploadBizType;
  bizId: string;
}

export interface ResourceCreateVO {
  fileId: string;
  uploadUrl: string;
  key: string;
  storageType: StorageType;
  /** 上传需携带的 Content-Disposition 头值；仅任务提交附件返回 */
  contentDisposition?: string;
}

export type MultipartInitMode = "MULTIPART" | "SINGLE";

export interface MultipartUploadInitVO {
  mode: MultipartInitMode;
  fileId: string;
  key: string;
  storageType: StorageType;
  uploadId?: string;
  partSize?: number;
  partCount?: number;
  uploadUrl?: string;
  contentDisposition?: string;
}

export interface MultipartPartUrlsReqDTO {
  fileId: string;
  uploadId: string;
  partNumbers: number[];
}

export interface MultipartPartUrlItemVO {
  partNumber: number;
  uploadUrl: string;
}

export interface MultipartPartUrlsVO {
  urls: MultipartPartUrlItemVO[];
}

export interface MultipartCompletedPartDTO {
  partNumber: number;
  eTag: string;
}

export interface MultipartCompleteReqDTO {
  fileId: string;
  uploadId: string;
  parts: MultipartCompletedPartDTO[];
}

export interface MultipartAbortReqDTO {
  fileId: string;
  uploadId: string;
}

export type UploadProgressPhase = "uploading" | "retrying" | "completing" | "interrupted";

export interface UploadProgress {
  fileName: string;
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  phase: UploadProgressPhase;
  retryAttempt?: number;
  maxRetries?: number;
}

export interface UploadedFileInfo {
  fileId: string;
  fileName: string;
  fileSize: number;
  fileMime: string;
  previewUrl?: string;
}

export interface FileValidationOptions {
  accept?: string[];
  maxSize?: number;
}
