param(
    [string]$Note
)

$ErrorActionPreference = "Stop"

# Load webhook URL from environment variable or a local gitignored .env file
function Get-EnvSetting([string]$Name) {
    $val = [Environment]::GetEnvironmentVariable($Name)
    if ($val) { return $val }
    $envFile = Join-Path $PSScriptRoot ".env"
    if (Test-Path $envFile) {
        foreach ($line in (Get-Content -Path $envFile -Encoding UTF8)) {
            if ($line -match "^\s*$([regex]::Escape($Name))\s*=\s*(.+)$") {
                return $Matches[1].Trim().Trim('"').Trim("'")
            }
        }
    }
    return $null
}

$authWebhook = Get-EnvSetting "ADILABAD_AUTH_WEBHOOK"
if (-not $authWebhook) {
    throw "ADILABAD_AUTH_WEBHOOK is not set. Set `$env:ADILABAD_AUTH_WEBHOOK or add it to a local gitignored .env file."
}

$sheetUrl = Get-EnvSetting "ATTENDANCE_SHEET_URL"
if (-not $sheetUrl) {
    $sheetUrl = "https://docs.google.com/spreadsheets/d/1neZL9mKJoH04SSMfdpK5ExYWMR2pZNV8H-8WlX0gzrU/edit?gid=1391994392#gid=1391994392"
}

$todayStr = (Get-Date).ToString("dd-MMM-yyyy")
$cardTitle = "📋 Daily Study Hour Attendance Reminder"
$bodyText = "Time to take and update *Study Hour Attendance* for Adilabad (*$todayStr*).`nCheck today's column across all 6 Adilabad batches."
if ($Note -and $Note.Trim()) {
    $bodyText = "$bodyText`n$($Note.Trim())"
}

$htmlBody = ($bodyText -replace '&', '&amp;' -replace '<', '&lt;' -replace '>', '&gt;') -replace "`r?`n", "<br>"
$htmlBody = $htmlBody -replace '\*([^*\r\n]+)\*', '<b>$1</b>'

$payloadObj = @{
    text = "$cardTitle`n$bodyText`n$sheetUrl"
    cardsV2 = @(
        @{
            cardId = ("attendance-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
            card = @{
                header = @{ title = $cardTitle }
                sections = @(
                    @{
                        widgets = @(
                            @{ textParagraph = @{ text = $htmlBody } },
                            @{
                                buttonList = @{
                                    buttons = @(
                                        @{
                                            text = "📊 Open Study Hour Attendance"
                                            onClick = @{ openLink = @{ url = $sheetUrl } }
                                        }
                                    )
                                }
                            }
                        )
                    }
                )
            }
        }
    )
}

$payload = $payloadObj | ConvertTo-Json -Depth 12
$bytes   = [System.Text.Encoding]::UTF8.GetBytes($payload)
$resp    = Invoke-RestMethod -Uri $authWebhook -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes
Write-Output ("Sent Google Chat attendance reminder: " + $resp.name)
