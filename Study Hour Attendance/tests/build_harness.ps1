# Builds tests/.built/harness.html with the current bot code inlined, then open it in a browser.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$template = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'bot_harness.html')
$bot = Get-Content -Raw -Encoding UTF8 (Join-Path $root 'Telegram_Attendance_Bot.gs')
$outDir = Join-Path $PSScriptRoot '.built'
New-Item -ItemType Directory -Force $outDir | Out-Null
$out = Join-Path $outDir 'harness.html'
$html = $template.Replace('/*__BOT_CODE__*/', $bot)
[System.IO.File]::WriteAllText($out, $html, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "Built $out"
