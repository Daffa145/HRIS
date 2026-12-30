import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const globalForS3 = globalThis as unknown as {
  s3Client: S3Client | undefined;
  bucketReady: boolean | undefined;
};

export function getStorageConfig() {
  const endpoint = process.env.STORAGE_ENDPOINT?.trim() || "";
  const accessKey = process.env.STORAGE_ACCESS_KEY?.trim() || "";
  const secretKey = process.env.STORAGE_SECRET_KEY?.trim() || "";
  const bucket = process.env.STORAGE_BUCKET?.trim() || "hris-storage";
  const region = process.env.STORAGE_REGION?.trim() || "ap-southeast-1";

  const configured = Boolean(endpoint && accessKey && secretKey);
  return { configured, endpoint, accessKey, secretKey, bucket, region };
}

function requireS3Client(): { client: S3Client; bucket: string } {
  const cfg = getStorageConfig();
  if (!cfg.configured) {
    throw new Error(
      "Object Storage belum dikonfigurasi. Lengkapi STORAGE_ENDPOINT, STORAGE_ACCESS_KEY, dan STORAGE_SECRET_KEY di .env."
    );
  }

  if (!globalForS3.s3Client) {
    globalForS3.s3Client = new S3Client({
      endpoint: cfg.endpoint,
      region: cfg.region,
      credentials: {
        accessKeyId: cfg.accessKey,
        secretAccessKey: cfg.secretKey,
      },
      forcePathStyle: true,
    });
  }
  return { client: globalForS3.s3Client, bucket: cfg.bucket };
}

async function ensureBucketExists(client: S3Client, bucket: string) {
  if (globalForS3.bucketReady) return;
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    globalForS3.bucketReady = true;
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    globalForS3.bucketReady = true;
  }
}

export async function testStorageConnection(): Promise<{
  configured: boolean;
  connected: boolean;
  bucket: string;
  endpoint: string;
  error?: string;
}> {
  const cfg = getStorageConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      connected: false,
      bucket: cfg.bucket,
      endpoint: cfg.endpoint,
      error: "Variabel STORAGE_ENDPOINT / ACCESS_KEY / SECRET_KEY belum diisi.",
    };
  }
  try {
    const { client, bucket } = requireS3Client();
    await ensureBucketExists(client, bucket);
    return {
      configured: true,
      connected: true,
      bucket,
      endpoint: cfg.endpoint,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      bucket: cfg.bucket,
      endpoint: cfg.endpoint,
      error: err instanceof Error ? err.message : "Gagal terhubung ke Object Storage.",
    };
  }
}

/**
 * Menyimpan file gambar secara ketat ke Object Storage (Supabase S3 / S3-compatible).
 */
export async function uploadStorageObject(
  objectKey: string,
  buffer: Buffer,
  contentType: string
): Promise<{ storedPath: string; driver: "s3" }> {
  const { client, bucket } = requireS3Client();
  await ensureBucketExists(client, bucket);
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: buffer,
      ContentType: contentType,
    })
  );
  return { storedPath: `s3://${objectKey}`, driver: "s3" };
}

export async function readStorageObject(
  storedPath: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const prefix = storedPath.startsWith("s3://")
    ? "s3://"
    : storedPath.startsWith("minio://")
    ? "minio://"
    : null;
  if (!prefix) return null;

  const { client, bucket } = requireS3Client();
  const key = storedPath.slice(prefix.length);

  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );
    if (!res.Body) return null;
    const bytes = await res.Body.transformToByteArray();
    return {
      buffer: Buffer.from(bytes),
      contentType: res.ContentType || guessContentType(key),
    };
  } catch {
    return null;
  }
}

export async function deleteStorageObject(storedPath: string): Promise<void> {
  const prefix = storedPath.startsWith("s3://")
    ? "s3://"
    : storedPath.startsWith("minio://")
    ? "minio://"
    : null;
  if (!prefix) return;

  const { client, bucket } = requireS3Client();
  const key = storedPath.slice(prefix.length);
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );
}

export async function getSignedStorageUrl(
  storedPath: string,
  expiresInSeconds = 300
): Promise<string | null> {
  const prefix = storedPath.startsWith("s3://")
    ? "s3://"
    : storedPath.startsWith("minio://")
    ? "minio://"
    : null;
  if (!prefix) return null;

  const { client, bucket } = requireS3Client();
  const key = storedPath.slice(prefix.length);
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: expiresInSeconds }
  );
}

function guessContentType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/jpeg";
}
