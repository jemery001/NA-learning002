<#
.SYNOPSIS
  前端环境自检（只读，不改任何东西）。

.DESCRIPTION
  按 AIoT 前端团队规范逐项检查：fnm / Node / pnpm / corepack / Git /
  .node-version / 私服可达性 / GitLab SSH 权限。
  输出 PASS / FAIL / WARN，最后给出结论与修复建议。

.EXAMPLE
  .\verify-env.ps1
  .\verify-env.ps1 -Registry "http://npm.narwaltech.com/repository/npm_group"
#>
[CmdletBinding()]
param(
    [string]$Registry = 'http://npm.narwaltech.com/repository/npm_group'
)

$ErrorActionPreference = 'Continue'
$results = @()

function Add-Result {
    param([string]$Item, [string]$Expect, [string]$Actual, [string]$State, [string]$Fix = '')
    $script:results += [pscustomobject]@{
        Item   = $Item
        Expect = $Expect
        Actual = $Actual
        State  = $State
        Fix    = $Fix
    }
}

function Test-Cmd($name) {
    $c = Get-Command $name -ErrorAction SilentlyContinue
    return ($null -ne $c)
}

Write-Host ""
Write-Host "AIoT 前端环境自检" -ForegroundColor White
Write-Host ("=" * 62) -ForegroundColor DarkGray

# ---------- 1. fnm ----------
if (Test-Cmd 'fnm') {
    $v = (fnm --version 2>$null | Out-String).Trim()
    Add-Result 'fnm' '已安装' $v 'PASS'
} else {
    Add-Result 'fnm' '已安装' '未找到' 'FAIL' 'winget install Schniz.fnm，并在 PowerShell profile 追加 fnm env --use-on-cd'
}

# ---------- 2. Node ----------
if (Test-Cmd 'node') {
    $v = (node --version 2>$null | Out-String).Trim().TrimStart('v')
    $major = [int]($v.Split('.')[0])
    $minor = [int]($v.Split('.')[1])
    if ($major -eq 23) {
        Add-Result 'Node.js' '22.22.x 或 24+（禁 23）' $v 'FAIL' 'fnm install 22.22.2 --use'
    } elseif ($major -eq 22 -and $minor -ge 22) {
        Add-Result 'Node.js' '22.22.x 或 24+' $v 'PASS'
    } elseif ($major -ge 24) {
        Add-Result 'Node.js' '22.22.x 或 24+' $v 'PASS'
    } else {
        Add-Result 'Node.js' '22.22.x 或 24+' $v 'FAIL' 'fnm install 22.22.2 --use'
    }
} else {
    Add-Result 'Node.js' '22.22.x 或 24+' '未找到' 'FAIL' 'fnm install 22.22.2 --use'
}

# ---------- 3. corepack ----------
if (Test-Cmd 'corepack') {
    $v = (corepack --version 2>$null | Out-String).Trim()
    Add-Result 'corepack' '可用' $v 'PASS'
} else {
    Add-Result 'corepack' '可用' '未找到' 'FAIL' 'npm install --global corepack@latest'
}

# ---------- 4. pnpm ----------
if (Test-Cmd 'pnpm') {
    $v = (pnpm --version 2>$null | Out-String).Trim()
    if ($v -match '^10\.24\.0') {
        Add-Result 'pnpm' '10.24.0' $v 'PASS'
    } elseif ($v -match '^\d+\.\d+\.\d+') {
        Add-Result 'pnpm' '10.24.0' $v 'WARN' 'corepack prepare pnpm@10.24.0 --activate'
    } else {
        Add-Result 'pnpm' '10.24.0' '无法执行' 'FAIL' 'corepack enable pnpm；若在 Git Bash 下报 MODULE_NOT_FOUND，改用 pnpm.CMD 或 PowerShell'
    }
} else {
    Add-Result 'pnpm' '10.24.0' '未找到' 'FAIL' 'corepack enable pnpm'
}

# ---------- 5. Git ----------
if (Test-Cmd 'git') {
    $v = (git --version 2>$null | Out-String).Trim()
    Add-Result 'Git' '已安装' $v 'PASS'
} else {
    Add-Result 'Git' '已安装' '未找到' 'FAIL' '安装 Git for Windows'
}

# ---------- 6. .node-version ----------
# 与 fnm 行为一致：从当前目录逐级向上找
$nvPath = $null
$cur = (Get-Location).Path
for ($i = 0; $i -lt 4; $i++) {
    $candidate = Join-Path $cur '.node-version'
    if (Test-Path $candidate) { $nvPath = $candidate; break }
    $parent = Split-Path -Parent $cur
    if (-not $parent -or $parent -eq $cur) { break }
    $cur = $parent
}
if ($nvPath) {
    $nv = (Get-Content $nvPath -Raw).Trim()
    $nvLabel = "$nv（$nvPath）"
    if ($nv -match '^22\.22\.' -or $nv -match '^2[4-9]\.') {
        Add-Result '.node-version' '22.22.x 或 24+' $nvLabel 'PASS'
    } else {
        Add-Result '.node-version' '22.22.x 或 24+' $nvLabel 'WARN' '改为 22.22.2'
    }
} else {
    Add-Result '.node-version' '存在' '未找到' 'WARN' 'echo 22.22.2 > .node-version'
}

# ---------- 7. 私服可达性 ----------
$pkgUrl = "$Registry/@narwal%2Fcreate-narwal-react-admin"
try {
    $resp = Invoke-WebRequest -Uri $pkgUrl -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
    if ($resp.StatusCode -eq 200) {
        $meta = $resp.Content | ConvertFrom-Json
        $latest = $meta.'dist-tags'.latest
        Add-Result '私服 @narwal 包' '可读取' "200，latest=$latest" 'PASS'
    } else {
        Add-Result '私服 @narwal 包' '可读取' "HTTP $($resp.StatusCode)" 'FAIL' '检查 registry 路径与认证'
    }
} catch {
    $code = ''
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    if ($code -eq 404) {
        Add-Result '私服 @narwal 包' '可读取' 'HTTP 404（包不存在或无权限）' 'FAIL' '确认 registry 地址，并向 IT 申请 npm 私服凭据；.npmrc 需带 _authToken'
    } else {
        Add-Result '私服 @narwal 包' '可读取' "不可达（$($_.Exception.Message))" 'FAIL' '检查网络/VPN 与 registry 地址'
    }
}

# ---------- 8. GitLab SSH ----------
$sshTest = & ssh -o StrictHostKeyChecking=no -o BatchMode=yes -o ConnectTimeout=8 -T git@gitlab.narwaltech.com 2>&1 | Out-String
if ($sshTest -match 'Welcome to GitLab') {
    Add-Result 'GitLab SSH' '身份认证通过' 'Welcome' 'PASS'
} else {
    Add-Result 'GitLab SSH' '身份认证通过' ($sshTest.Trim() -replace "`r?`n", ' ') 'FAIL' '配置 SSH key 并加入 GitLab'
}

# ---------- 9. Skills 仓库权限 ----------
Push-Location $env:TEMP
$repoTest = & git ls-remote git@gitlab.narwaltech.com:narwal-frontend/packages/aiot-frontend-docs.git HEAD 2>&1 | Out-String
Pop-Location
if ($repoTest -match 'HEAD') {
    Add-Result 'Skills 仓库权限' '可读取' 'ls-remote 成功' 'PASS'
} else {
    Add-Result 'Skills 仓库权限' '可读取' '无权限' 'FAIL' '向前端团队申请 aiot-frontend-docs 仓库 Read 权限'
}

# ---------- 输出 ----------
Write-Host ""
foreach ($r in $results) {
    $color = switch ($r.State) {
        'PASS' { 'Green' }
        'WARN' { 'Yellow' }
        default { 'Red' }
    }
    $tag = '[' + $r.State + ']'
    Write-Host ("{0,-8} {1}" -f $tag, $r.Item) -ForegroundColor $color -NoNewline
    Write-Host ("  实际：{0}  要求：{1}" -f $r.Actual, $r.Expect) -ForegroundColor DarkGray
}

$fails = @($results | Where-Object { $_.State -eq 'FAIL' })
$warns = @($results | Where-Object { $_.State -eq 'WARN' })

Write-Host ""
if ($fails.Count -gt 0) {
    Write-Host "结论：$($fails.Count) 项阻塞、$($warns.Count) 项告警" -ForegroundColor Red
    Write-Host ""
    Write-Host "修复建议：" -ForegroundColor White
    foreach ($f in $fails) { Write-Host "  - $($f.Item)：$($f.Fix)" -ForegroundColor Yellow }
} elseif ($warns.Count -gt 0) {
    Write-Host "结论：环境可用，$($warns.Count) 项建议处理" -ForegroundColor Yellow
    foreach ($w in $warns) { Write-Host "  - $($w.Item)：$($w.Fix)" -ForegroundColor Yellow }
} else {
    Write-Host "结论：环境完全符合规范，可以生成项目" -ForegroundColor Green
}
Write-Host ""
if ($fails.Count -gt 0) { exit 1 }
exit 0
