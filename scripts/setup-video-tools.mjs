import { mkdir, writeFile, mkdtemp, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const version = "n8.1.3-1018-g945159fc5b";
const release = "autobuild-2026-11-30-12-45";
const platforms = {
  win32: {
    asset: `ffmpeg-${version}-win64-gpl-8.1.zip`,
    sha256: "69f58130894c67902d03a475cc3faec8ed621118f803b32a954d430035762264",
  },
  linux: {
    asset: `ffmpeg-${version}-linux64-gpl-8.1.tar.xz`,
    sha256: "3bd3f0fbc19de29dc1ab395ca8539cd4f202d6a95be6a7ff7a8e2ddb966f92da",
  },
};

/** Bao đường dẫn chứa dấu # hoặc khoảng trắng mà không đổi ký tự phân cách Windows. */
function dotenvAssignment(key, value) {
  const quote = ["'", '"', "`"].find((candidate) => !value.includes(candidate));
  if (!quote || /[\r\n]/.test(value)) {
    throw new Error("Choose a video destination without line breaks or mixed quote characters.");
  }
  return `${key}=${quote}${value}${quote}`;
}

/** Kiểm tra phiên bản sau giải nén; Windows có thể quét executable trong lần mở đầu. */
function verifyVersion(binary) {
  let output;
  try {
    output = execFileSync(binary, ["-version"], {
      encoding: "utf8",
      shell: false,
      windowsHide: true,
      timeout: process.platform === "win32" ? 30000 : 5000,
      maxBuffer: 128 * 1024,
    });
  } catch (error) {
    throw new Error(`Cannot run ${binary} -version (${error.code ?? "exit " + error.status}).`, {
      cause: error,
    });
  }
  if (!output.split("\n")[0].includes(`version ${version}`)) {
    throw new Error(`Unexpected version of ${binary}; expected pinned build ${version}.`);
  }
}

/** Chỉ chuẩn bị release đã review, kiểm tra digest đã pin trước giải nén hoặc thực thi. */
async function main() {
  const platform = platforms[process.platform];
  if (!platform || process.arch !== "x64")
    throw new Error("Provision a reviewed FFmpeg build for this platform manually.");
  const destination = resolve(process.argv[2] ?? ".video-tools");
  await mkdir(destination, { recursive: true });
  const temporary = await mkdtemp(join(tmpdir(), "looply-video-tools-"));
  const archive = join(temporary, platform.asset);
  try {
    const response = await fetch(
      `https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/${release}/${platform.asset}`,
      { signal: AbortSignal.timeout(300000) },
    );
    if (!response.ok || !response.body) {
      throw new Error(
        `Video tools download failed (HTTP ${response.status}): ${release}/${platform.asset}`,
      );
    }
    await pipeline(Readable.fromWeb(response.body), createWriteStream(archive, { flags: "wx" }));
    const digest = createHash("sha256");
    for await (const chunk of createReadStream(archive)) digest.update(chunk);
    if (digest.digest("hex") !== platform.sha256)
      throw new Error(`Video tools SHA-256 mismatch: ${platform.asset}; refusing extraction`);
    execFileSync("tar", ["-xf", archive, "-C", destination], { shell: false, windowsHide: true });
    const name = platform.asset.replace(/\.(zip|tar\.xz)$/, "");
    const suffix = process.platform === "win32" ? ".exe" : "";
    const variables = {
      MEDIA_FFMPEG_PATH: join(destination, name, "bin", `ffmpeg${suffix}`),
      MEDIA_FFPROBE_PATH: join(destination, name, "bin", `ffprobe${suffix}`),
      MEDIA_VIDEO_BINARY_VERSION: version,
    };
    verifyVersion(variables.MEDIA_FFMPEG_PATH);
    verifyVersion(variables.MEDIA_FFPROBE_PATH);
    // Quote cho dotenv (đường dẫn có thể chứa khoảng trắng/#), GITHUB_ENV cần giá trị thô.
    const envFile =
      Object.entries(variables)
        .map(([key, value]) => dotenvAssignment(key, value))
        .join("\n") + "\n";
    await writeFile(join(destination, "video.env"), envFile);
    if (process.env.GITHUB_ENV) {
      const ciEnvironment =
        Object.entries(variables)
          .map(([key, value]) => `${key}=${value}`)
          .join("\n") + "\n";
      await writeFile(process.env.GITHUB_ENV, ciEnvironment, { flag: "a" });
    }
    console.log(
      `Verified FFmpeg/FFprobe ${version}; configuration: ${join(destination, "video.env")}`,
    );
  } finally {
    if (!resolve(temporary).startsWith(resolve(tmpdir(), "looply-video-tools-")))
      throw new Error("Unsafe temporary directory");
    await rm(temporary, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
