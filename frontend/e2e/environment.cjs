const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

/** Đọc cấu hình tùy chọn, giữ các lỗi IO khác để người chạy biết cần sửa gì. */
function readEnvironment(file) {
  try {
    return parseEnv(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

/** Cùng thứ tự ưu tiên với CI/Backend: process, video đã provision, rồi mặc định local. */
function browserEnvironment(root, environment = process.env) {
  const { MEDIA_FFMPEG_PATH, MEDIA_FFPROBE_PATH, MEDIA_VIDEO_BINARY_VERSION } = readEnvironment(
    path.join(root, '.video-tools', 'video.env'),
  );
  const video = { MEDIA_FFMPEG_PATH, MEDIA_FFPROBE_PATH, MEDIA_VIDEO_BINARY_VERSION };
  return {
    ...readEnvironment(path.join(root, 'backend', '.env')),
    ...Object.fromEntries(Object.entries(video).filter(([, value]) => value !== undefined)),
    ...environment,
  };
}

module.exports = { browserEnvironment };
