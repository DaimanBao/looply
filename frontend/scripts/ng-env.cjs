const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

/** Đọc biến môi trường dạng KEY=VALUE từ frontend/.env mà không thêm dependency. */
function readEnvironment() {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return {};
  const values = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    )
      value = value.slice(1, -1);
    values[match[1]] = value;
  }
  return values;
}

const fileEnvironment = readEnvironment();
const args = process.argv.slice(2);
if (args[0] === 'build' || args[0] === 'serve') {
  const clientId = (
    process.env.GOOGLE_CLIENT_ID ??
    process.env.VITE_GOOGLE_CLIENT_ID ??
    fileEnvironment.GOOGLE_CLIENT_ID ??
    fileEnvironment.VITE_GOOGLE_CLIENT_ID ??
    ''
  ).trim();
  args.push('--define', `GOOGLE_CLIENT_ID=${JSON.stringify(clientId)}`);
}
const cli = path.join(root, 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
const result = spawnSync(process.execPath, [cli, ...args], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
