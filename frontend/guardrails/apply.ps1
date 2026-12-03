<#
.SYNOPSIS
  把前端围栏落地到已生成的项目（幂等，可重复执行）。

.DESCRIPTION
  做四件事：
    1. 复制 .oxlintrc.json / lint-staged.config.mjs / scripts/ / ci/
    2. 写入 AGENTS.guardrails.md，并在 AGENTS.md 里挂引用
    3. 幂等补充 package.json 的 scripts
    4. 若项目已装 husky，写入 pre-commit 钩子
  已存在的文件会先备份为 *.bak-<时间戳>，不会静默覆盖。

.PARAMETER ProjectPath
  目标项目根目录（含 package.json）。默认 ..\na-learning-admin

.EXAMPLE
  .\apply.ps1 -ProjectPath ..\na-learning-admin
#>
[CmdletBinding()]
param(
    [string]$ProjectPath = (Join-Path (Split-Path -Parent $PSScriptRoot) 'na-learning-admin')
)

$ErrorActionPreference = 'Stop'
$guardDir = $PSScriptRoot

# 统一控制台编码，避免 node 的 UTF-8 输出被按 ANSI 解码成乱码
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.Encoding]::UTF8
} catch { }

function Write-Step($msg) { Write-Host "  -> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "  OK  $msg" -ForegroundColor Green }
function Write-Warn2($msg){ Write-Host "  !!  $msg" -ForegroundColor Yellow }

function Write-Utf8NoBom {
    param([string]$Path, [string]$Content)
    $enc = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $enc)
}

function Backup-IfExists {
    param([string]$Path)
    if (Test-Path $Path) {
        $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
        $bak = "$Path.bak-$stamp"
        Copy-Item $Path $bak -Force
        return $bak
    }
    return $null
}

Write-Host ""
Write-Host "前端围栏落地" -ForegroundColor White
Write-Host "目标项目：$ProjectPath"

if (-not (Test-Path $ProjectPath)) {
    Write-Error "目标目录不存在：$ProjectPath`n请先执行 bootstrap.ps1 生成项目。"
}
$ProjectPath = (Resolve-Path $ProjectPath).Path
$pkgPath = Join-Path $ProjectPath 'package.json'
if (-not (Test-Path $pkgPath)) {
    Write-Error "目标目录缺少 package.json，不是有效的前端项目：$ProjectPath"
}

# ---------- 1. 复制配置文件 ----------
Write-Host ""
Write-Step "复制围栏配置"

$files = @(
    @{ Src = '.oxlintrc.json';        Dst = '.oxlintrc.json' },
    @{ Src = 'lint-staged.config.mjs'; Dst = 'lint-staged.config.mjs' }
)
foreach ($f in $files) {
    $src = Join-Path $guardDir $f.Src
    $dst = Join-Path $ProjectPath $f.Dst
    $bak = Backup-IfExists $dst
    if ($bak) { Write-Warn2 "$($f.Dst) 已存在，备份为 $(Split-Path -Leaf $bak)" }
    Copy-Item $src $dst -Force
    Write-Ok $f.Dst
}

# scripts 目录
$scriptDst = Join-Path $ProjectPath 'scripts'
if (-not (Test-Path $scriptDst)) { New-Item -ItemType Directory -Path $scriptDst | Out-Null }
Get-ChildItem (Join-Path $guardDir 'scripts') -Filter *.mjs | ForEach-Object {
    $dst = Join-Path $scriptDst $_.Name
    $bak = Backup-IfExists $dst
    if ($bak) { Write-Warn2 "scripts\$($_.Name) 已存在，备份后覆盖" }
    Copy-Item $_.FullName $dst -Force
    Write-Ok "scripts\$($_.Name)"
}

# CI 片段
$ciDst = Join-Path $ProjectPath 'ci'
if (-not (Test-Path $ciDst)) { New-Item -ItemType Directory -Path $ciDst | Out-Null }
Copy-Item (Join-Path $guardDir 'ci\.gitlab-ci.yml') (Join-Path $ciDst 'gitlab-ci.frontend.yml') -Force
Write-Ok 'ci\gitlab-ci.frontend.yml（合并进根 .gitlab-ci.yml，或直接改名覆盖）'

# ---------- 2. AGENTS.md ----------
Write-Host ""
Write-Step "写入围栏规则"

$agentsSrc = Join-Path $guardDir 'AGENTS.md'
$agentsGuard = Join-Path $ProjectPath 'AGENTS.guardrails.md'
Copy-Item $agentsSrc $agentsGuard -Force
Write-Ok 'AGENTS.guardrails.md'

$agentsMain = Join-Path $ProjectPath 'AGENTS.md'
$pointer = "`n## 强制围栏`n`n本项目的技术栈红线、目录与 import 边界、组件使用约定、qiankun 生命周期、门禁命令与破例流程，见 [AGENTS.guardrails.md](./AGENTS.guardrails.md)。该文件优先级高于其他临时约定。`n"

if (Test-Path $agentsMain) {
    $existing = Get-Content $agentsMain -Raw -Encoding UTF8
    if ($existing -notmatch 'AGENTS\.guardrails\.md') {
        Write-Utf8NoBom -Path $agentsMain -Content ($existing.TrimEnd() + "`n" + $pointer)
        Write-Ok 'AGENTS.md（已追加围栏引用）'
    } else {
        Write-Ok 'AGENTS.md（已含围栏引用，跳过）'
    }
} else {
    Copy-Item $agentsGuard $agentsMain -Force
    Write-Ok 'AGENTS.md（由围栏规则创建）'
}

# ---------- 3. package.json scripts ----------
Write-Host ""
Write-Step "补充 package.json scripts"
Push-Location $ProjectPath
try {
    & node (Join-Path $scriptDst 'apply-package-scripts.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'apply-package-scripts.mjs 执行失败' }
} finally {
    Pop-Location
}

# ---------- 4. husky ----------
Write-Host ""
Write-Step "提交钩子"
$pkgJson = Get-Content $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
$allDeps = @{}
if ($pkgJson.dependencies)    { $pkgJson.dependencies.PSObject.Properties    | ForEach-Object { $allDeps[$_.Name] = $_.Value } }
if ($pkgJson.devDependencies) { $pkgJson.devDependencies.PSObject.Properties | ForEach-Object { $allDeps[$_.Name] = $_.Value } }

if ($allDeps.ContainsKey('husky') -and $allDeps.ContainsKey('lint-staged')) {
    $huskyDir = Join-Path $ProjectPath '.husky'
    if (-not (Test-Path $huskyDir)) { New-Item -ItemType Directory -Path $huskyDir | Out-Null }
    $preCommit = Join-Path $huskyDir 'pre-commit'
    $content = @"
pnpm exec lint-staged
node scripts/check-commit-msg.mjs "`$1"
"@
    Write-Utf8NoBom -Path $preCommit -Content $content
    Write-Ok '.husky\pre-commit'
} else {
    Write-Warn2 '项目未安装 husky + lint-staged，跳过钩子。需要时执行：'
    Write-Host '        pnpm add -D husky lint-staged' -ForegroundColor DarkGray
    Write-Host '        pnpm exec husky init' -ForegroundColor DarkGray
    Write-Host '        然后重新运行本脚本' -ForegroundColor DarkGray
}

# ---------- 5. 自检 ----------
Write-Host ""
Write-Step "跑一次围栏自检"
Push-Location $ProjectPath
try {
    # 用 cmd /c 包一层：PS 5.1 在 ErrorActionPreference=Stop 下把原生程序写 stderr
    # 当成终止错误，会让脚本在这里中断。包一层后只有退出码。
    $depsOut = & cmd /c "node scripts/check-deps.mjs 2>&1"
    $depsExit = $LASTEXITCODE
    $depsOut | ForEach-Object { Write-Host "    $_" }

    $bndOut = & cmd /c "node scripts/check-boundaries.mjs 2>&1"
    $bndExit = $LASTEXITCODE
    $bndOut | ForEach-Object { Write-Host "    $_" }
} finally {
    Pop-Location
}

Write-Host ""
if ($depsExit -eq 0 -and $bndExit -eq 0) {
    Write-Host "围栏落地完成，自检通过。" -ForegroundColor Green
} else {
    Write-Host "围栏已落地，但自检有未通过项（见上方输出）。" -ForegroundColor Yellow
    Write-Host "首次落地时若项目还没有 src/，边界检查会跳过，属正常。" -ForegroundColor DarkGray
}
Write-Host ""
Write-Host "下一步：" -ForegroundColor White
Write-Host "  1. pnpm install"
Write-Host "  2. pnpm check:all"
Write-Host "  3. git add -A; git commit -m `"chore: 落地前端围栏`""
Write-Host ""
