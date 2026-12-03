<#
.SYNOPSIS
  一键生成 narwal react admin 项目并落地围栏与 skill。

.DESCRIPTION
  按顺序执行：
    1. 环境自检（verify-env.ps1）
    2. 校验私服可读到 @narwal/create-narwal-react-admin
    3. pnpm dlx 生成项目（默认初始化 Git / 安装 skills / 安装依赖）
    4. 落地前端围栏（guardrails\apply.ps1）
    5. 安装 better-ui skill 到项目 .agents\skills
    6. 跑门禁验收（typecheck / lint / format:check / test / build）

  任一步失败即停止，不静默降级、不改用 npm。

.PARAMETER ProjectName
  项目名。小写字母、数字、连字符。同时作为 qiankun 子应用 ID 与路由 basename。

.PARAMETER Registry
  npm 私服 registry 地址（含 /repository/<repo>）。

.PARAMETER SkipGenerate
  只做落地与验收，不重新生成项目（项目已存在时用）。

.EXAMPLE
  .\bootstrap.ps1 -ProjectName na-learning-admin

.EXAMPLE
  .\bootstrap.ps1 -ProjectName na-learning-admin -Registry "http://npm.narwaltech.com/repository/npm_group"
#>
[CmdletBinding()]
param(
    [string]$ProjectName = 'na-learning-admin',
    [string]$Registry = 'http://npm.narwaltech.com/repository/npm_group',
    [switch]$SkipGenerate,
    [switch]$SkipVerify
)

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$projectPath = Join-Path (Split-Path -Parent $here) $ProjectName

# 统一控制台编码，避免 node / pnpm 的 UTF-8 输出被按 ANSI 解码成乱码
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.Encoding]::UTF8
} catch { }

function Step($n, $msg) {
    Write-Host ""
    Write-Host "[$n] $msg" -ForegroundColor White
    Write-Host ("-" * 62) -ForegroundColor DarkGray
}
function Fail($msg, $hint) {
    Write-Host ""
    Write-Host "已停止：$msg" -ForegroundColor Red
    if ($hint) { Write-Host "处理方式：$hint" -ForegroundColor Yellow }
    Write-Host ""
    exit 1
}

Write-Host ""
Write-Host "narwal react admin 一键初始化" -ForegroundColor White
Write-Host "项目名：$ProjectName"
Write-Host "目标路径：$projectPath"
Write-Host "私服：$Registry"

# ---------- 1. 环境自检 ----------
if (-not $SkipVerify) {
    Step 1 '环境自检'
    # 用子进程跑：verify-env.ps1 内部有 exit，直接 & 调用会连带退出本脚本
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here 'verify-env.ps1') -Registry $Registry
    $verifyExit = $LASTEXITCODE
    if ($verifyExit -ne 0) {
        Fail '环境自检未通过（见上方 FAIL 项）' '按提示修复后重跑；确认私服凭据已写入 .npmrc'
    }
}

# ---------- 2. 校验私服 ----------
Step 2 '校验私服可读到脚手架包'
# 同样用 cmd /c 包一层：pnpm 把错误写 stderr，PS 5.1 在 Stop 模式下会直接中断
$probe = & cmd /c "pnpm view @narwal/create-narwal-react-admin version --registry $Registry 2>&1" | Out-String
$probeExit = $LASTEXITCODE
if ($probeExit -ne 0 -or $probe -notmatch '\d+\.\d+\.\d+') {
    Fail "私服读不到 @narwal/create-narwal-react-admin`n$($probe.Trim())" @"
  1) 确认 registry 地址（Nexus 上可能是 /repository/npm_group 或 /repository/npm-registry）
  2) 向 IT/前端团队申请 npm 私服账号，在项目 .npmrc 写入：
       registry=$Registry
       //npm.narwaltech.com/repository/npm_group/:_authToken=<TOKEN>
  3) 重跑本脚本
"@
}
Write-Host "  OK  包可读，版本 $(($probe.Trim() -split "`n")[-1])" -ForegroundColor Green

# ---------- 3. 生成项目 ----------
if (-not $SkipGenerate) {
    Step 3 "生成项目（pnpm dlx @narwal/create-narwal-react-admin -p $ProjectName --yes）"
    if (Test-Path $projectPath) {
        $items = @(Get-ChildItem $projectPath -Force -ErrorAction SilentlyContinue)
        if ($items.Count -gt 0) {
            Fail "目标目录已存在且非空：$projectPath" '删除该目录，或加 -SkipGenerate 只做围栏落地与验收'
        }
    }
    Push-Location (Split-Path -Parent $here)
    & cmd /c "pnpm dlx @narwal/create-narwal-react-admin -p $ProjectName --yes --registry $Registry 2>&1"
    $genExit = $LASTEXITCODE
    Pop-Location
    if ($genExit -ne 0) {
        Fail "脚手架执行失败（退出码 $genExit）" '目录已保留用于排查；确认 Node 22.22.x、pnpm 10.24.0、私服凭据与 GitLab SSH 权限后重试'
    }
    Write-Host "  OK  项目已生成" -ForegroundColor Green
} else {
    Step 3 '跳过生成（-SkipGenerate）'
}

if (-not (Test-Path (Join-Path $projectPath 'package.json'))) {
    Fail "生成后仍找不到 $projectPath\package.json" '检查脚手架输出'
}

# ---------- 4. 落地围栏 ----------
Step 4 '落地前端围栏'
& (Join-Path $here 'guardrails\apply.ps1') -ProjectPath $projectPath

# ---------- 5. better-ui skill ----------
Step 5 '安装 better-ui skill'
$skillSrc = Join-Path (Split-Path -Parent $here) '.agents\skills\better-ui'
$skillDstRoot = Join-Path $projectPath '.agents\skills'
if (Test-Path $skillSrc) {
    if (-not (Test-Path $skillDstRoot)) { New-Item -ItemType Directory -Path $skillDstRoot -Force | Out-Null }
    $skillDst = Join-Path $skillDstRoot 'better-ui'
    if (Test-Path $skillDst) { Remove-Item $skillDst -Recurse -Force }
    Copy-Item $skillSrc $skillDst -Recurse -Force
    Write-Host "  OK  .agents\skills\better-ui（来源 jakubkrehel/skills，已审计）" -ForegroundColor Green
} else {
    Write-Host "  !!  未找到本地 better-ui 副本：$skillSrc" -ForegroundColor Yellow
    Write-Host "      可执行：npx skills add https://github.com/jakubkrehel/skills --skill better-ui" -ForegroundColor DarkGray
}

# ---------- 6. 验收 ----------
Step 6 '门禁验收'
Push-Location $projectPath
$failed = @()
foreach ($cmd in @(
    @{ Name = 'typecheck';    Cmd = 'pnpm typecheck' },
    @{ Name = 'lint';         Cmd = 'pnpm lint' },
    @{ Name = 'format:check'; Cmd = 'pnpm format:check' },
    @{ Name = 'guard:deps';   Cmd = 'node scripts/check-deps.mjs' },
    @{ Name = 'guard:bnd';    Cmd = 'node scripts/check-boundaries.mjs' },
    @{ Name = 'test';         Cmd = 'pnpm test' },
    @{ Name = 'build';        Cmd = 'pnpm build' }
)) {
    Write-Host "  -> $($cmd.Name)" -ForegroundColor Cyan
    # cmd /c 包一层：PS 5.1 在 Stop 模式下会把原生程序的 stderr 当终止错误
    & cmd /c "$($cmd.Cmd) 2>&1"
    if ($LASTEXITCODE -ne 0) { $failed += $cmd.Name }
}
Pop-Location

Write-Host ""
if ($failed.Count -eq 0) {
    Write-Host "全部通过。项目就绪：$projectPath" -ForegroundColor Green
} else {
    Write-Host "以下门禁未通过：$($failed -join ', ')" -ForegroundColor Yellow
    Write-Host "逐项修复后重跑 pnpm check:all" -ForegroundColor DarkGray
}
Write-Host ""
Write-Host "后续：" -ForegroundColor White
Write-Host "  cd $ProjectName"
Write-Host "  pnpm dev"
Write-Host "  在「前端子应用管理」登记子应用 ID：$ProjectName（测试环境与线上环境都要登记）"
Write-Host ""
