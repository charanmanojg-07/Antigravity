<#
notify_telegram.ps1 - send an Adilabad notification to a topic of the Telegram group.

  -Topic   TestScheduling | GoogleAuth | Attendance | <any topic key in telegram.json>
  -Kind    Completion  (scheduling card; runs the final Listing ID gate first, refuses on FAIL)
           Digest      (upcoming tests, 7 days)
           AuthAlert / TimeoutAlert (Continue with Google alerts; default topic GoogleAuth)
           Info        (anything else)
  -Text / -MessageFile   message body; *bold* and _italic_ are supported.

Every sent message is recorded for the 30-day cleanup (Telegram_Cleanup.ps1).
#>
param(
    [string]$Topic,
    [ValidateSet("Completion", "Digest", "AuthAlert", "AuthRetry", "TimeoutAlert", "Info")][string]$Kind = "Info",
    [string]$Text,
    [string]$MessageFile,
    [switch]$AuthAlert,
    [switch]$TimeoutAlert
)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\Telegram_Common.ps1"

if ($AuthAlert) { $Kind = "AuthAlert" }
if ($TimeoutAlert) { $Kind = "TimeoutAlert" }
if (-not $Topic) { $Topic = if ($Kind -in @("AuthAlert", "AuthRetry", "TimeoutAlert")) { "GoogleAuth" } else { "TestScheduling" } }
if ($MessageFile -and (Test-Path $MessageFile)) { $Text = [System.IO.File]::ReadAllText($MessageFile, [System.Text.Encoding]::UTF8) }

$vtoolsUrl  = "https://tools.vedantu.com/tools/classroom-bulk-test-scheduling"
$plannerUrl = "https://docs.google.com/spreadsheets/d/1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94/edit"

# Who uploads the tests: same switch as 'Automation Control'!B3. Taps are handled by the bot (callback up:<code>).
function Get-UploaderRows {
    $now = ""
    try {
        $gs = Join-Path $env:USERPROFILE ".gemini\antigravity\bin\gsheets.cmd"
        if (Test-Path $gs) { $now = ([string](& $gs readonly read 1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94 "'Automation Control'!B3" 2>$null | Select-Object -First 1)).Trim() }
    } catch { $now = "" }   # buttons still work without the tick
    $b = @(
        @("Antigravity", "ag", "Antigravity"),
        @("Claude desktop", "cd", "Claude desktop"),
        @("Antigravity, then Claude backup", "bo", "Both (Claude as backup)"),
        @("Cloud only (no upload)", "co", "Cloud only (no upload)")
    ) | ForEach-Object { @{ text = $(if ($_[0] -eq $now) { "$(E 0x2705) " } else { "" }) + $_[2]; callback_data = "up:" + $_[1] } }
    return ,@(@($b[0], $b[1]), @($b[2], $b[3]))
}

try {
    $cfg = Get-TgConfig
    if (-not $cfg.chat_id) { throw "chat_id not set - run Telegram_Setup.ps1 first." }
    $tp = $cfg.topics.PSObject.Properties[$Topic]
    if (-not $tp) { throw "Unknown topic '$Topic' (not in telegram.json)." }
    if (-not $tp.Value.thread_id) { throw "Topic '$Topic' has no thread_id - run Telegram_Setup.ps1 first." }

    # ---- Final Listing ID gate for completion cards ----
    if ($Kind -eq "Completion") {
        $stamp = Join-Path $PSScriptRoot "logs\listing_gate_pass.txt"
        $fresh = $false
        if (Test-Path $stamp) {
            $when = [DateTime]::Parse((Get-Content $stamp -Raw).Trim(), $null, [System.Globalization.DateTimeStyles]::RoundtripKind)
            $fresh = ([DateTime]::UtcNow - $when.ToUniversalTime()).TotalMinutes -le 15
        }
        if (-not $fresh) {
            $gateOut = & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "Verify_Listing_IDs.ps1") -Fix
            $gateCode = $LASTEXITCODE
            $gateOut | Where-Object { $_ -notmatch '^\s+OK ' } | ForEach-Object { Write-Output $_ }
            if ($gateCode -ne 0) { Write-Output "TELEGRAM NOT SENT: Listing ID check failed (exit $gateCode)."; exit 1 }
        }
    }

    switch ($Kind) {
        "AuthAlert" {
            $title = "$(E 0x1F6A8) URGENT AUTHORIZATION REQUIRED"
            if (-not $Text -or -not $Text.Trim()) { $Text = "Login required for V-Tools`n1. Click *Continue with Google* in the browser`n2. Tap *Done* below once signed in" }
            $buttons = ,@(@{ text = "$(E 0x1F511) Open V-Tools"; url = $vtoolsUrl }, @{ text = "$(E 0x2705) Done"; callback_data = "auth_done" })   # unary comma keeps array-of-rows in PS 5.1
        }
        "AuthRetry" {
            $title = "$(E 0x26A0)$(E 0xFE0F) SIGN-IN NOT VERIFIED YET"
            if (-not $Text -or -not $Text.Trim()) { $Text = "Checked V-Tools — sign-in is *not complete* yet.`nPlease check again, click *Continue with Google*, then tap *Done*." }
            $buttons = ,@(@{ text = "$(E 0x1F511) Open V-Tools"; url = $vtoolsUrl }, @{ text = "$(E 0x2705) Done"; callback_data = "auth_done" })
        }
        "TimeoutAlert" {
            $title = "$(E 0x23F0) AUTHORIZATION TIMED OUT"
            if (-not $Text -or -not $Text.Trim()) { $Text = "Sign in at *V-Tools*, then reply *continue* to the automation." }
            $buttons = ,@(@{ text = "$(E 0x1F511) Open V-Tools"; url = $vtoolsUrl })   # unary comma keeps array-of-rows in PS 5.1
        }
        default {
            if (-not $Text -or -not $Text.Trim()) { throw "No message text or valid MessageFile provided." }
            $title = switch ($Kind) { "Completion" { "$(E 0x1F4CB) Adilabad Test Update" } "Digest" { "" } default { "" } }
            $buttons = ,@(@{ text = "$(E 0x1F4CA) Test Planner"; url = $plannerUrl }, @{ text = "$(E 0x1F680) V-Tools"; url = $vtoolsUrl })
        }
    }

    if ($Kind -in @("AuthAlert", "AuthRetry")) {
        $buttons += Get-UploaderRows
        $Text = $Text.Trim() + "`n`n*Who should upload the tests?* Tap a name to change it."
    }

    $body = ConvertTo-TgHtml $Text.Trim()
    if ($title) { $body = "<b>$title</b>`n`n$body" }
    if ($body.Length -gt 4000) { $body = $body.Substring(0, 4000) + "`n..." }

    $sent = Invoke-Tg $cfg "sendMessage" @{
        chat_id = $cfg.chat_id; message_thread_id = $tp.Value.thread_id; text = $body; parse_mode = "HTML"
        disable_web_page_preview = $true; reply_markup = @{ inline_keyboard = $buttons }
    }
    Add-TgSentLog $cfg.chat_id $sent.message_id $Topic
    Write-Output "Sent Telegram message $($sent.message_id) to topic $Topic"
    exit 0
} catch {
    Write-Output "TELEGRAM ERROR: $($_.Exception.Message)"
    exit 2
}
