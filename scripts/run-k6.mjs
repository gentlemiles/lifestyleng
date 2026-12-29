import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function resolveK6Binary() {
  const candidates = [
    process.env.K6_BIN,
    'k6',
    process.platform === 'win32'
      ? 'C:\\Program Files\\k6\\k6.exe'
      : '/usr/local/bin/k6',
  ].filter(Boolean);

  for (const bin of candidates) {
    if (bin !== 'k6' && !fs.existsSync(bin)) {
      continue;
    }
    const probe = spawnSync(bin, ['version'], { stdio: 'ignore' });
    if (probe.status === 0) {
      return bin;
    }
  }

  console.error(
    'k6 CLI was not found on PATH. Install k6 (https://grafana.com/docs/k6/latest/set-up/install-k6/) or set K6_BIN to the k6 executable path.'
  );
  process.exit(1);
}

const mode = (process.argv[2] || 'smoke').toLowerCase();
const extraArgs = process.argv.slice(3);
const k6Bin = resolveK6Binary();
const rootDir = process.cwd();

const env = { ...process.env };
let args = [];

switch (mode) {
  case 'smoke':
    env.LOAD_PROFILE = env.LOAD_PROFILE || 'smoke';
    args = ['run', path.join(rootDir, 'tests/load/lifestyleng-1000vu.js'), ...extraArgs];
    break;
  case '1000':
    env.LOAD_PROFILE = env.LOAD_PROFILE || 'full';
    args = ['run', path.join(rootDir, 'tests/load/lifestyleng-1000vu.js'), ...extraArgs];
    break;
  case 'cloud': {
    const targetUrl = env.TARGET_URL || 'https://lifestyleng.org';
    const profile = env.LOAD_PROFILE || 'full';
    args = [
      'cloud',
      'run',
      '-e',
      `TARGET_URL=${targetUrl}`,
      '-e',
      `LOAD_PROFILE=${profile}`,
      ...(env.K6_CLOUD_STACK_ID
        ? ['-e', `K6_CLOUD_STACK_ID=${env.K6_CLOUD_STACK_ID}`]
        : []),
      ...(env.K6_CLOUD_PROJECT_ID
        ? ['-e', `K6_CLOUD_PROJECT_ID=${env.K6_CLOUD_PROJECT_ID}`]
        : []),
      ...(env.K6_CLOUD_TEST_NAME
        ? ['-e', `K6_CLOUD_TEST_NAME=${env.K6_CLOUD_TEST_NAME}`]
        : []),
      ...(env.K6_CLOUD_MULTI_REGION
        ? ['-e', `K6_CLOUD_MULTI_REGION=${env.K6_CLOUD_MULTI_REGION}`]
        : []),
      path.join(rootDir, 'tests/load/lifestyleng-1000vu.js'),
      ...extraArgs,
    ];
    break;
  }
  case 'race':
    args = ['run', path.join(rootDir, 'tests/load/stay-booking-race.js'), ...extraArgs];
    break;
  case 'ci':
    env.CI_PERF_AUDIT = env.CI_PERF_AUDIT || '1';
    args = ['run', path.join(rootDir, 'tests/load/ci-perf-gate.js'), ...extraArgs];
    break;
  default:
    console.error(`Unknown load test mode: ${mode}. Use smoke | 1000 | cloud | race | ci`);
    process.exit(1);
}

const result = spawnSync(k6Bin, args, {
  stdio: 'inherit',
  env,
});

process.exit(result.status ?? 1);
