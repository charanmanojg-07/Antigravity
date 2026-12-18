param(
    [string]$MessageFile,
    [string]$Text,
    [string]$WebhookUrl
)

$ErrorActionPreference = "Stop"

if (-not $WebhookUrl) {
    $WebhookUrl = $env:ADILABAD_CHAT_WEBHOOK
}
if (-not $WebhookUrl) {
    $envCandidates = @(
        (Join-Path $PSScriptRoot ".env"),
        (Join-Path (Split-Path -Parent $PSScriptRoot) ".env")
    )
    foreach ($envFile in $envCandidates) {
        if (Test-Path $envFile) {
            foreach ($line in (Get-Content -Path $envFile -Encoding UTF8)) {
                if ($line -match '^\s*ADILABAD_CHAT_WEBHOOK\s*=\s*(.+)$') {
                    $WebhookUrl = $Matches[1].Trim().Trim('"').Trim("'")
                    break
                }
            }
        }
        if ($WebhookUrl) { break }
    }
}
if (-not $WebhookUrl) {
    throw "ADILABAD_CHAT_WEBHOOK is not set. Set `$env:ADILABAD_CHAT_WEBHOOK or add it to a local gitignored .env file."
}

if ($MessageFile -and (Test-Path $MessageFile)) {
    $Text = Get-Content -Path $MessageFile -Raw -Encoding UTF8
}

if (-not $Text -or -not $Text.Trim()) {
    throw "No message text or valid MessageFile provided."
}

# Google Chat webhook messages have a 4096-char limit per message; truncate cleanly if needed.
if ($Text.Length -gt 3900) {
    $Text = $Text.Substring(0, 3900) + "`n... (truncated; see schedule_check_latest.md)"
}

$payload = @{ text = $Text } | ConvertTo-Json -Depth 3
$bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
$resp = Invoke-RestMethod -Uri $WebhookUrl -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes
Write-Output ("Sent Google Chat message: " + $resp.name)
