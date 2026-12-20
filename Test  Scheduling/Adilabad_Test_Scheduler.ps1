<#
.SYNOPSIS
    Native Windows automation for Adilabad Test Planner Check & Schedule.
    - Reads Test DUMP 2026 + Test Log + VLC_Classroom_* tabs.
    - Prunes Test Log rows older than 30 days automatically.
    - Updates Test Log rows for 1-3 day upcoming exams.
    - Morning mode (10:00 AM): Check-only (no CSV export, no scheduling, no chat message).
    - Evening mode (6:00 PM): Runs CSV export + concise Google Chat report ONLY if an exam exists within the next 2 days;
      otherwise runs check-only just like Morning mode.
#>
param(
    [ValidateSet("Morning", "Evening")]
    [string]$Mode = "Morning",
    [switch]$BrowserScheduled,
    [switch]$SkipWebhook
)

$ErrorActionPreference = "Stop"

$WorkDir = "D:\Vedantu work flow\Test  Scheduling"
$LogDir = Join-Path $WorkDir "logs"
$LogFile = Join-Path $LogDir "scheduler.log"
$TempDir = Join-Path $env:TEMP "AdilabadTestCheckCache"
$SpreadsheetId = "1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94"
$WebhookUrl = $env:ADILABAD_CHAT_WEBHOOK; if (-not $WebhookUrl -and (Test-Path (Join-Path $PSScriptRoot ".env"))) { foreach ($ln in (Get-Content (Join-Path $PSScriptRoot ".env") -Encoding UTF8)) { if ($ln -match "^\s*ADILABAD_CHAT_WEBHOOK\s*=\s*(.+)$") { $WebhookUrl = $Matches[1].Trim().Trim('"').Trim("'"); break } } }

# Prefer Antigravity PATH gsheets when available; fall back to standalone binary for Windows Task Scheduler.
$StandaloneGsheets = "C:\Users\Charanmanoj_VMDRE341\.gemini\antigravity\plugin_data\gsheets\bin\gsheets-999922155.exe"
$PathGsheets = Get-Command gsheets -ErrorAction SilentlyContinue
if ($PathGsheets) {
    $GsheetsExe = $PathGsheets.Source
} elseif (Test-Path $StandaloneGsheets) {
    $GsheetsExe = $StandaloneGsheets
} else {
    throw "gsheets executable not found."
}

New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null

function Write-Log {
    param([string]$Message)
    $ts = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    Add-Content -Path $LogFile -Value "[$ts] [$Mode] $Message" -Encoding UTF8
}

function Invoke-Gsheets {
    param([string[]]$Arguments)
    # Google allows a limited number of reads per minute: on a quota (429) or server (5xx) error,
    # wait and try again (3 tries) instead of failing the whole run.
    for ($try = 1; $try -le 3; $try++) {
        $output = & $GsheetsExe @Arguments 2>&1
        if ($LASTEXITCODE -eq 0) { return $output }
        $errText = ($output | Out-String).Trim()
        if ($try -lt 3 -and $errText -match 'Error 429|Quota exceeded|RESOURCE_EXHAUSTED|Error 50[0234]|backendError') {
            Write-Log "gsheets busy (try $try of 3), waiting $(30 * $try) s: $(($errText -split "`n")[0])"
            Start-Sleep -Seconds (30 * $try)
            continue
        }
        throw "gsheets failed (exit $LASTEXITCODE): $errText"
    }
}

function Extract-TestId {
    param([string]$TestLink)
    if ([string]::IsNullOrWhiteSpace($TestLink)) { return "" }
    if ($TestLink -match '([0-9a-f]{24})(?:[/?#]|$)') {
        return $Matches[1]
    }
    return ""
}

function Parse-AnyDate {
    param([string]$DateStr)
    if ([string]::IsNullOrWhiteSpace($DateStr)) { return $null }
    $formats = @("yyyy-MM-dd", "dd-MMM-yyyy", "d-MMM-yyyy", "dd/MM/yyyy", "dd-MM-yyyy")
    foreach ($fmt in $formats) {
        try {
            return [datetime]::ParseExact($DateStr.Trim(), $fmt, [System.Globalization.CultureInfo]::InvariantCulture)
        } catch {}
    }
    return $null
}

Write-Log "Starting run using $GsheetsExe"

try {
    $istZone = [System.TimeZoneInfo]::FindSystemTimeZoneById("India Standard Time")
    $nowIst = [System.TimeZoneInfo]::ConvertTimeFromUtc((Get-Date).ToUniversalTime(), $istZone)
    $todayIst = $nowIst.Date
    $todayIso = $todayIst.ToString("yyyy-MM-dd")

    # 1. List existing sheets
    $sheetsRaw = Invoke-Gsheets -Arguments @("readonly", "list-sheets", $SpreadsheetId, "--json")
    $sheets = ($sheetsRaw | Out-String) | ConvertFrom-Json
    $vlcTabs = @($sheets | Where-Object { $_.title -like "VLC_Classroom_*" })
    $hasTestLog = @($sheets | Where-Object { $_.title -eq "Test Log" }).Count -gt 0

    # 2. Export Test DUMP 2026 into temp cache
    $dumpCsv = Join-Path $TempDir "test_dump_2026_latest.csv"
    [void](Invoke-Gsheets -Arguments @("readonly", "export", $SpreadsheetId, $dumpCsv, "--format", "csv", "--sheet", "Test DUMP 2026"))
    $rows = Import-Csv -Path $dumpCsv -Encoding UTF8

    # 3. Read Test Log (if present) and prune rows older than 30 days
    $logHeaders = @("Logged Date", "Exam Date", "Classroom ID", "Classroom Name", "Test Name", "Test ID", "Listing ID", "Scheduled?", "Remarks / Status")
    $logEntries = New-Object System.Collections.Generic.List[object]
    $prunedCount = 0

    if ($hasTestLog) {
        $logRawJson = (Invoke-Gsheets -Arguments @("readonly", "read", $SpreadsheetId, "'Test Log'!A1:I1000", "--json")) | Out-String
        $logMatrix = $logRawJson | ConvertFrom-Json
        if ($logMatrix.Count -gt 1) {
            for ($i = 1; $i -lt $logMatrix.Count; $i++) {
                $r = @($logMatrix[$i])
                while ($r.Count -lt 9) { $r += "" }
                $loggedDt = Parse-AnyDate $r[0]
                $examDt = Parse-AnyDate $r[1]
                $refDt = if ($examDt) { $examDt } else { $loggedDt }
                if ($refDt -and (($todayIst - $refDt.Date).Days -gt 30)) {
                    $prunedCount++
                    continue
                }
                $logEntries.Add([PSCustomObject]@{
                    LoggedDate    = [string]$r[0]
                    ExamDate      = [string]$r[1]
                    ClassroomId   = [string]$r[2]
                    ClassroomName = [string]$r[3]
                    TestName      = [string]$r[4]
                    TestId        = [string]$r[5]
                    ListingId     = [string]$r[6]
                    Scheduled     = [string]$r[7]
                    Remarks       = [string]$r[8]
                })
            }
        }
    }

    # 4. Analyze 1-3 days ahead; gate Evening scheduling/CSV export strictly on 1-2 days ahead
    $analyzedExams = @()
    foreach ($r in $rows) {
        $dt = Parse-AnyDate $r.'Test Date'
        if (-not $dt) { continue }
        $daysAhead = ($dt.Date - $todayIst).Days
        if ($daysAhead -ge 1 -and $daysAhead -le 3) {
            $analyzedExams += [PSCustomObject]@{
                ExamDate       = $dt.Date
                ExamDateLabel  = $dt.ToString("dd-MMM-yyyy", [System.Globalization.CultureInfo]::InvariantCulture)
                ExamDateTab    = $dt.ToString("dd-MM-yyyy", [System.Globalization.CultureInfo]::InvariantCulture)
                DaysAhead      = $daysAhead
                ClassroomName  = $r.'Classroom Name'
                ClassroomId    = $r.'Classroom ID'
                TestName       = $r.'Test Name'
                TestId         = (Extract-TestId $r.'Test Link')
                ListingId      = [string]$r.'Listing ID'
                ScheduleStatus = $r.'Schedule Status in System'
            }
        }
    }

    $examsWithin2Days = @($analyzedExams | Where-Object { $_.DaysAhead -ge 1 -and $_.DaysAhead -le 2 })

    # 5. Cross-verify against VLC_Classroom_* tabs in temp cache
    $tabCache = @{}
    foreach ($ex in $analyzedExams) {
        $matchingTab = $vlcTabs | Where-Object { $_.title -like "VLC_Classroom_$($ex.ExamDateTab)*" } | Select-Object -Last 1
        if ($matchingTab -and -not $tabCache.ContainsKey($matchingTab.title)) {
            $tempTabCsv = Join-Path $TempDir "$($matchingTab.title).csv"
            [void](Invoke-Gsheets -Arguments @("readonly", "export", $SpreadsheetId, $tempTabCsv, "--format", "csv", "--sheet", $matchingTab.title))
            $tabRows = Import-Csv -Path $tempTabCsv -Encoding UTF8 | Where-Object { $_.'Classroom Ids*' -match '^[0-9a-f]{24}' }
            $tabCache[$matchingTab.title] = $tabRows
        }
    }

    # 6. Merge/upsert analyzed exams with Test Log
    foreach ($ex in $analyzedExams) {
        $matchingTab = $vlcTabs | Where-Object { $_.title -like "VLC_Classroom_$($ex.ExamDateTab)*" } | Select-Object -Last 1
        $tabHit = $null
        if ($matchingTab -and $tabCache.ContainsKey($matchingTab.title)) {
            $tabHit = $tabCache[$matchingTab.title] | Where-Object {
                $_.'Classroom Ids*' -eq $ex.ClassroomId -and $_.'Test Title*' -eq $ex.TestName
            } | Select-Object -First 1
        }

        $effectiveListingId = if ($tabHit -and $tabHit.'Listing ID') { [string]$tabHit.'Listing ID' } else { $ex.ListingId }
        $hasValidListingId = $effectiveListingId -match '^[0-9a-f]{24}$'
        $listingChangedFromDump = ($tabHit -and $tabHit.'Listing ID' -and ($tabHit.'Listing ID' -ne $ex.ListingId))
        $existingLog = $logEntries | Where-Object {
            $_.ExamDate -eq $ex.ExamDateLabel -and $_.ClassroomId -eq $ex.ClassroomId -and $_.TestName -eq $ex.TestName
        } | Select-Object -First 1

        $scheduledVal = "No"
        $remarkVal = ""
        if ($existingLog -and $existingLog.Scheduled -eq "Yes") {
            # Already confirmed in Test Log
            $scheduledVal = "Yes"
            $remarkVal = $existingLog.Remarks
        } elseif (-not $ex.TestId) {
            $scheduledVal = "No"
            $remarkVal = "Test ID missing in Test DUMP 2026; pending schedule once Test ID is added"
        } elseif ($tabHit -and $hasValidListingId -and (($ex.ScheduleStatus -ne "Not Scheduled") -or $listingChangedFromDump)) {
            # Fresh Listing ID written back by Vedantu Tools or not flagged as Not Scheduled placeholder
            $scheduledVal = "Yes"
            $remarkVal = "Scheduled and confirmed (Listing ID $effectiveListingId)"
        } elseif ($tabHit -and $hasValidListingId) {
            # Pre-existing placeholder Listing ID while Test DUMP 2026 still says Not Scheduled; needs V-Tools Test Linked=Yes verification
            $scheduledVal = "No"
            $remarkVal = "Placeholder Listing ID ($effectiveListingId); verify Test Linked=Yes in V-Tools"
        } elseif ($tabHit) {
            $scheduledVal = "No"
            $remarkVal = "CSV tab exists ($($matchingTab.title)) without Listing ID; upload & verify in V-Tools"
        } else {
            $scheduledVal = "No"
            $remarkVal = "Not yet generated in VLC CSV tab ($($ex.ExamDateLabel))"
        }

        if ($existingLog) {
            $existingLog.LoggedDate = $todayIso
            if ($ex.TestId) { $existingLog.TestId = $ex.TestId }
            if ($effectiveListingId) { $existingLog.ListingId = $effectiveListingId }
            $existingLog.Scheduled = $scheduledVal
            $existingLog.Remarks = $remarkVal
        } else {
            $logEntries.Add([PSCustomObject]@{
                LoggedDate    = $todayIso
                ExamDate      = $ex.ExamDateLabel
                ClassroomId   = $ex.ClassroomId
                ClassroomName = $ex.ClassroomName
                TestName      = $ex.TestName
                TestId        = $ex.TestId
                ListingId     = $effectiveListingId
                Scheduled     = $scheduledVal
                Remarks       = $remarkVal
            })
        }
    }

    # 7. Persist cleaned + updated Test Log back to Google Sheet
    if ($hasTestLog) {
        $batchData = @()
        $batchData += ,@($logHeaders)
        foreach ($entry in $logEntries) {
            $batchData += ,@([string]$entry.LoggedDate, [string]$entry.ExamDate, [string]$entry.ClassroomId, [string]$entry.ClassroomName, [string]$entry.TestName, [string]$entry.TestId, [string]$entry.ListingId, [string]$entry.Scheduled, [string]$entry.Remarks)
        }
        $batchOps = @(
            @{ op = "clear"; range = "'Test Log'!A1:I1000" },
            @{ op = "write"; range = "'Test Log'!A1"; data = $batchData }
        )
        $batchFile = Join-Path $TempDir "test_log_update.json"
        $batchJson = $batchOps | ConvertTo-Json -Depth 5
        [System.IO.File]::WriteAllText($batchFile, $batchJson, (New-Object System.Text.UTF8Encoding($false)))
        [void](Invoke-Gsheets -Arguments @("mutate", "batch", $SpreadsheetId, "-f", $batchFile))
        Write-Log "Test Log updated (rows: $($logEntries.Count), pruned >30d: $prunedCount)."
    }

    # 7b. 30-Day Rolling Storage Cleanup (delete >30d VLC_Classroom_* tabs, local CSVs, temp files, and log lines)
    $deletedTabs = 0
    foreach ($tab in $vlcTabs) {
        if ($tab.title -match '^VLC_Classroom_\d{2}-\d{2}-\d{4}_to_(\d{2}-\d{2}-\d{4})_\d{2}-\d{2}-\d{4}$') {
            $tabEndDt = Parse-AnyDate $Matches[1]
            if ($tabEndDt -and (($todayIst - $tabEndDt.Date).Days -gt 30)) {
                [void](Invoke-Gsheets -Arguments @("mutate", "delete-sheet", $SpreadsheetId, "--sheet-id", [string]$tab.id))
                $deletedTabs++
                Write-Log "Deleted old sheet tab (>30d): $($tab.title)"
            }
        }
    }

    $deletedCsvs = 0
    foreach ($csvDir in @($WorkDir, "d:\Test Scheduling Adilabad")) {
        if (-not (Test-Path $csvDir)) { continue }
        Get-ChildItem -Path $csvDir -Filter "VLC_Classroom_*.csv" -File -ErrorAction SilentlyContinue | ForEach-Object {
            $csvDt = $null
            if ($_.Name -match '^VLC_Classroom_\d{2}-\d{2}-\d{4}_to_(\d{2}-\d{2}-\d{4})_\d{2}-\d{2}-\d{4}\.csv$') {
                $csvDt = Parse-AnyDate $Matches[1]
            }
            if (-not $csvDt) { $csvDt = $_.LastWriteTime.Date }
            if (($todayIst - $csvDt.Date).Days -gt 30) {
                Remove-Item -Path $_.FullName -Force -ErrorAction SilentlyContinue
                $deletedCsvs++
                Write-Log "Deleted old CSV (>30d): $($_.FullName)"
            }
        }
    }

    Get-ChildItem -Path $TempDir -File -ErrorAction SilentlyContinue | Where-Object { ($todayIst - $_.LastWriteTime.Date).Days -gt 30 } | Remove-Item -Force -ErrorAction SilentlyContinue

    $trimmedLogLines = 0
    if (Test-Path $LogFile) {
        $keptLines = New-Object System.Collections.Generic.List[string]
        foreach ($line in (Get-Content -Path $LogFile -Encoding UTF8)) {
            if ($line -match '^\[(\d{4}-\d{2}-\d{2}) ') {
                $lineDt = Parse-AnyDate $Matches[1]
                if ($lineDt -and (($todayIst - $lineDt.Date).Days -gt 30)) {
                    $trimmedLogLines++
                    continue
                }
            }
            $keptLines.Add($line)
        }
        if ($trimmedLogLines -gt 0) {
            [System.IO.File]::WriteAllLines($LogFile, $keptLines, (New-Object System.Text.UTF8Encoding($false)))
        }
    }
    if ($deletedTabs -gt 0 -or $deletedCsvs -gt 0 -or $trimmedLogLines -gt 0) {
        Write-Log "30-day rolling cleanup complete (tabs deleted: $deletedTabs, CSVs deleted: $deletedCsvs, log lines trimmed: $trimmedLogLines)."
    } else {
        Write-Log "30-day rolling cleanup checked (nothing >30d to delete)."
    }

    function Build-ReportText {
        param([object[]]$ExamsToFormat, [string]$EmptyHeader)
        if (-not $ExamsToFormat -or $ExamsToFormat.Count -eq 0) {
            return $EmptyHeader
        }
        $lines = @()
        $groups = $ExamsToFormat | Group-Object ExamDateLabel | Sort-Object { [datetime]::ParseExact($_.Name, "dd-MMM-yyyy", [System.Globalization.CultureInfo]::InvariantCulture) }
        foreach ($grp in $groups) {
            $lines += "*Adilabad Test Planner — $($grp.Name)*"
            $idx = 1
            foreach ($ex in $grp.Group) {
                $logItem = $logEntries | Where-Object {
                    $_.ExamDate -eq $ex.ExamDateLabel -and $_.ClassroomId -eq $ex.ClassroomId -and $_.TestName -eq $ex.TestName
                } | Select-Object -First 1

                if ($logItem -and $logItem.Scheduled -eq "Yes") {
                    $statusText = "Scheduling is done"
                } elseif (-not $ex.TestId) {
                    $statusText = "Not scheduled (Remark: Test ID missing in Test DUMP 2026; will schedule tomorrow once Test ID is received)"
                } elseif ($logItem -and $logItem.Remarks) {
                    $statusText = "Not scheduled (Remark: $($logItem.Remarks))"
                } else {
                    $statusText = "Not scheduled (Remark: VLC CSV tab not yet generated for $($ex.ExamDateLabel))"
                }

                $lines += "$idx. $($ex.ClassroomName) (``$($ex.ClassroomId)``) | $($ex.ExamDateLabel) | $($ex.TestName) — $statusText"
                $idx++
            }
            $lines += ""
        }
        return ($lines -join "`n").Trim()
    }

    # 8. Check-only path: ALWAYS in Morning, AND in Evening when NO exam exists within the next 2 days
    if ($Mode -eq "Morning" -or $examsWithin2Days.Count -eq 0) {
        $checkText = Build-ReportText -ExamsToFormat $analyzedExams -EmptyHeader "*Adilabad Test Planner Check — $($todayIst.ToString('dd-MMM-yyyy'))*`nNo Adilabad examinations within the next 1-3 days."
        if ($Mode -eq "Evening") {
            $note = "Check-only (no exam within next 2 days from $($todayIst.ToString('dd-MMM-yyyy')); skipped CSV export, scheduling, and chat notification)."
            $outFile = Join-Path $WorkDir "evening_report_latest.md"
            Set-Content -Path $outFile -Value "$note`n`n$checkText" -Encoding UTF8
            Write-Log $note
        } else {
            $outFile = Join-Path $WorkDir "morning_precheck_latest.md"
            Set-Content -Path $outFile -Value $checkText -Encoding UTF8
            Write-Log "Morning check-only complete. Saved to $outFile. No CSV export, scheduling, or chat notification sent."
        }
        exit 0
    }

    # 9. Active Evening Schedule path: ONLY reached when >= 1 exam exists within the next 2 days
    $exportedTabs = @()
    foreach ($ex in $examsWithin2Days) {
        $matchingTab = $vlcTabs | Where-Object { $_.title -like "VLC_Classroom_$($ex.ExamDateTab)*" } | Select-Object -Last 1
        if ($matchingTab -and ($exportedTabs -notcontains $matchingTab.title)) {
            $destTabCsv = Join-Path $WorkDir "$($matchingTab.title).csv"
            Copy-Item -Path (Join-Path $TempDir "$($matchingTab.title).csv") -Destination $destTabCsv -Force
            $exportedTabs += $matchingTab.title
        }
    }

    $finalText = Build-ReportText -ExamsToFormat $examsWithin2Days -EmptyHeader ""
    $outFile = Join-Path $WorkDir "evening_report_latest.md"
    Set-Content -Path $outFile -Value $finalText -Encoding UTF8
    Write-Log "Evening schedule check complete (exams within 2 days: $($examsWithin2Days.Count); exported CSV tabs: $($exportedTabs -join ', ')). Saved report to $outFile."

    if ($BrowserScheduled -and -not $SkipWebhook) {
        $payload = @{ text = $finalText } | ConvertTo-Json -Depth 3
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
        $resp = Invoke-RestMethod -Uri $WebhookUrl -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes
        Write-Log "Sent Google Chat webhook message: $($resp.name)"
    } else {
        Write-Log "Skipped webhook post (analysis-only run or -SkipWebhook set)."
    }
} catch {
    $errMsg = $_.Exception.Message
    Write-Log "ERROR: $errMsg"
    # Tell Charan on Telegram (topic Test Notification & Scheduling) so a failed run is not missed.
    try {
        $alert = "*Test scheduler $Mode run failed* ($((Get-Date).ToString('dd-MMM HH:mm')))`n$(($errMsg -split "`n")[0])`nLog: Test  Scheduling\logs\scheduler.log"
        $tg = Join-Path $PSScriptRoot "notify_telegram.ps1"
        if (Test-Path $tg) { & powershell -NoProfile -ExecutionPolicy Bypass -File $tg -Kind Info -Text $alert | Out-Null; Write-Log "Sent failure alert to Telegram." }
    } catch { Write-Log "Telegram failure alert not sent: $($_.Exception.Message)" }
    throw
}
