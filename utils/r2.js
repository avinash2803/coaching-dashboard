import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand
} from "@aws-sdk/client-s3";

const r2 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY
  }
});

const getPublicBase = () => (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");

export function getPublicR2Url(key) {
  return `${getPublicBase()}/${key}`;
}

export async function uploadToR2(buffer, key, contentType = "image/jpeg") {
  await r2.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: contentType
    })
  );
  return getPublicR2Url(key);
}

export async function deleteFromR2(key) {
  try {
    await r2.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key
      })
    );
  } catch (err) {
    console.log("R2 delete skipped:", err.message);
  }
}

export async function existsInR2(key) {
  try {
    await r2.send(
      new HeadObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key
      })
    );
    return true;
  } catch {
    return false;
  }
}
