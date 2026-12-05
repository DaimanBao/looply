const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { browserEnvironment } = require('./environment.cjs');

/** Tạo workspace giả với dữ liệu cấu hình tổng hợp, không dùng .env của người dùng. */
function workspace(testContext) {
  const directory = mkdtempSync(path.join(tmpdir(), 'looply-browser-env-test-'));
  testContext.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('supports CI environment without a backend env file', (testContext) => {
  const environment = { TEST_REDIS_URL: 'redis://localhost:6379/15' };
  assert.deepEqual(browserEnvironment(workspace(testContext), environment), environment);
});

test('keeps exported test settings and all three provisioned video variables together', (testContext) => {
  const directory = workspace(testContext);
  mkdirSync(path.join(directory, 'backend'));
  mkdirSync(path.join(directory, '.video-tools'));
  writeFileSync(
    path.join(directory, 'backend', '.env'),
    'TEST_REDIS_URL=redis://localhost:6380/15\nMEDIA_VIDEO_BINARY_VERSION=obsolete\nMEDIA_FFMPEG_PATH=ffmpeg\n',
  );
  writeFileSync(
    path.join(directory, '.video-tools', 'video.env'),
    "MEDIA_VIDEO_BINARY_VERSION=approved\nMEDIA_FFMPEG_PATH='/tmp/test tools #1/ffmpeg'\nMEDIA_FFPROBE_PATH='/tmp/test tools #1/ffprobe'\n",
  );
  assert.deepEqual(
    browserEnvironment(directory, {
      TEST_REDIS_URL: 'redis://localhost:6379/15',
      MEDIA_FFPROBE_PATH: '/tmp/custom/ffprobe',
    }),
    {
      TEST_REDIS_URL: 'redis://localhost:6379/15',
      MEDIA_VIDEO_BINARY_VERSION: 'approved',
      MEDIA_FFMPEG_PATH: '/tmp/test tools #1/ffmpeg',
      MEDIA_FFPROBE_PATH: '/tmp/custom/ffprobe',
    },
  );
});
