const storage = require('../integrations/storage');
const fs = require('fs');

const SUBTITLE_FOLDER = process.env.R2_SUBTITLE_FOLDER || 'subtitles';

function hasR2Config({ bucketName } = {}) {
  return storage.isConfigured({ bucket: bucketName });
}

async function uploadFileToR2(localFilePath, key, { bucketName, contentType, metadata } = {}) {
  if (!hasR2Config({ bucketName })) {
    console.warn('[R2Service] Missing R2 configuration, skipping cloud upload');
    return null;
  }

  const bucket = bucketName || process.env.R2_BUCKET_NAME;
  const url = await storage.put(key, fs.createReadStream(localFilePath), { bucket, contentType, metadata });
  return { bucket, key, url };
}

async function deleteObjectsOlderThan(prefix, retentionDays, { bucketName } = {}) {
  if (!hasR2Config({ bucketName })) return 0;
  return storage.removeOlderThan(prefix, retentionDays, { bucket: bucketName || undefined });
}

/**
 * Upload a VTT file to R2
 * @param {string} localFilePath Path to local VTT file
 * @param {string} fileName Target filename in R2
 * @param {string} language Subtitle language code (e.g. 'ko')
 * @returns {Promise<string>} Public URL of the uploaded file
 */
async function uploadSubtitle(localFilePath, fileName, language = 'ko') {
  try {
    const key = `${SUBTITLE_FOLDER}/${language}/${fileName}`;
    const result = await uploadFileToR2(localFilePath, key, { contentType: 'text/vtt' });
    return result ? result.url : null;
  } catch (error) {
    console.error('[R2Service] Upload failed:', error.message);
    return null;
  }
}

/**
 * Check if a subtitle exists in R2
 * @param {string} fileName Filename in R2
 * @param {string} language Subtitle language code
 * @returns {Promise<string|null>} Public URL if exists, else null
 */
async function getSubtitleUrlIfMatch(fileName, language = 'ko') {
  if (!hasR2Config() || !process.env.PUBLIC_DOMAIN) return null;

  const key = `${SUBTITLE_FOLDER}/${language}/${fileName}`;
  try {
    return await storage.exists(key) ? storage.publicUrl(key) : null;
  } catch (error) {
    console.warn('[R2Service] Subtitle check failed:', error.message);
    return null;
  }
}

module.exports = {
  deleteObjectsOlderThan,
  hasR2Config,
  uploadFileToR2,
  uploadSubtitle,
  getSubtitleUrlIfMatch,
};
