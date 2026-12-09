'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = __dirname;
const compiler = ['Framework64', 'Framework']
  .map(dir => path.join(process.env.SystemRoot, 'Microsoft.NET', dir, 'v4.0.30319', 'csc.exe'))
  .find(file => fs.existsSync(file));
if (!compiler) throw new Error('The Windows .NET Framework C# compiler is required.');

execFileSync(compiler, ['/nologo', '/target:winexe', '/optimize+', '/codepage:65001',
  '/reference:System.Windows.Forms.dll', '/win32icon:plugin.ico', '/out:CodexEnhancementPlugin.exe', 'Launcher.cs'], { cwd: root, stdio: 'inherit' });
const files = ['CodexEnhancementPlugin.exe', 'Launcher.cs', 'sidebar-toggle.js', 'inject.cjs', 'dashboard-data.cjs',
  'dashboard-ui.js', 'dashboard.css', 'package.json', 'README.md', '卸载.ps1', '卸载.cmd',
  'Install-CodexEnhancementPlugin.ps1', '安装.ps1', '安装.cmd', 'verify-live-update.cjs'];
const lines = files.map(name => {
  const bytes = fs.readFileSync(path.join(root, name));
  return createHash('sha256').update(bytes).digest('hex') + '  ' + name;
});
fs.writeFileSync(path.join(root, 'SHA256SUMS.txt'), lines.join('\n') + '\n');

