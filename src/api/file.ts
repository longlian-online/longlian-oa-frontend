import { commonRequest } from "@/api/request";
import type {
  CreateFileReqDTO,
  MultipartAbortReqDTO,
  MultipartCompleteReqDTO,
  MultipartPartUrlsReqDTO,
  MultipartPartUrlsVO,
  MultipartUploadInitVO,
  ResourceCreateVO,
} from "@/types/file";

export async function createFileUpload(dto: CreateFileReqDTO): Promise<ResourceCreateVO> {
  return commonRequest("/file/upload", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function initMultipartUpload(dto: CreateFileReqDTO): Promise<MultipartUploadInitVO> {
  return commonRequest("/file/multipart/init", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function signMultipartPartUrls(
  dto: MultipartPartUrlsReqDTO,
): Promise<MultipartPartUrlsVO> {
  return commonRequest("/file/multipart/part-urls", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function completeMultipartUpload(dto: MultipartCompleteReqDTO): Promise<void> {
  return commonRequest("/file/multipart/complete", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function abortMultipartUpload(dto: MultipartAbortReqDTO): Promise<void> {
  return commonRequest("/file/multipart/abort", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}
