import { put, del } from "@vercel/blob";
import crypto from "node:crypto";

function hasConfiguredBlobToken() {
  const token = process.env.BLOB_READ_WRITE_TOKEN || "";
  return Boolean(token && !token.includes("xyz") && process.env.NODE_ENV !== "test");
}

/**
 * Enregistre une mémoire les images numérisées dans Vercel Blob lorsque cette option est 
 * configurée, ou renvoie un URI de données compact pour les environnements locaux ou de test.
 */
export async function storeScanImage(buffer, relativePath, contentType = "image/png") {
  if (hasConfiguredBlobToken()) {
    const blob = await put(relativePath, buffer, {
      access: "public",
      contentType,
      addRandomSuffix: true,
    });
    return blob.url;
  }

  const hash = crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 12);
  if (process.env.NODE_ENV === "test") {
    return `local://scans/${relativePath}-${hash}`;
  }
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

/**
 * Supprime une image numérisée stockée dans Vercel Blob.
 */
export async function deleteScanImage(url) {
  if (!url || !hasConfiguredBlobToken()) return;
  if (url.startsWith("https://")) {
    await del(url).catch(() => {});
  }
}
