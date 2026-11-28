import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const bucket = process.env.S3_BUCKET;
const useS3 = Boolean(bucket);
const localRoot = path.join(process.cwd(), "storage", "uploads");
let client: S3Client | undefined;

function getS3Client() {
  if (!bucket) throw new Error("FILE_STORAGE_NOT_CONFIGURED");
  if (client) return client;
  client = new S3Client({
    region: process.env.S3_REGION ?? "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: Boolean(process.env.S3_ENDPOINT),
    credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
      ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
      : undefined,
  });
  return client;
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
  if (useS3) {
    await getS3Client().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: contentType }));
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("FILE_STORAGE_NOT_CONFIGURED");
  const target = localPath(key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

export async function removeStoredFile(key: string) {
  if (useS3) {
    await getS3Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return;
  }
  try { await unlink(localPath(key)); } catch { /* best-effort cleanup */ }
}

export async function storedFileResponse(key: string, originalName: string, contentType: string) {
  if (useS3) {
    const url = await getSignedUrl(getS3Client(), new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentType: contentType, ResponseContentDisposition: `attachment; filename="${originalName.replace(/["\\\r\n]/g, "_")}"` }), { expiresIn: 300 });
    return Response.redirect(url, 302);
  }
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
  if (useS3) {
    const result = await getS3Client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!result.Body) throw new Error("FILE_NOT_FOUND");
    return new Uint8Array(await result.Body.transformToByteArray());
  }
  return new Uint8Array(await readFile(localPath(key)));
}

