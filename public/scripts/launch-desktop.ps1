param(
  [switch]$Rebuild
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $ProjectRoot

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  Trio · 桌面客户端启动器 (Electron + React + SQLite)' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $ProjectRoot 'node_modules'))) {
  Write-Host '[1/3] 未检测到 node_modules，正在执行 npm install...' -ForegroundColor Yellow
  npm install
  if ($LASTEXITCODE -ne 0) {
    throw "npm install 失败 (exit=$LASTEXITCODE)"
  }
}

$distHtml = Join-Path $ProjectRoot 'dist\index.html'
$mainCjs = Join-Path $ProjectRoot 'dist-electron\main.cjs'
$preloadCjs = Join-Path $ProjectRoot 'dist-electron\preload.cjs'

if ($Rebuild -or -not (Test-Path $distHtml) -or -not (Test-Path $mainCjs) -or -not (Test-Path $preloadCjs)) {
  Write-Host '[2/3] 检测到构建产物缺失或要求重编，正在执行 npm run build...' -ForegroundColor Yellow
  npm run build
  if ($LASTEXITCODE -ne 0) {
    throw "项目构建失败 (exit=$LASTEXITCODE)"
  }
} else {
  Write-Host '[2/3] 构建产物已就绪，跳过编译（传 -Rebuild 可强制重编）。' -ForegroundColor Green
}

$electronExe = Join-Path $ProjectRoot 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $electronExe)) {
  throw "未找到 Electron 可执行文件: $electronExe"
}

Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

Write-Host '[3/3] 正在启动 Trio桌面端...' -ForegroundColor Green
if ($env:AI_HUB_SMOKE_TEST -eq '1') {
  & $electronExe $ProjectRoot | Out-Host
  exit $LASTEXITCODE
}

Start-Process -FilePath $electronExe -ArgumentList @($ProjectRoot) -WorkingDirectory $ProjectRoot
exit 0
