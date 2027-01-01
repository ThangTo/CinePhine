const {
  S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectCommand, ListObjectsV2Command, DeleteObjectsCommand,
} = require('@aws-sdk/client-s3');

// A storage adapter offers: isConfigured, put, exists, remove, removeOlderThan, publicUrl.
class R2Storage {
  constructor({ env = process.env, client } = {}) {
    this.env = env;
    this.client = client;
  }

  isConfigured({ bucket } = {}) {
    const { R2_ACCOUNT_ID, R2_ACCESS_KEY, R2_SECRET_KEY, R2_BUCKET_NAME } = this.env;
    return Boolean(R2_ACCOUNT_ID && R2_ACCESS_KEY && R2_SECRET_KEY && (bucket || R2_BUCKET_NAME));
  }

  send(command) {
    this.client ||= new S3Client({
      region: 'auto',
      endpoint: `https://${this.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: this.env.R2_ACCESS_KEY, secretAccessKey: this.env.R2_SECRET_KEY },
    });
    return this.client.send(command);
  }

  publicUrl(key, { bucket = this.env.R2_BUCKET_NAME } = {}) {
    const { PUBLIC_DOMAIN, R2_ACCOUNT_ID } = this.env;
    if (!PUBLIC_DOMAIN && !R2_ACCOUNT_ID) return null;
    const base = PUBLIC_DOMAIN
      ? PUBLIC_DOMAIN.replace(/\/$/, '')
      : `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}`;
    return `${base}/${key}`;
  }

  async put(key, body, { contentType = 'application/octet-stream', cacheControl, metadata, bucket = this.env.R2_BUCKET_NAME } = {}) {
    await this.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      ...(cacheControl && { CacheControl: cacheControl }),
      ...(metadata && { Metadata: metadata }),
    }));
    return this.publicUrl(key, { bucket });
  }

  async exists(key) {
    try {
      await this.send(new HeadObjectCommand({ Bucket: this.env.R2_BUCKET_NAME, Key: key }));
      return true;
    } catch (error) {
      if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) return false;
      throw error;
    }
  }

  async remove(key) {
    await this.send(new DeleteObjectCommand({ Bucket: this.env.R2_BUCKET_NAME, Key: key }));
  }

  async removeOlderThan(prefix, retentionDays, { bucket = this.env.R2_BUCKET_NAME } = {}) {
    const days = Number.parseInt(retentionDays, 10);
    if (!Number.isFinite(days) || days <= 0) return 0;

    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    let removed = 0;
    let token;
    do {
      const page = await this.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
      // A page holds at most 1000 files, which is also the most one delete request accepts.
      const old = (page.Contents || [])
        .filter((file) => file.Key && file.LastModified && file.LastModified.getTime() < cutoff)
        .map((file) => ({ Key: file.Key }));
      if (old.length) {
        const result = await this.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: old, Quiet: true } }));
        removed += old.length - (result.Errors || []).length;
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return removed;
  }
}

module.exports = R2Storage;
