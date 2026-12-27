import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'apps', 'extension', 'dist');
const outDir = path.join(rootDir, 'apps', 'web', 'public', 'downloads');
const outZip = path.join(outDir, 'fresherats-extension.zip');

if (!fs.existsSync(distDir)) {
  console.error(`[zip-extension] Missing dist directory: ${distDir}`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(outZip)) {
  fs.unlinkSync(outZip);
}

if (process.platform === 'win32') {
  const cmd = `powershell -NoProfile -Command "Compress-Archive -Path '${distDir}\\*' -DestinationPath '${outZip}' -Force"`;
  execSync(cmd, { stdio: 'inherit' });
} else {
  execSync(`cd "${distDir}" && zip -r "${outZip}" .`, { stdio: 'inherit' });
}

const stat = fs.statSync(outZip);
console.log(`[zip-extension] Bundled ${outZip} (${stat.size} bytes)`);
