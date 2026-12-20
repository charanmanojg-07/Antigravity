<#
Wait_For_Auth_Done.ps1 - polls the Adilabad Attendance Bot Apps Script `auth_done`
endpoint every few seconds so tapping "✅ Done" in Telegram topic GoogleAuth
wakes up the active Antigravity conversation within ~4 seconds (instead of
waiting the full 2-minute timer).

Config read from: C:\Users\Charanmanoj_VMDRE341\.gemini\config\telegram\telegram.json
  - auth_done_url  (the /exec URL of Adilabad Attendance Bot)
  - auth_poll_key  (read-only poll key matching Script Property AUTH_POLL_KEY;
                    falls back to webhook_secret if set)

Usage:
  Verify endpoint only:
    powershell -NoProfile -ExecutionPolicy Bypass -File Wait_For_Auth_Done.ps1 -CheckOnly

  Hold & watch during Continue with Google (max 10 min, exit every 2 min for V-Tools re-check):
    powershell -NoProfile -ExecutionPolicy Bypass -File Wait_For_Auth_Done.ps1 -MaxSeconds 600 -CheckEverySeconds 120 -PollSeconds 4 -ElapsedBefore 0 -SendSecondAlert

Output (single event line on stdout):
  EVENT=CHECK_OK | auth_done_at=<ms> | auth_done_iso=<iso>
  EVENT=AUTH_DONE_TELEGRAM | auth_done_at=<ms> | auth_done_iso=<iso> | elapsed=<sec> | remaining=<sec>
  EVENT=POLL_2MIN | elapsed=<sec> | remaining=<sec> | baseline=<ms> | second_alert_sent=<bool>
  EVENT=AUTH_TIMEOUT | elapsed=<sec> | baseline=<ms>
  EVENT=ERROR | <message>   (exit 2)
#>
param(
    [switch]$CheckOnly,
    [int]$MaxSeconds = 600,
    [int]$CheckEverySeconds = 120,
    [int]$PollSeconds = 4,
    [int]$ElapsedBefore = 0,
    [int]$SecondAlertAtSeconds = 300,
    [switch]$SendSecondAlert,
    [switch]$SecondAlertAlreadySent,
    [int64]$Baseline = -1
)

$ErrorActionPreference = "Stop"
$cfgPath = Join-Path $env:USERPROFILE ".gemini\config\telegram\telegram.json"
if (-not (Test-Path $cfgPath)) {
    Write-Output "EVENT=ERROR | telegram.json not found at $cfgPath"
    exit 2
}

$cfg = Get-Content -Path $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
$baseUrl = if ($cfg.PSObject.Properties['auth_done_url'] -and $cfg.auth_done_url) { [string]$cfg.auth_done_url } else { "" }
if (-not $baseUrl) {
    Write-Output "EVENT=ERROR | auth_done_url missing in telegram.json"
    exit 2
}

$key = ""
if ($cfg.PSObject.Properties['auth_poll_key'] -and $cfg.auth_poll_key) {
    $key = [string]$cfg.auth_poll_key
} elseif ($cfg.PSObject.Properties['webhook_secret'] -and $cfg.webhook_secret) {
    $key = [string]$cfg.webhook_secret
}

function Get-AuthDoneState {
    $sep = if ($baseUrl.Contains("?")) { "&" } else { "?" }
    $uri = "${baseUrl}${sep}action=auth_done"
    if ($key) {
        $uri += "&key=$([System.Uri]::EscapeDataString($key))"
    }
    $resp = Invoke-RestMethod -Uri $uri -Method Get -TimeoutSec 15
    if (-not $resp -or -not $resp.ok) {
        $err = if ($resp -and $resp.error) { $resp.error } else { "unexpected response" }
        throw "auth_done endpoint returned error: $err"
    }
    return [pscustomobject]@{
        ts  = [int64]($resp.auth_done_at)
        iso = if ($resp.PSObject.Properties['auth_done_iso']) { [string]$resp.auth_done_iso } else { "" }
    }
}

try {
    $initial = Get-AuthDoneState
} catch {
    Write-Output ("EVENT=ERROR | " + $_.Exception.Message)
    exit 2
}

if ($CheckOnly) {
    Write-Output "EVENT=CHECK_OK | auth_done_at=$($initial.ts) | auth_done_iso=$($initial.iso)"
    exit 0
}

$baselineTs = if ($Baseline -ge 0) { $Baseline } else { $initial.ts }
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$secondAlertSent = [bool]$SecondAlertAlreadySent
$notifyChat = Join-Path $env:USERPROFILE ".gemini\config\sidecars\adilabad-test-scheduler-check\notify_chat.ps1"

while ($true) {
    $localElapsed = [int][Math]::Floor($sw.Elapsed.TotalSeconds)
    $totalElapsed = $ElapsedBefore + $localElapsed
    $remaining = [Math]::Max(0, $MaxSeconds - $totalElapsed)

    if ($SendSecondAlert -and (-not $secondAlertSent) -and ($totalElapsed -ge $SecondAlertAtSeconds) -and ($totalElapsed -lt $MaxSeconds)) {
        try {
            if (Test-Path $notifyChat) {
                & powershell -NoProfile -ExecutionPolicy Bypass -File $notifyChat -AuthAlert | Out-Null
            }
            $secondAlertSent = $true
        } catch {
            # Keep polling even if reminder webhook blips
        }
    }

    if ($totalElapsed -ge $MaxSeconds) {
        Write-Output "EVENT=AUTH_TIMEOUT | elapsed=$totalElapsed | baseline=$baselineTs | second_alert_sent=$secondAlertSent"
        exit 0
    }

    if ($localElapsed -ge $CheckEverySeconds) {
        Write-Output "EVENT=POLL_2MIN | elapsed=$totalElapsed | remaining=$remaining | baseline=$baselineTs | second_alert_sent=$secondAlertSent"
        exit 0
    }

    Start-Sleep -Seconds $PollSeconds

    try {
        $curr = Get-AuthDoneState
        if ($curr.ts -gt $baselineTs) {
            $eNow = $ElapsedBefore + [int][Math]::Floor($sw.Elapsed.TotalSeconds)
            $rNow = [Math]::Max(0, $MaxSeconds - $eNow)
            Write-Output "EVENT=AUTH_DONE_TELEGRAM | auth_done_at=$($curr.ts) | auth_done_iso=$($curr.iso) | elapsed=$eNow | remaining=$rNow | second_alert_sent=$secondAlertSent"
            exit 0
        }
    } catch {
        # Transient network blip; retry next poll cycle
    }
}
