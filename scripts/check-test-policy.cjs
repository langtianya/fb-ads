const { readdirSync, readFileSync, statSync } = require('node:fs');
const { extname, join, relative } = require('node:path');

const root = process.cwd();
const ignoredDirectories = new Set(['.git', '.tmp', 'coverage', 'dist', 'node_modules', 'release']);
const testFilePattern = /\.(?:test|spec)\.(?:js|jsx|ts|tsx)$/;
const focusedPattern = /\b(?:describe|it|test)\.only\s*\(/;
const skippedPattern = /\b(?:describe|it|test)\.(?:skip|todo)\s*\(/;

const violations = [];
const observedSkips = new Map();
for (const file of walk(root)) {
  const projectPath = relative(root, file).replaceAll('\\', '/');
  if (!testFilePattern.test(projectPath)) continue;
  const source = readFileSync(file, 'utf8');
  if (focusedPattern.test(source)) {
    violations.push(`${projectPath} 包含 .only，禁止提交聚焦测试`);
  }
  const skippedCount = source.match(new RegExp(skippedPattern.source, 'g'))?.length ?? 0;
  if (skippedCount > 0) observedSkips.set(projectPath, skippedCount);
}

for (const [file, count] of observedSkips) {
  violations.push(`${file} 包含 ${count} 条 skip/todo；请实现、删除或改为独立的现场测试，不允许跳过`);
}

if (violations.length > 0) {
  process.stderr.write(`测试政策检查失败：\n- ${violations.join('\n- ')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('测试政策检查通过：未发现 .only、.skip 或 .todo。\n');
}

function* walk(directory) {
  for (const name of readdirSync(directory)) {
    if (ignoredDirectories.has(name)) continue;
    const path = join(directory, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (['.js', '.jsx', '.ts', '.tsx'].includes(extname(path))) yield path;
  }
}
