const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Lit une image choisie par l'utilisateur et la réduit (côté le plus long = `maxSize` px)
 * pour qu'elle tienne dans le stockage local. Renvoie une data URL.
 */
export async function readImageFile(file: File, maxSize = 512): Promise<string> {
  if (!ACCEPTED.includes(file.type))
    throw new Error("Format non pris en charge : choisissez une image PNG, JPEG, WebP ou GIF.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Image trop lourde : 5 Mo maximum.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Impossible de lire cette image."));
      el.src = url;
    });
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Impossible de traiter cette image.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
