# Telegram_Common.ps1 - shared helpers for the Adilabad Telegram notifications.
# Dot-source it:  . "$PSScriptRoot\Telegram_Common.ps1"
# The bot token lives ONLY in the local config file (never in git):
#   C:\Users\Charanmanoj_VMDRE341\.gemini\config\telegram\telegram.json
# Override with $env:ADILABAD_TELEGRAM_CONFIG.
# ASCII only on purpose (Windows PowerShell 5.1 reads BOM-less scripts as ANSI).

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$script:TgConfigPath = if ($env:ADILABAD_TELEGRAM_CONFIG) { $env:ADILABAD_TELEGRAM_CONFIG } else { "C:\Users\Charanmanoj_VMDRE341\.gemini\config\telegram\telegram.json" }
$script:TgSentLog = Join-Path (Split-Path $script:TgConfigPath -Parent) "sent_messages.csv"

function E { param([int]$Code) return [char]::ConvertFromUtf32($Code) }   # emoji helper

function Get-TgConfig {
    if (-not (Test-Path $script:TgConfigPath)) { throw "Telegram config not found: $($script:TgConfigPath)" }
    $cfg = [System.IO.File]::ReadAllText($script:TgConfigPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
    if (-not $cfg.bot_token -or $cfg.bot_token -like "PASTE_*") { throw "Bot token not set. Open $($script:TgConfigPath) and paste the token into bot_token." }
    return $cfg
}

function Save-TgConfig {
    param($Cfg)
    $json = ConvertTo-Json -InputObject $Cfg -Depth 8
    [System.IO.File]::WriteAllText($script:TgConfigPath, $json, (New-Object System.Text.UTF8Encoding($false)))
}

function Invoke-Tg {
    param($Cfg, [string]$Method, [hashtable]$Body = @{})
    $uri = "https://api.telegram.org/bot$($Cfg.bot_token)/$Method"
    $json = ConvertTo-Json -InputObject $Body -Depth 10 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    try {
        $r = Invoke-RestMethod -Uri $uri -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes
    } catch {
        $msg = if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $_.ErrorDetails.Message } else { $_.Exception.Message }
        throw ("Telegram $Method failed: " + ([string]$msg).Replace([string]$Cfg.bot_token, "***"))
    }
    if (-not $r.ok) { throw "Telegram $Method returned ok=false: $($r.description)" }
    return $r.result
}

function Add-TgSentLog {
    param([string]$ChatId, [long]$MessageId, [string]$Topic)
    if (-not (Test-Path $script:TgSentLog)) { Set-Content -Path $script:TgSentLog -Value "chat_id,message_id,topic,sent_utc" -Encoding UTF8 }
    Add-Content -Path $script:TgSentLog -Value ("{0},{1},{2},{3}" -f $ChatId, $MessageId, $Topic, [DateTime]::UtcNow.ToString("o")) -Encoding UTF8
}

function ConvertTo-TgHtml {
    # Escape HTML, then turn *bold* into <b>bold</b> and _italic_ into <i>italic</i>.
    param([string]$Text)
    $t = $Text -replace '&', '&amp;' -replace '<', '&lt;' -replace '>', '&gt;'
    $t = [regex]::Replace($t, '\*([^*\r\n]+)\*', '<b>$1</b>')
    $t = [regex]::Replace($t, '(?<![A-Za-z0-9])_([^_\r\n]+)_(?![A-Za-z0-9])', '<i>$1</i>')
    return $t
}
