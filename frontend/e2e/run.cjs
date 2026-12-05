const path = require('node:path');
const { spawnSync } = require('node:child_process');

const frontend = path.resolve(__dirname, '..');
const listing = path.join(__dirname, 'listing.cjs');
const tsx = path.join(frontend, '../backend/node_modules/tsx/dist/cjs/index.cjs');
const smoke = [
  [listing],
  [listing, '--management', '--smoke'],
  [listing, '--chat', '--notifications', '--smoke'],
  [listing, '--chat', '--reminders', '--smoke'],
];
const full = [
  [listing],
  [listing, '--management'],
  [listing, '--follow'],
  [listing, '--chat', '--chat-ui'],
  [listing, '--chat', '--notifications'],
  [listing, '--chat', '--reminders'],
  [path.join(__dirname, 'auth-user.cjs')],
];

/** Chạy tuần tự vì các fixture dùng chung listener, test database và outbox. */
function main(args) {
  const selected =
    args.length === 0 ? full : args.length === 1 && args[0] === '--smoke' ? smoke : null;
  if (!selected) throw new Error('Usage: npm run test:e2e [-- --smoke]');
  for (const [file, ...options] of selected) {
    console.log(`Running ${path.basename(file)} ${options.join(' ')}`.trim());
    const run = spawnSync(process.execPath, ['--require', tsx, file, ...options], {
      cwd: frontend,
      stdio: 'inherit',
      windowsHide: true,
    });
    if (run.error) throw run.error;
    if (run.status !== 0) {
      process.exitCode = run.status ?? 1;
      if (run.signal) console.error(`Browser harness exited with ${run.signal}`);
      return;
    }
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
