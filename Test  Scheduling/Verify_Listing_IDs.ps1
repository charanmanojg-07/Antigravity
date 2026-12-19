<#
Verify_Listing_IDs.ps1 - final Listing ID gate for Adilabad Test Scheduling.

Run this BEFORE sending the completion card and BEFORE ending any scheduling run.
It checks, for every exam from -FromDate onwards (default: today, Asia/Kolkata):
  1. Test Log: every row with Scheduled? = Yes has a valid 24-hex Listing ID.
  2. Generated VLC_Classroom_* tabs: every data row (matched to Test Log by
     Classroom ID + Test ID) has a Test Log entry, and when that entry is
     Scheduled? = Yes, column A (Listing ID) is filled and equals the Test Log Listing ID.
  3. Local exported CSV (<tab>.csv in the working folder): Listing ID per row equals the tab.

-Fix repairs only safe copy gaps, then re-checks:
  * tab column A blank, Test Log has the ID     -> write the ID into the tab
  * Test Log Listing ID blank (Yes), tab has ID -> write the ID into Test Log column G
  * local CSV differs from the tab              -> re-export the tab over the local CSV
Mismatches between two different IDs are never auto-fixed (needs a V-Tools look-up).

Exit codes: 0 = all good (warnings allowed), 1 = something missing/mismatched, 2 = script error.
ASCII only on purpose (Windows PowerShell 5.1 reads BOM-less scripts as ANSI).
#>
param(
    [string]$FromDate,
    [switch]$All,
    [switch]$Fix,
    [string]$CsvFolder = "D:\Vedantu work flow\Test  Scheduling"
)

$ErrorActionPreference = "Stop"
$SheetId = "1AJqhlVI-omFPdEE3KclKDmJCqsSZBRPW7eNp__w1s94"
$Standalone = "C:\Users\Charanmanoj_VMDRE341\.gemini\antigravity\plugin_data\gsheets\bin\gsheets-999922155.exe"
$PathCmd = Get-Command gsheets -ErrorAction SilentlyContinue
$Gsheets = if (Test-Path $Standalone) { $Standalone } elseif ($PathCmd) { $PathCmd.Source } else { $null }
if (-not $Gsheets) { Write-Output "ERROR: gsheets executable not found."; exit 2 }

$Inv = [System.Globalization.CultureInfo]::InvariantCulture
$HexRe = '^[0-9a-f]{24}$'
$TabRe = '^VLC_Classroom_(\d{2}-\d{2}-\d{4})_to_(\d{2}-\d{2}-\d{4})_(\d{2}-\d{2}-\d{4})$'

function Get-IstToday {
    $tz = [System.TimeZoneInfo]::FindSystemTimeZoneById("India Standard Time")
    return [System.TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, $tz).Date
}

function Invoke-G {
    param([string[]]$GArgs)
    $out = & $Gsheets @GArgs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "gsheets $($GArgs[0]) $($GArgs[1]) failed (exit $LASTEXITCODE): $($out -join ' ')" }
    return ($out -join "`n")
}

function Read-Range {
    param([string]$Range)
    $raw = Invoke-G @("readonly", "read", $SheetId, $Range, "--json")
    if (-not $raw -or -not $raw.Trim() -or $raw.Trim() -eq "null") { return ,@() }
    $parsed = $raw | ConvertFrom-Json
    if ($null -eq $parsed) { return ,@() }
    return ,@($parsed)
}

function Cell {
    param($Row, [int]$Index)
    if ($null -eq $Row) { return "" }
    $arr = @($Row)
    if ($Index -ge $arr.Count -or $null -eq $arr[$Index]) { return "" }
    return ([string]$arr[$Index]).Trim()
}

function Write-Cells {
    param([object[]]$Ops)
    if (-not $Ops -or $Ops.Count -eq 0) { return }
    $tmp = Join-Path $env:TEMP ("listing_fix_" + [guid]::NewGuid().ToString("N").Substring(0, 8) + ".json")
    $json = ConvertTo-Json -InputObject @($Ops) -Depth 6
    [System.IO.File]::WriteAllText($tmp, $json, (New-Object System.Text.UTF8Encoding($false)))
    try { Invoke-G @("mutate", "batch", $SheetId, "-f", $tmp) | Out-Null } finally { Remove-Item $tmp -ErrorAction SilentlyContinue }
}

function Run-Check {
    param([DateTime]$From, [bool]$DoFix)
    $fails = New-Object System.Collections.ArrayList
    $warns = New-Object System.Collections.ArrayList
    $oks   = New-Object System.Collections.ArrayList
    $fixOps = New-Object System.Collections.ArrayList
    $reexport = New-Object System.Collections.ArrayList

    # ---- Test Log ----
    $log = Read-Range "'Test Log'!A1:I1000"
    $logByKey = @{}
    for ($i = 1; $i -lt $log.Count; $i++) {
        $r = $log[$i]; $sheetRow = $i + 1
        $examStr = Cell $r 1
        $exam = [DateTime]::MinValue
        if (-not [DateTime]::TryParseExact($examStr, "dd-MMM-yyyy", $Inv, [System.Globalization.DateTimeStyles]::None, [ref]$exam)) { continue }
        if ($exam -lt $From) { continue }
        $entry = [pscustomobject]@{
            Row = $sheetRow; Exam = $examStr; Classroom = (Cell $r 2); Name = (Cell $r 4)
            TestId = (Cell $r 5).ToLower(); Listing = (Cell $r 6).ToLower(); Sched = (Cell $r 7)
        }
        $key = "$($entry.Classroom)|$($entry.TestId)"
        $logByKey[$key] = $entry   # later rows win (latest log entry)
        if ($entry.Sched -eq "Yes") {
            if ($entry.Listing -notmatch $HexRe) {
                [void]$fails.Add("Test Log row $sheetRow ($($entry.Name), $examStr): Scheduled? = Yes but Listing ID is missing/invalid ('$($entry.Listing)')")
            } else {
                [void]$oks.Add("Test Log row $sheetRow ($($entry.Name), $examStr): Listing ID $($entry.Listing)")
            }
        } else {
            [void]$warns.Add("Test Log row $sheetRow ($($entry.Name), $examStr): Scheduled? = '$($entry.Sched)' (not scheduled - card must say Not scheduled)")
        }
    }

    # ---- VLC_Classroom_* tabs ----
    $sheetsRaw = Invoke-G @("readonly", "list-sheets", $SheetId)
    $tabs = @()
    foreach ($line in ($sheetsRaw -split "`n")) {
        $parts = $line.Trim() -split '\s+', 2
        if ($parts.Count -lt 2) { continue }
        $name = $parts[1].Trim()
        $m = [regex]::Match($name, $TabRe)
        if (-not $m.Success) { continue }
        $end = [DateTime]::ParseExact($m.Groups[2].Value, "dd-MM-yyyy", $Inv)
        if ($end -lt $From) { continue }
        $tabs += $name
    }
    if ($tabs.Count -eq 0) { [void]$warns.Add("No VLC_Classroom_* tab with end date >= $($From.ToString('dd-MM-yyyy'))") }

    foreach ($tab in $tabs) {
        $rows = Read-Range "'$tab'!A3:K300"
        $tabListing = @{}
        for ($j = 0; $j -lt $rows.Count; $j++) {
            $r = $rows[$j]; $sheetRow = $j + 3
            $testId = (Cell $r 10).ToLower(); $classroom = Cell $r 1; $title = Cell $r 2; $listing = (Cell $r 0).ToLower()
            if (-not $testId -and -not $title) { continue }
            $tabListing["$classroom|$testId"] = $listing
            $where = "$tab row $sheetRow ($title)"
            if ($classroom -match ',') { [void]$warns.Add("${where}: several classrooms in one row - check Listing IDs by hand"); continue }
            $key = "$classroom|$testId"
            if (-not $logByKey.ContainsKey($key)) {
                [void]$fails.Add("${where}: no Test Log entry for classroom $classroom / Test ID $testId")
                continue
            }
            $e = $logByKey[$key]
            if ($e.Sched -ne "Yes") { [void]$warns.Add("${where}: Test Log says Scheduled? = '$($e.Sched)'"); continue }
            $logOk = $e.Listing -match $HexRe; $tabOk = $listing -match $HexRe
            if ($logOk -and $tabOk -and $listing -eq $e.Listing) {
                [void]$oks.Add("${where}: Listing ID $listing matches Test Log row $($e.Row)")
            } elseif ($logOk -and -not $tabOk) {
                [void]$fails.Add("${where}: Listing ID column A is EMPTY (Test Log row $($e.Row) has $($e.Listing))")
                if ($DoFix) { [void]$fixOps.Add(@{ op = "write"; range = "'$tab'!A$sheetRow"; value_input = "RAW"; data = @(,@($e.Listing)) }); $tabListing[$key] = $e.Listing }
            } elseif (-not $logOk -and $tabOk) {
                if ($DoFix) { [void]$fixOps.Add(@{ op = "write"; range = "'Test Log'!G$($e.Row)"; value_input = "RAW"; data = @(,@($listing)) }) }
                [void]$fails.Add("${where}: Test Log row $($e.Row) Listing ID empty; tab has $listing")
            } elseif ($logOk -and $tabOk) {
                [void]$fails.Add("${where}: MISMATCH tab $listing vs Test Log row $($e.Row) $($e.Listing) - verify in V-Tools, not auto-fixed")
            } else {
                [void]$fails.Add("${where}: Listing ID missing in BOTH tab and Test Log row $($e.Row) - look it up in V-Tools")
            }
        }

        # ---- local CSV copy of this tab ----
        $csvPath = Join-Path $CsvFolder "$tab.csv"
        if (Test-Path $csvPath) {
            $csvRows = @(Import-Csv -Path $csvPath -Encoding UTF8)
            $bad = 0
            foreach ($c in $csvRows) {
                $tid = ([string]$c.'Test Id').Trim().ToLower()
                if ($tid -notmatch $HexRe) { continue }
                $k = "$(([string]$c.'Classroom Ids*').Trim())|$tid"
                $want = if ($tabListing.ContainsKey($k)) { $tabListing[$k] } else { $null }
                $have = ([string]$c.'Listing ID').Trim().ToLower()
                if ($null -ne $want -and $want -ne $have) { $bad++ }
            }
            if ($bad -gt 0) {
                [void]$fails.Add("Local CSV $tab.csv: $bad row(s) with Listing ID different from the sheet tab")
                if ($DoFix) { [void]$reexport.Add(@($tab, $csvPath)) }
            } else {
                [void]$oks.Add("Local CSV $tab.csv: Listing IDs match the tab")
            }
        }
    }

    if ($DoFix -and ($fixOps.Count -gt 0 -or $reexport.Count -gt 0)) {
        Write-Cells -Ops $fixOps.ToArray()
        foreach ($x in $reexport) { Invoke-G @("readonly", "export", $SheetId, $x[1], "--format", "csv", "--sheet", $x[0]) | Out-Null }
        return @{ Fixed = ($fixOps.Count + $reexport.Count) }
    }
    return @{ Fails = $fails; Warns = $warns; Oks = $oks; Fixed = 0 }
}

try {
    $from = if ($All) { [DateTime]::MinValue } elseif ($FromDate) { [DateTime]::ParseExact($FromDate, "yyyy-MM-dd", $Inv) } else { Get-IstToday }
    $res = Run-Check -From $from -DoFix ([bool]$Fix)
    if ($res.Fixed -gt 0) {
        Write-Output "Applied $($res.Fixed) fix(es); re-checking..."
        $res = Run-Check -From $from -DoFix $false
    }
    Write-Output ("Listing ID check from " + $(if ($All) { "ALL dates" } else { $from.ToString("dd-MMM-yyyy") }))
    foreach ($o in $res.Oks)   { Write-Output "  OK    $o" }
    foreach ($w in $res.Warns) { Write-Output "  WARN  $w" }
    foreach ($f in $res.Fails) { Write-Output "  FAIL  $f" }
    if ($res.Fails.Count -gt 0) {
        Write-Output "RESULT: FAIL - $($res.Fails.Count) problem(s). Fix them (run with -Fix for copy gaps, V-Tools look-up for the rest) before sending the card or ending the run."
        exit 1
    }
    Write-Output "RESULT: PASS - Test Log, VLC tabs and local CSVs all have their Listing IDs."
    try {
        $logDir = Join-Path $PSScriptRoot "logs"
        if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
        Set-Content -Path (Join-Path $logDir "listing_gate_pass.txt") -Value ([DateTime]::UtcNow.ToString("o")) -Encoding ASCII
    } catch { }
    exit 0
} catch {
    Write-Output "ERROR: $($_.Exception.Message)"
    exit 2
}
