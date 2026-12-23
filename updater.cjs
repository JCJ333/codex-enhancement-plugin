'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const REPOSITORY = 'JCJ333/codex-enhancement-plugin';
const RELEASE_API_URL = `https://api.github.com/repos/${REPOSITORY}/releases/latest`;
const RELEASE_DOWNLOAD_PREFIX = `https://github.com/${REPOSITORY}/releases/download/`;
const WINDOWS_ASSET_NAME = 'Codex-Enhancement-Plugin-Windows.zip';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const MAX_ARCHIVE_BYTES = 256 * 1024 * 1024;
const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

function normalizeVersion(value) {
  const match = String(value || '').trim().match(/^v?(\d+(?:\.\d+){0,3})(?:[-+].*)?$/i);
  return match ? match[1] : '';
}

function versionParts(value) {
  const normalized = normalizeVersion(value);
  if (!normalized) return null;
  return normalized.split('.').map(Number);
}

function compareVersions(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  if (!a || !b) return null;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index] || 0) - (b[index] || 0);
    if (difference) return difference < 0 ? -1 : 1;
  }
  return 0;
}

function trustedDownloadUrl(value) {
  if (typeof value !== 'string' || !value.startsWith(RELEASE_DOWNLOAD_PREFIX)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'github.com' && url.pathname.startsWith(new URL(RELEASE_DOWNLOAD_PREFIX).pathname);
  } catch {
    return false;
  }
}

function releaseState(release, currentVersion) {
  const latestVersion = normalizeVersion(release?.tag_name || release?.name);
  if (!latestVersion) return {status:'error', error:'GitHub 发布版本号无效'};
  const comparison = compareVersions(latestVersion, currentVersion);
  if (comparison === null) return {status:'error', error:'当前版本号无效'};
  if (comparison <= 0) {
    return {
      status:'up-to-date',
      latestVersion,
      available:false,
      assetUrl:null,
      publishedAt:release?.published_at || null
    };
  }
  const asset = Array.isArray(release?.assets)
    ? release.assets.find(item => item?.name === WINDOWS_ASSET_NAME)
    : null;
  if (!asset || !trustedDownloadUrl(asset.browser_download_url)) {
    return {
      status:'error',
      latestVersion,
      available:false,
      assetUrl:null,
      publishedAt:release?.published_at || null,
      error:'最新发布缺少可信的 Windows 安装包'
    };
  }
  return {
    status:'available',
    latestVersion,
    available:true,
    assetUrl:asset.browser_download_url,
    publishedAt:release?.published_at || null
  };
}

function powershellCommand(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function runProcess(executable, args, environment, onStderr) {
  return new Promise(resolve => {
    const child = spawn(executable, args, {
      env:{...process.env, ...environment},
      windowsHide:true,
      stdio:['ignore', 'ignore', 'pipe']
    });
    let stderr = '';
    child.stderr.on('data', chunk => {
      if (stderr.length < 8000) stderr += chunk.toString('utf8');
    });
    child.once('error', error => resolve({code:-1, stderr:String(error?.message || error)}));
    child.once('close', code => {
      if (onStderr && stderr) onStderr(stderr.trim());
      resolve({code:Number.isInteger(code) ? code : 1, stderr:stderr.trim()});
    });
  });
}

async function extractArchive(archivePath, destination) {
  fs.mkdirSync(destination, {recursive:true});
  const script = "$ErrorActionPreference='Stop'; Expand-Archive -LiteralPath $env:CODEX_PLUGIN_UPDATE_ZIP -DestinationPath $env:CODEX_PLUGIN_UPDATE_EXTRACT -Force";
  const result = await runProcess(POWERSHELL, [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-EncodedCommand', powershellCommand(script)
  ], {
    CODEX_PLUGIN_UPDATE_ZIP:archivePath,
    CODEX_PLUGIN_UPDATE_EXTRACT:destination
  });
  if (result.code !== 0) throw new Error('解压更新包失败');
}

function findBundleRoot(extractedDirectory) {
  const queue = [{directory:extractedDirectory, depth:0}];
  while (queue.length) {
    const current = queue.shift();
    const installer = path.join(current.directory, 'Install-CodexEnhancementPlugin.ps1');
    const manifest = path.join(current.directory, 'SHA256SUMS.txt');
    if (fs.existsSync(installer) && fs.existsSync(manifest)) {
      return {directory:current.directory, installer};
    }
    if (current.depth >= 3) continue;
    for (const entry of fs.readdirSync(current.directory, {withFileTypes:true})) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      queue.push({directory:path.join(current.directory, entry.name), depth:current.depth + 1});
    }
  }
  throw new Error('更新包中未找到安装器');
}

async function downloadArchive(url, destination) {
  const response = await fetch(url, {
    redirect:'follow',
    headers:{Accept:'application/octet-stream', 'User-Agent':'Codex-Enhancement-Plugin'},
    signal:AbortSignal.timeout(120000)
  });
  if (!response.ok) throw new Error(`下载更新包失败（HTTP ${response.status}）`);
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_ARCHIVE_BYTES) throw new Error('更新包超过大小限制');
  if (!response.body) throw new Error('更新包响应为空');
  const handle = await fs.promises.open(destination, 'w');
  let total = 0;
  try {
    for await (const chunk of response.body) {
      total += chunk.byteLength;
      if (total > MAX_ARCHIVE_BYTES) throw new Error('更新包超过大小限制');
      await handle.write(chunk);
    }
  } finally {
    await handle.close();
  }
  if (!total) throw new Error('更新包为空');
}

function launchInstaller({installerPath, installDir, tempRoot}) {
  const script = [
    "$ErrorActionPreference='Stop'",
    '$code=0',
    'try { & $env:CODEX_PLUGIN_UPDATE_INSTALLER -InstallDir $env:CODEX_PLUGIN_UPDATE_INSTALL_DIR -RestartInjector }',
    'catch { [Console]::Error.WriteLine($_.Exception.Message); $code=1 }',
    'if ($null -ne $LASTEXITCODE) { $code=[int]$LASTEXITCODE }',
    'if ($code -eq 0) {',
    '  $bundle=[IO.Path]::GetFullPath($env:CODEX_PLUGIN_UPDATE_BUNDLE)',
    '  $root=[IO.Path]::GetFullPath($env:CODEX_PLUGIN_UPDATE_TEMP)',
    '  if ($bundle.StartsWith($root,[StringComparison]::OrdinalIgnoreCase) -and $bundle -ne $root) { Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue }',
    '}',
    'exit $code'
  ].join('; ');
  return runProcess(POWERSHELL, [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-EncodedCommand', powershellCommand(script)
  ], {
    CODEX_PLUGIN_UPDATE_INSTALLER:installerPath,
    CODEX_PLUGIN_UPDATE_INSTALL_DIR:installDir,
    CODEX_PLUGIN_UPDATE_BUNDLE:path.dirname(installerPath),
    CODEX_PLUGIN_UPDATE_TEMP:tempRoot
  });
}

function createUpdater(options = {}) {
  const currentVersion = normalizeVersion(options.currentVersion);
  const installDir = path.resolve(options.installDir || '');
  if (!currentVersion) throw new Error('当前版本号无效');
  if (!options.installDir || !fs.existsSync(installDir)) throw new Error('安装目录不存在');
  if (!fs.existsSync(path.join(installDir, '.codex-enhancement-install'))) {
    throw new Error('安装目录缺少插件标记');
  }
  const fetchImpl = options.fetchImpl || fetch;
  const download = options.downloadArchive || downloadArchive;
  const extract = options.extractArchive || extractArchive;
  const findBundle = options.findBundleRoot || findBundleRoot;
  const launch = options.launchInstaller || launchInstaller;
  const makeTemp = options.makeTemp || (() => fs.mkdtempSync(path.join(os.tmpdir(), 'codex-enhancement-update-')));
  const log = options.log || (() => {});
  let checking = false;
  let installing = false;
  let firstTimer = null;
  let intervalTimer = null;
  let info = {
    currentVersion,
    latestVersion:null,
    available:false,
    status:'idle',
    assetUrl:null,
    publishedAt:null,
    checkedAt:null,
    error:null
  };

  function snapshot() {
    return {...info};
  }

  function update(patch) {
    info = {...info, ...patch};
    return snapshot();
  }

  async function check() {
    if (checking || installing) return snapshot();
    checking = true;
    update({status:info.available ? 'available' : 'checking', error:null});
    try {
      const response = await fetchImpl(RELEASE_API_URL, {
        headers:{Accept:'application/vnd.github+json', 'User-Agent':'Codex-Enhancement-Plugin'},
        signal:AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const release = await response.json();
      const next = releaseState(release, currentVersion);
      if (next.status === 'error') {
        log(`Update check failed: ${next.error}`);
        return update({...next, error:next.error, checkedAt:Date.now(), available:info.available});
      }
      log(next.available
        ? `Update available: ${currentVersion} -> ${next.latestVersion}`
        : `Plugin is up to date: ${currentVersion}`);
      return update({...next, error:null, checkedAt:Date.now()});
    } catch (error) {
      const detail = String(error?.message || error);
      log(`Update check failed: ${detail}`);
      return update({status:'error', error:'检查 GitHub 更新失败', checkedAt:Date.now(), available:info.available});
    } finally {
      checking = false;
    }
  }

  async function install() {
    if (installing) return snapshot();
    if (!info.available || !info.assetUrl) {
      await check();
      if (!info.available || !info.assetUrl) return snapshot();
    }
    installing = true;
    const targetVersion = info.latestVersion;
    const assetUrl = info.assetUrl;
    let tempRoot = '';
    update({status:'downloading', error:null});
    try {
      tempRoot = makeTemp();
      const archivePath = path.join(tempRoot, WINDOWS_ASSET_NAME);
      const extractedDirectory = path.join(tempRoot, 'extracted');
      await download(assetUrl, archivePath);
      update({status:'extracting'});
      await extract(archivePath, extractedDirectory);
      const bundle = await findBundle(extractedDirectory);
      if (!bundle?.installer || !fs.existsSync(bundle.installer)) throw new Error('更新包安装器无效');
      update({status:'installing'});
      const result = await launch({
        installerPath:bundle.installer,
        installDir,
        tempRoot,
        version:targetVersion
      });
      if (!result || result.code !== 0) {
        const detail = result?.stderr ? `：${result.stderr.slice(0,240)}` : '';
        throw new Error(`自动安装失败${detail}`);
      }
      log(`Installer completed for ${targetVersion}; injector restart requested`);
      return update({status:'restarting', available:false, error:null});
    } catch (error) {
      const detail = String(error?.message || error);
      log(`Update install failed: ${detail}`);
      return update({status:'error', error:detail || '自动更新失败', available:Boolean(assetUrl)});
    } finally {
      installing = false;
      if (tempRoot) {
        try { fs.rmSync(tempRoot, {recursive:true, force:true}); } catch {}
      }
    }
  }

  async function handleRequest(request) {
    if (request?.action === 'install') return install();
    if (request?.action === 'check') return check();
    return snapshot();
  }

  function start() {
    if (firstTimer || intervalTimer) return;
    firstTimer = setTimeout(() => {
      firstTimer = null;
      void check();
    }, options.initialDelayMs ?? 1500);
    firstTimer.unref?.();
    intervalTimer = setInterval(() => void check(), options.checkIntervalMs ?? CHECK_INTERVAL_MS);
    intervalTimer.unref?.();
  }

  function stop() {
    if (firstTimer) clearTimeout(firstTimer);
    if (intervalTimer) clearInterval(intervalTimer);
    firstTimer = null;
    intervalTimer = null;
  }

  return {snapshot, check, install, handleRequest, start, stop};
}

module.exports = {
  REPOSITORY,
  RELEASE_API_URL,
  WINDOWS_ASSET_NAME,
  normalizeVersion,
  versionParts,
  compareVersions,
  trustedDownloadUrl,
  releaseState,
  findBundleRoot,
  createUpdater
};
