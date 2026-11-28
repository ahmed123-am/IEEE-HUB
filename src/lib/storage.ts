import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";

const localRoot = path.join(process.cwd(), "storage", "uploads");
const hasBlobToken = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

function assertProductionStorageConfigured() {
  if (process.env.NODE_ENV === "production" && !hasBlobToken()) {
    throw new Error("FILE_STORAGE_NOT_CONFIGURED");
  }
}

async function getPrivateBlob(key: string) {
  const result = await get(key, { access: "private" });
  if (!result || result.statusCode !== 200) throw new Error("FILE_NOT_FOUND");
  return result;
}

function localPath(key: string) {
  const result = path.join(localRoot, key);
  const relative = path.relative(localRoot, result);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("INVALID_STORAGE_KEY");
  }
  return result;
}

export function createStorageKey(branchId: string, category: string, fileName: string) {
  const extension = path.extname(fileName).toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 12);
  return `${branchId}/${category}/${randomUUID()}${extension}`;
}

export async function storeFile(key: string, bytes: Uint8Array, contentType: string) {
  if (hasBlobToken()) {
    await put(key, Buffer.from(bytes), {
      access: "private",
      addRandomSuffix: false,
      contentType,
    });
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("FILE_STORAGE_NOT_CONFIGURED");
  const target = localPath(key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

export async function removeStoredFile(key: string) {
  if (hasBlobToken()) {
    await del(key);
    return;
  }
  assertProductionStorageConfigured();
  try { await unlink(localPath(key)); } catch { /* best-effort cleanup */ }
}

export async function storedFileResponse(key: string, originalName: string, contentType: string) {
  if (hasBlobToken()) {
    const blob = await getPrivateBlob(key);
    return new Response(blob.stream, {
      headers: {
        "Content-Type": blob.blob.contentType || contentType,
        "Content-Disposition": `attachment; filename="${originalName.replace(/["\\\r\n]/g, "_")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  }
  assertProductionStorageConfigured();
  const bytes = await readFile(localPath(key));
  return new Response(bytes, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${originalName.replace(/["\\\r\n]/g, "_")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function getStoredFileBytes(key: string) {
  if (hasBlobToken()) {
    const blob = await getPrivateBlob(key);
    return new Uint8Array(await new Response(blob.stream).arrayBuffer());
  }
  assertProductionStorageConfigured();
  return new Uint8Array(await readFile(localPath(key)));
}


