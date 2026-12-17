import * as FileSystem from "expo-file-system/legacy";

const BOOK_COVERS_DIRECTORY = "book-covers/";
export const MAX_BOOK_COVER_BYTES = 12 * 1024 * 1024;

let coverSequence = 0;

function getDocumentDirectory(): string {
  const directory = FileSystem.documentDirectory;
  if (!directory) throw new Error("Local document storage is unavailable.");
  return directory;
}

export function getBookCoverUri(relativePath: string | null): string | null {
  if (!relativePath) return null;
  if (!relativePath.startsWith(BOOK_COVERS_DIRECTORY) || relativePath.includes("..") || relativePath.includes("\\")) {
    return null;
  }
  return getDocumentDirectory() + relativePath;
}

function extensionForMimeType(mimeType: string | null | undefined): string {
  switch (mimeType?.toLowerCase()) {
    case "image/png": return "png";
    case "image/webp": return "webp";
    case "image/heic":
    case "image/heif": return "heic";
    case "image/jpeg":
    case "image/jpg":
    case undefined:
    case null: return "jpg";
    default: throw new Error("Choose a JPEG, PNG, WebP or HEIC image.");
  }
}

export async function saveBookCover(
  bookId: string,
  sourceUri: string,
  mimeType: string | null | undefined,
  fileSize: number | null | undefined
): Promise<string> {
  if (!/^[a-f0-9]{32}$/i.test(bookId)) {
    throw new Error("Invalid book identifier.");
  }
  if (!(sourceUri.startsWith("file://") || sourceUri.startsWith("ph://") || sourceUri.startsWith("assets-library://"))) {
    throw new Error("The selected image is not available as a local file.");
  }
  if (fileSize != null && fileSize > MAX_BOOK_COVER_BYTES) {
    throw new Error("Book covers must be 12 MB or smaller.");
  }

  const extension = extensionForMimeType(mimeType);
  const relativePath = BOOK_COVERS_DIRECTORY + bookId + "/cover-" + Date.now() + "-" + (++coverSequence) + "." + extension;
  const destinationDirectory = getDocumentDirectory() + BOOK_COVERS_DIRECTORY + bookId + "/";
  const destinationUri = getDocumentDirectory() + relativePath;

  await FileSystem.makeDirectoryAsync(destinationDirectory, { intermediates: true });
  try {
    await FileSystem.copyAsync({ from: sourceUri, to: destinationUri });
    const info = await FileSystem.getInfoAsync(destinationUri);
    if (!info.exists || !("size" in info) || !info.size) {
      throw new Error("The selected cover could not be saved.");
    }
    if (info.size > MAX_BOOK_COVER_BYTES) {
      await FileSystem.deleteAsync(destinationUri, { idempotent: true });
      throw new Error("Book covers must be 12 MB or smaller.");
    }
    return relativePath;
  } catch (error) {
    await FileSystem.deleteAsync(destinationUri, { idempotent: true }).catch(() => undefined);
    throw error;
  }
}

export async function deleteBookCover(relativePath: string | null): Promise<void> {
  const uri = getBookCoverUri(relativePath);
  if (!uri) return;
  await FileSystem.deleteAsync(uri, { idempotent: true });
}
