import * as FileSystem from "expo-file-system/legacy";
import { getBookCoverUri, MAX_BOOK_COVER_BYTES } from "../attachments/bookCovers";
import type { ExportAttachment } from "./types";

const COVER_PATH_PATTERN =
  /^book-covers\/[a-f0-9]{32}\/cover-[0-9]+-[0-9]+\.(?:jpg|jpeg|png|webp|heic)$/i;

export function isValidCoverRelativePath(path: string): boolean {
  return COVER_PATH_PATTERN.test(path) && !path.includes("..") && !path.includes("\\");
}

export function mimeTypeForCoverPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".heic")) return "image/heic";
  return "image/jpeg";
}

export async function sha256OfBytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export function bytesFromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function base64FromBytes(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

export async function packCoverAttachment(relativePath: string): Promise<ExportAttachment> {
  if (!isValidCoverRelativePath(relativePath)) {
    throw new Error(`Invalid book cover path in export: ${relativePath}`);
  }
  const uri = getBookCoverUri(relativePath);
  if (!uri) throw new Error(`Invalid book cover path in export: ${relativePath}`);
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || !("size" in info) || typeof info.size !== "number" || info.size <= 0) {
    throw new Error(`A referenced book cover is missing: ${relativePath}`);
  }
  if (info.size > MAX_BOOK_COVER_BYTES) {
    throw new Error(`Book cover exceeds the ${MAX_BOOK_COVER_BYTES / (1024 * 1024)} MiB limit: ${relativePath}`);
  }
  const contentBase64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64
  });
  const bytes = bytesFromBase64(contentBase64);
  if (bytes.length !== info.size) {
    throw new Error(`Book cover size mismatch while packing: ${relativePath}`);
  }
  return {
    path: relativePath,
    mimeType: mimeTypeForCoverPath(relativePath),
    sizeBytes: info.size,
    sha256: await sha256OfBytes(bytes),
    contentBase64
  };
}

export async function materializeCoverAttachment(attachment: ExportAttachment): Promise<void> {
  if (!isValidCoverRelativePath(attachment.path)) {
    throw new Error(`Invalid attachment path: ${attachment.path}`);
  }
  const bytes = bytesFromBase64(attachment.contentBase64);
  if (bytes.length !== attachment.sizeBytes) {
    throw new Error(`Attachment byte length mismatch: ${attachment.path}`);
  }
  const digest = await sha256OfBytes(bytes);
  if (digest !== attachment.sha256) {
    throw new Error(`Attachment checksum mismatch: ${attachment.path}`);
  }
  if (attachment.sizeBytes > MAX_BOOK_COVER_BYTES) {
    throw new Error(`Attachment exceeds size limit: ${attachment.path}`);
  }
  const uri = getBookCoverUri(attachment.path);
  if (!uri) throw new Error(`Invalid attachment path: ${attachment.path}`);
  const directory = uri.slice(0, uri.lastIndexOf("/") + 1);
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  await FileSystem.writeAsStringAsync(uri, attachment.contentBase64, {
    encoding: FileSystem.EncodingType.Base64
  });
}
