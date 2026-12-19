<#
Telegram_Cleanup.ps1 - 30-day retention for messages the bot sent (backup to the
group's own auto-delete timer, which should be set to 1 month).
Deletes every message in sent_messages.csv older than retention_days.
Telegram may refuse to delete old messages ("message can't be deleted"); those are
reported and dropped from the list so they are not retried forever.
#>
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\Telegram_Common.ps1"

try {
    $cfg = Get-TgConfig
    if (-not (Test-Path $script:TgSentLog)) { Write-Output "CLEANUP: nothing sent yet."; exit 0 }
    $days = if ($cfg.retention_days) { [int]$cfg.retention_days } else { 30 }
    $cutoff = [DateTime]::UtcNow.AddDays(-$days)
    $rows = @(Import-Csv $script:TgSentLog)
    $keep = New-Object System.Collections.ArrayList
    $deleted = 0; $refused = 0
    foreach ($r in $rows) {
        $when = [DateTime]::Parse($r.sent_utc, $null, [System.Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime()
        if ($when -gt $cutoff) { [void]$keep.Add($r); continue }
        try { Invoke-Tg $cfg "deleteMessage" @{ chat_id = $r.chat_id; message_id = [long]$r.message_id } | Out-Null; $deleted++ }
        catch {
            if ($_.Exception.Message -match "not found|can't be deleted|MESSAGE_ID_INVALID") { $refused++ }
            else { [void]$keep.Add($r); Write-Output "WARN: $($_.Exception.Message)" }
        }
    }
    $lines = @("chat_id,message_id,topic,sent_utc") + @($keep | ForEach-Object { "{0},{1},{2},{3}" -f $_.chat_id, $_.message_id, $_.topic, $_.sent_utc })
    Set-Content -Path $script:TgSentLog -Value $lines -Encoding UTF8
    Write-Output "CLEANUP: deleted $deleted, refused/already gone $refused, still tracked $($keep.Count) (older than $days days are removed)."
    exit 0
} catch {
    Write-Output "CLEANUP ERROR: $($_.Exception.Message)"
    exit 2
}
