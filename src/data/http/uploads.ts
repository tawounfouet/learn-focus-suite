/**
 * Dépôt de fichiers en mode réel : l'API délivre une URL pré-signée, le navigateur envoie le
 * fichier directement au stockage (R2), puis l'API vérifie son type réel et sa taille.
 */
import { client, unwrap } from "./client";

export type UploadPurpose = "avatar" | "cover" | "image" | "resource" | "video";
/** Avancement de 0 à 1. */
export type OnProgress = (fraction: number) => void;

/** PUT direct vers le stockage ; renvoie l'ETag (nécessaire au dépôt en plusieurs parties). */
function put(url: string, body: Blob, contentType: string | undefined, onLoaded?: (bytes: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    if (contentType) xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => onLoaded?.(e.loaded);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve(xhr.getResponseHeader("ETag") ?? "")
        : reject(new Error(`Le stockage a refusé le fichier (erreur ${xhr.status}).`));
    xhr.onerror = () => reject(new Error("Le fichier n'a pas pu être envoyé. Vérifiez votre connexion."));
    xhr.send(body);
  });
}

export async function uploadFile(
  file: Blob,
  purpose: UploadPurpose,
  fileName: string,
  onProgress?: OnProgress,
): Promise<string> {
  const created = await unwrap(
    client.POST("/api/v1/uploads", {
      body: { purpose, contentType: file.type, sizeBytes: file.size, fileName },
    }),
  );
  const path = { params: { path: { upload_id: created.uploadId } } };
  if (created.multipart) {
    const { partSize, partUrls } = created.multipart;
    const parts: { partNumber: number; etag: string }[] = [];
    let sent = 0;
    for (const [index, url] of partUrls.entries()) {
      const chunk = file.slice(index * partSize, (index + 1) * partSize);
      const etag = await put(url, chunk, undefined, (bytes) => onProgress?.((sent + bytes) / file.size));
      sent += chunk.size;
      parts.push({ partNumber: index + 1, etag });
    }
    await unwrap(client.POST("/api/v1/uploads/{upload_id}/complete", { ...path, body: { parts } }));
  } else if (created.url) {
    await put(created.url, file, file.type, (bytes) => onProgress?.(bytes / file.size));
    await unwrap(client.POST("/api/v1/uploads/{upload_id}/complete", { ...path, body: {} }));
  }
  onProgress?.(1);
  return created.uploadId;
}

/** Image redimensionnée par le navigateur (data URL) → fichier à déposer. */
export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, data] = dataUrl.split(",", 2);
  const type = /^data:([^;,]+)/.exec(head)?.[1] ?? "application/octet-stream";
  const binary = atob(data ?? "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

export function extensionFor(type: string): string {
  return { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[type] ?? "bin";
}

export type VideoTier = "enrolled" | "public";

export interface UploadedVideo {
  videoId: string;
  tier: "public" | "enrolled" | "protected";
  status: "uploading" | "processing" | "awaiting_youtube" | "ready" | "failed";
}

/** Dépose une vidéo MP4 et l'enregistre ; son identifiant se place ensuite sur une leçon. */
export async function uploadVideo(
  file: File,
  tier: VideoTier,
  onProgress?: OnProgress,
): Promise<UploadedVideo> {
  const uploadId = await uploadFile(file, "video", file.name, onProgress);
  return unwrap(
    client.POST("/api/v1/instructor/videos", {
      body: { tier, uploadId, publishToYoutube: tier === "public" },
    }),
  );
}
