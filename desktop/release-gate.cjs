const fs = require('node:fs');
const path = require('node:path');
const childProcess = require('node:child_process');

const root = path.join(__dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const phase7External = path.join(root, 'docs', 'lirien-phase-7-external-acceptance.md');
const phase8Doc = path.join(root, 'docs', 'lirien-phase-8-release-gate.md');

function run(command) {
  try {
    childProcess.execFileSync(command[0], command.slice(1), { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
function runShell(command) {
  try {
    childProcess.execFileSync('bash', ['-lc', command], { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
function hasApprovedExternalEvidence() {
  if (!fs.existsSync(phase7External)) return false;
  const text = fs.readFileSync(phase7External, 'utf8');
  return /\*\*Resultado:\s*APROBADA\*\*/i.test(text) && !/PENDIENTE DE EJECUCIÓN EXTERNA/i.test(text);
}
function gitClean() {
  try { return childProcess.execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim() === ''; } catch { return false; }
}
function auditReleaseGate() {
  const checks = {
    version: packageJson.version === '1.0.4',
    preflight: run(['node', 'desktop/preflight.cjs']),
    typescript: run(['pnpm', 'check']),
    vitest: run(['pnpm', 'test', '--', '--run']),
    commonjs: runShell('node --test desktop/*.test.cjs'),
    mainSyntax: run(['node', '--check', 'desktop/main.cjs']),
    diffClean: run(['git', 'diff', '--check']),
    externalPhase7Evidence: hasApprovedExternalEvidence(),
    mainBranchClean: gitClean(),
    buildAuthorization: false,
  };
  const blockers = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  return {
    product: 'LIRIEN Desktop',
    version: packageJson.version,
    phase: 8,
    status: blockers.length ? 'NO-GO' : 'GO',
    artifactGenerated: false,
    buildStarted: false,
    checks,
    blockers,
    note: 'Esta auditoría no genera build, instalador ni ejecuta GitHub Actions.',
    source: phase8Doc,
  };
}

if (require.main === module) {
  const result = auditReleaseGate();
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.status === 'GO' ? 0 : 1;
}

module.exports = { auditReleaseGate };
