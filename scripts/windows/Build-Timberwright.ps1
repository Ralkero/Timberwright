#requires -Version 7.0
<#
.SYNOPSIS
  Installs, tests and packages Timberwright on Windows, showing a progress bar for the long steps.

.DESCRIPTION
  Steps: install packages -> type-check and unit tests -> build -> single-file portable build
         -> (optional) Windows desktop installer with Tauri.
  Every step writes its full output to build-log.txt next to this script's repository root.

  STATUS: written for PowerShell 7 on Windows 10/11 but NOT yet run on a real Windows machine.
  The same npm commands are exercised on Linux by the project's tests. Treat the first Windows run as a test.

.PARAMETER Desktop
  Also build the Tauri desktop installer (needs Rust and the Microsoft C++ Build Tools; WebView2 ships with Windows 10/11).

.PARAMETER SkipTests
  Skip the unit tests.

.EXAMPLE
  pwsh -File scripts\windows\Build-Timberwright.ps1
  pwsh -File scripts\windows\Build-Timberwright.ps1 -Desktop
#>
[CmdletBinding()]
param([switch]$Desktop, [switch]$SkipTests)

$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$log = Join-Path $root 'build-log.txt'
Set-Location $root
"Timberwright build $(Get-Date -Format s)" | Set-Content $log

$steps = [System.Collections.Generic.List[object]]::new()
$steps.Add(@{ Name = 'Installing packages (first time needs the internet)'; Cmd = 'npm ci' })
if (-not $SkipTests) { $steps.Add(@{ Name = 'Checking the code and running unit tests'; Cmd = 'npm run typecheck && npm test' }) }
$steps.Add(@{ Name = 'Building the application'; Cmd = 'npm run build' })
$steps.Add(@{ Name = 'Building the single-file portable copy'; Cmd = 'npm run package' })
if ($Desktop) { $steps.Add(@{ Name = 'Building the Windows desktop installer (several minutes the first time)'; Cmd = 'npm run tauri -- build' }) }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js was not found. Install the current LTS from https://nodejs.org first.' }
if ($Desktop -and -not (Get-Command cargo -ErrorAction SilentlyContinue)) { throw 'Rust was not found. Install it from https://rustup.rs, or run without -Desktop.' }

$watch = [System.Diagnostics.Stopwatch]::StartNew()
for ($i = 0; $i -lt $steps.Count; $i++) {
  $s = $steps[$i]
  $pct = [int](100 * $i / $steps.Count)
  Write-Progress -Activity 'Building Timberwright' -Status "Step $($i + 1) of $($steps.Count): $($s.Name)" -PercentComplete $pct
  Write-Host ("[{0}/{1}] {2}" -f ($i + 1), $steps.Count, $s.Name)
  "`n===== $($s.Name) =====" | Add-Content $log
  # run through cmd so that "&&" and npm.cmd behave the same in every PowerShell version
  $job = Start-Job -ScriptBlock { param($dir, $cmd) Set-Location $dir; cmd /c "$cmd 2>&1"; "EXITCODE=$LASTEXITCODE" } -ArgumentList $root, $s.Cmd
  while ($job.State -eq 'Running') {
    Receive-Job $job | Tee-Object -Variable chunk | Add-Content $log
    $last = ($chunk | Select-Object -Last 1)
    $shown = if ($last) { "$last".Trim() } else { '' }
    if ($shown.Length -gt 90) { $shown = $shown.Substring(0, 90) }
    Write-Progress -Activity 'Building Timberwright' -Status "Step $($i + 1) of $($steps.Count): $($s.Name)" -CurrentOperation $shown -PercentComplete $pct -SecondsRemaining -1
    Start-Sleep -Milliseconds 400
  }
  $rest = Receive-Job $job
  $rest | Add-Content $log
  Remove-Job $job
  if (-not ($rest -match 'EXITCODE=0') -and -not ((Get-Content $log -Tail 3) -match 'EXITCODE=0')) {
    Write-Progress -Activity 'Building Timberwright' -Completed
    Write-Host "`nFAILED at: $($s.Name)" -ForegroundColor Red
    Get-Content $log -Tail 25
    Write-Host "`nFull output: $log"
    exit 1
  }
}
Write-Progress -Activity 'Building Timberwright' -Completed
Write-Host ("`nDone in {0:n0} seconds." -f $watch.Elapsed.TotalSeconds) -ForegroundColor Green
Write-Host "Portable copy : $(Join-Path $root "release\Timberwright-v$((Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version).html")  (double-click to run; nothing to install)"
if ($Desktop) { Write-Host "Installer     : $(Join-Path $root 'src-tauri\target\release\bundle')" }
Write-Host "Full output   : $log"
