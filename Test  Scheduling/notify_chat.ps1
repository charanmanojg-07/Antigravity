param(
    [string]$MessageFile,
    [string]$Text,
    [string]$WebhookUrl,
    [switch]$AuthAlert,
    [switch]$TimeoutAlert
)

$ErrorActionPreference = "Stop"

function Get-EnvSetting([string]$Name) {
    $val = [Environment]::GetEnvironmentVariable($Name)
    if ($val) { return $val }
    $envCandidates = @(
        (Join-Path $PSScriptRoot ".env"),
        (Join-Path (Split-Path -Parent $PSScriptRoot) ".env")
    )
    foreach ($envFile in $envCandidates) {
        if (Test-Path $envFile) {
            foreach ($line in (Get-Content -Path $envFile -Encoding UTF8)) {
                if ($line -match "^\s*$([regex]::Escape($Name))\s*=\s*(.+)$") {
                    return $Matches[1].Trim().Trim('"').Trim("'")
                }
            }
        }
    }
    return $null
}

$isAuthSpace = $AuthAlert -or $TimeoutAlert
if (-not $WebhookUrl) {
    $envName = if ($isAuthSpace) { "ADILABAD_AUTH_WEBHOOK" } else { "ADILABAD_CHAT_WEBHOOK" }
    $WebhookUrl = Get-EnvSetting $envName
    if (-not $WebhookUrl) {
        throw "$envName is not set. Set `$env:$envName or add it to a local gitignored .env file."
    }
}

if ($MessageFile -and (Test-Path $MessageFile)) {
    $Text = Get-Content -Path $MessageFile -Raw -Encoding UTF8
}

$vtoolsUrl  = "https://tools.vedantu.com/tools/classroom-bulk-test-scheduling"
$plannerUrl = "https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/edit"

if ($TimeoutAlert) {
    $cardTitle = "⏰ AUTHORIZATION TIMED OUT"
    if (-not $Text -or -not $Text.Trim()) {
        $Text = "Sign in at *V-Tools*, then reply *continue*."
    }
    $buttons = @(@{ text = "🔑 Open V-Tools"; onClick = @{ openLink = @{ url = $vtoolsUrl } } })
} elseif ($AuthAlert) {
    $cardTitle = "🚨 URGENT AUTHORIZATION REQUIRED"
    if (-not $Text -or -not $Text.Trim()) {
        $Text = "Login required for website`n1️⃣ Click *Continue with Google*`n2️⃣ Wait for V-Tools to load"
    }
    $buttons = @(@{ text = "🔑 Open V-Tools"; onClick = @{ openLink = @{ url = $vtoolsUrl } } })
} else {
    if (-not $Text -or -not $Text.Trim()) {
        throw "No message text or valid MessageFile provided."
    }
    $cardTitle = "📋 Adilabad Test Update"
    $buttons = @(
        @{ text = "📊 Test Planner"; onClick = @{ openLink = @{ url = $plannerUrl } } },
        @{ text = "🚀 V-Tools";      onClick = @{ openLink = @{ url = $vtoolsUrl } } }
    )
}

# ---- Final Listing ID gate (completion card only) ----
# Never send the completion card while the Test Log / VLC_Classroom tab / local CSV is missing a Listing ID.
if (-not ($AuthAlert -or $TimeoutAlert)) {
    $verify = Join-Path $PSScriptRoot "Verify_Listing_IDs.ps1"
    if (-not (Test-Path $verify)) { throw "Listing ID gate script not found: $verify - card NOT sent." }
    $gateOut = & powershell -NoProfile -ExecutionPolicy Bypass -File $verify -Fix
    $gateCode = $LASTEXITCODE
    $gateOut | Where-Object { $_ -notmatch '^\s+OK ' } | ForEach-Object { Write-Output $_ }
    if ($gateCode -ne 0) {
        Write-Output "CARD NOT SENT: Listing ID check failed (exit $gateCode). Fix the FAIL lines above, then send again."
        exit 1
    }
}
$Text = $Text.Trim()
if ($Text.Length -gt 3500) { $Text = $Text.Substring(0, 3500) + "`n..." }

$htmlBody = ($Text -replace '&', '&amp;' -replace '<', '&lt;' -replace '>', '&gt;') -replace "`r?`n", "<br>"
$htmlBody = $htmlBody -replace '\*([^*\r\n]+)\*', '<b>$1</b>'

$payloadObj = @{
    text = "$cardTitle`n$Text"
    cardsV2 = @(
        @{
            cardId = ("alert-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
            card = @{
                header = @{ title = $cardTitle }
                sections = @(
                    @{
                        widgets = @(
                            @{ textParagraph = @{ text = $htmlBody } },
                            @{ buttonList = @{ buttons = $buttons } }
                        )
                    }
                )
            }
        }
    )
}

# ---- Mirror to Telegram (runs alongside Google Chat; a Telegram problem never blocks the Chat card) ----
try {
    $tgScript = Join-Path $PSScriptRoot "notify_telegram.ps1"
    if (Test-Path $tgScript) {
        $tgKind = if ($TimeoutAlert) { "TimeoutAlert" } elseif ($AuthAlert) { "AuthAlert" } else { "Completion" }
        $tgMsg = Join-Path $env:TEMP ("tg_msg_" + [guid]::NewGuid().ToString("N").Substring(0, 8) + ".md")
        [System.IO.File]::WriteAllText($tgMsg, $Text, (New-Object System.Text.UTF8Encoding($false)))
        & powershell -NoProfile -ExecutionPolicy Bypass -File $tgScript -Kind $tgKind -MessageFile $tgMsg | ForEach-Object { Write-Output $_ }
        Remove-Item $tgMsg -ErrorAction SilentlyContinue
    }
} catch { Write-Output ("Telegram mirror failed: " + $_.Exception.Message) }
$payload = $payloadObj | ConvertTo-Json -Depth 12
$bytes   = [System.Text.Encoding]::UTF8.GetBytes($payload)
$resp    = Invoke-RestMethod -Uri $WebhookUrl -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes
Write-Output ("Sent Google Chat card: " + $resp.name)
