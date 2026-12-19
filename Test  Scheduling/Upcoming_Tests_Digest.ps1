<#
Upcoming_Tests_Digest.ps1 - "tests in the next 7 days" digest for the Telegram
Test Notification & Scheduling topic. Run at every 10:00 and 18:00 run.

Source: Test DUMP 2026 (tests) + Test Log (status). Times shown are the times the test
will actually run, after the v4.5 start-time parsing and Adilabad Rules A, B and D.
  OK      = Test Log Scheduled? = Yes with a valid Listing ID
  PENDING = not scheduled yet
  CHECK   = needs attention (unreadable time cell, Scheduled? = Yes but no Listing ID,
            or not scheduled and no Test ID in the Test Link)
Writes upcoming_tests_latest.md; with -Send posts it to Telegram (only when there is at
least one test in the window - nothing is sent for an empty week).
#>
param(
    [int]$Days = 7,
    [switch]$Send,
    [string]$OutFile = "D:\Vedantu work flow\Test  Scheduling\upcoming_tests_latest.md"
)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\Telegram_Common.ps1"

$SheetId = "1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94"
$Standalone = "C:\Users\Charanmanoj_VMDRE341\.gemini\antigravity\plugin_data\gsheets\bin\gsheets-999922155.exe"
$PathCmd = Get-Command gsheets -ErrorAction SilentlyContinue
$Gsheets = if (Test-Path $Standalone) { $Standalone } elseif ($PathCmd) { $PathCmd.Source } else { $null }
$Inv = [System.Globalization.CultureInfo]::InvariantCulture

$OK = E 0x2705; $PEND = E 0x23F3; $WARN = (E 0x26A0) + [char]0xFE0F; $CAL = E 0x1F4C5; $DOT = [char]0x00B7; $DASH = [char]0x2014

function Get-IstNow {
    $tz = [System.TimeZoneInfo]::FindSystemTimeZoneById("India Standard Time")
    return [System.TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, $tz)
}
function Short-Class { param([string]$Name) return ($Name -replace '-WD-Adilabad-\(\d+-\d+\)', '') }
function Fmt { param([int]$Minutes) return ("{0:00}:{1:00}" -f [math]::Floor($Minutes / 60), ($Minutes % 60)) }

try {
    if (-not $Gsheets) { throw "gsheets executable not found." }
    $now = Get-IstNow; $today = $now.Date; $until = $today.AddDays($Days)

    # ---- Test DUMP 2026 ----
    $tmp = Join-Path $env:TEMP ("dump_digest_" + [guid]::NewGuid().ToString("N").Substring(0, 8) + ".csv")
    & $Gsheets readonly export $SheetId $tmp --format csv --sheet "Test DUMP 2026" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "gsheets export of Test DUMP 2026 failed (exit $LASTEXITCODE)." }
    $rows = Get-Content $tmp -Encoding UTF8 | ConvertFrom-Csv -Header (1..60 | ForEach-Object { "c$_" })
    Remove-Item $tmp -ErrorAction SilentlyContinue

    # ---- Test Log ----
    $logRaw = (& $Gsheets readonly read $SheetId "'Test Log'!A1:I1000" --json) -join "`n"
    if ($LASTEXITCODE -ne 0) { throw "gsheets read of Test Log failed (exit $LASTEXITCODE)." }
    $parsed = $logRaw | ConvertFrom-Json   # PS 5.1 emits the whole array as ONE object; assign first, then wrap
    $log = @($parsed)
    $status = @{}
    for ($i = 1; $i -lt $log.Count; $i++) {
        $r = @($log[$i]); if ($r.Count -lt 8) { continue }
        $key = ("{0}|{1}|{2}" -f ([string]$r[2]).Trim(), ([string]$r[4]).Trim().ToLower(), ([string]$r[1]).Trim())
        $status[$key] = [pscustomobject]@{ Sched = ([string]$r[7]).Trim(); Listing = if ($r.Count -gt 6) { ([string]$r[6]).Trim().ToLower() } else { "" } }
    }

    # ---- build entries in DUMP order ----
    $entries = New-Object System.Collections.ArrayList
    foreach ($r in $rows) {
        $name = ([string]$r.c8).Trim(); if (-not $name) { continue }
        $d = [DateTime]::MinValue
        if (-not [DateTime]::TryParseExact(([string]$r.c11).Trim(), "dd-MMM-yyyy", $Inv, [System.Globalization.DateTimeStyles]::None, [ref]$d)) { continue }
        if ($d -lt $today -or $d -gt $until) { continue }
        $timeRaw = ([string]$r.c13).Trim()
        $notes = New-Object System.Collections.ArrayList; $check = $false
        $startText = ($timeRaw -split ' - ')[0].Trim()
        $m = [regex]::Match($startText, '^(\d{1,2}):(\d{2})\s*(AM|PM)$', 'IgnoreCase')
        if ($m.Success) {
            $h = [int]$m.Groups[1].Value % 12; if ($m.Groups[3].Value -match '(?i)PM') { $h += 12 }
            $mins = $h * 60 + [int]$m.Groups[2].Value
        } else {
            $mins = 9 * 60; $check = $true; [void]$notes.Add("time cell '$timeRaw' unreadable, treated as 09:00 - fix the sheet")
        }
        $orig = $mins
        $curr = ([string]$r.c5).Trim()
        if ($name -match '(?i)eklavya' -and $curr -match '(?i)neet' -and $mins -ge 12 * 60 -and $mins -lt 17 * 60) { $mins = 9 * 60; [void]$notes.Add("moved from $(Fmt $orig), Rule D") }
        if ($mins -eq 18 * 60) { $mins = 19 * 60; [void]$notes.Add("moved from 18:00, Rule B") }
        $link = ([string]$r.c28).Trim() -replace '[?#].*$', '' -replace '/+$', ''
        $testId = if ($link.Length -ge 24) { $link.Substring($link.Length - 24).ToLower() } else { "" }
        [void]$entries.Add([pscustomobject]@{
            Date = $d; ClassId = ([string]$r.c4).Trim(); Class = Short-Class ([string]$r.c3).Trim(); Name = $name
            Mins = $mins; Notes = $notes; Check = $check; TestIdOk = ($testId -match '^[0-9a-f]{24}$')
        })
    }
    # Rule A: same classroom + same date, a second 09:00 test moves to 14:00 (DUMP order)
    foreach ($g in ($entries | Group-Object { "$($_.ClassId)|$($_.Date.ToString('yyyyMMdd'))" })) {
        $seen9 = $false
        foreach ($e in $g.Group) {
            if ($e.Mins -ne 9 * 60) { continue }
            if ($seen9) { $e.Mins = 14 * 60; [void]$e.Notes.Add("moved to 14:00, same-time clash") } else { $seen9 = $true }
        }
    }

    # ---- status ----
    $nOk = 0; $nPend = 0; $nChk = 0
    foreach ($e in $entries) {
        $key = "{0}|{1}|{2}" -f $e.ClassId, $e.Name.ToLower(), $e.Date.ToString("dd-MMM-yyyy", $Inv)
        $s = $status[$key]
        if ($s -and $s.Sched -eq "Yes" -and $s.Listing -match '^[0-9a-f]{24}$') { $icon = $OK }
        elseif ($s -and $s.Sched -eq "Yes") { $icon = $WARN; $e.Check = $true; [void]$e.Notes.Add("Scheduled but Listing ID missing in Test Log") }
        else {
            $icon = $PEND
            if (-not $e.TestIdOk) { $e.Check = $true; [void]$e.Notes.Add("no Test ID in Test Link yet") }
        }
        if ($e.Check -and $icon -ne $OK) { $icon = $WARN }
        $e | Add-Member -NotePropertyName Icon -NotePropertyValue $icon
        if ($icon -eq $OK) { $nOk++ } elseif ($icon -eq $PEND) { $nPend++ } else { $nChk++ }
        if ($e.Check -and $icon -eq $OK) { $nChk++ }
    }

    # ---- message ----
    $sb = New-Object System.Text.StringBuilder
    if ($entries.Count -eq 0) {
        [void]$sb.AppendLine("$CAL *Upcoming tests $DASH next $Days days*")
        [void]$sb.AppendLine("No tests in Test DUMP 2026 between $($today.ToString('dd-MMM')) and $($until.ToString('dd-MMM')).")
    } else {
        [void]$sb.AppendLine("$CAL *Upcoming tests $DASH next $Days days*")
        [void]$sb.AppendLine("_as of $($now.ToString('ddd dd-MMM HH:mm', $Inv)) IST_")
        foreach ($day in ($entries | Sort-Object Date | Group-Object { $_.Date.ToString("yyyyMMdd") })) {
            $first = $day.Group[0].Date
            [void]$sb.AppendLine("")
            [void]$sb.AppendLine("*$($first.ToString('ddd dd-MMM', $Inv))*")
            foreach ($e in ($day.Group | Sort-Object Mins, Class)) {
                $line = "$($e.Icon) $($e.Name) $DOT $($e.Class) $DOT $(Fmt $e.Mins)"
                if ($e.Notes.Count -gt 0) { $line += " ($($e.Notes -join '; '))" }
                [void]$sb.AppendLine($line)
            }
        }
        [void]$sb.AppendLine("")
        [void]$sb.AppendLine("$OK $nOk scheduled $DOT $PEND $nPend pending $DOT $WARN $nChk to check")
    }
    $text = $sb.ToString().Trim()
    [System.IO.File]::WriteAllText($OutFile, $text, (New-Object System.Text.UTF8Encoding($false)))
    Write-Output $text

    if ($Send) {
        if ($entries.Count -eq 0) { Write-Output "DIGEST: no tests in the next $Days days - nothing sent."; exit 0 }
        & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "notify_telegram.ps1") -Topic TestScheduling -Kind Digest -MessageFile $OutFile
        exit $LASTEXITCODE
    }
    exit 0
} catch {
    Write-Output "DIGEST ERROR: $($_.Exception.Message)"
    exit 2
}
