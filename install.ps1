<#
.SYNOPSIS
  Installeur pour Windows (PowerShell 5.1 ou plus). Aide : .\install.ps1 -Help
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\install.ps1 -DryRun
#>
[CmdletBinding()]
param(
    [switch]$DryRun,
    [switch]$Yes,
    [string[]]$With,
    [string[]]$Without,
    [switch]$List,
    [switch]$Uninstall,
    [switch]$Restore,
    [string]$Backup,
    [switch]$ListBackups,
    [string]$Target,
    [switch]$Help
)
$ErrorActionPreference = 'Stop'

$node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $node) {
    Write-Host 'Il faut Node.js 20 ou plus : https://nodejs.org'
    exit 1
}
$version = (& $node.Source -v)
if ([int]($version.TrimStart('v').Split('.')[0]) -lt 20) {
    Write-Host "Il faut Node.js 20 ou plus. Votre version : $version. Voir : https://nodejs.org"
    exit 1
}

$options = @((Join-Path $PSScriptRoot 'scripts\setup.mjs'))
if ($DryRun)      { $options += '--dry-run' }
if ($Yes)         { $options += '--yes' }
if ($With)        { $options += "--with=$($With -join ',')" }
if ($Without)     { $options += "--without=$($Without -join ',')" }
if ($List)        { $options += '--list' }
if ($Uninstall)   { $options += '--uninstall' }
if ($Restore -or $Backup) { $options += "--restore=$Backup" }
if ($ListBackups) { $options += '--list-backups' }
if ($Target)      { $options += "--target=$Target" }
if ($Help)        { $options += '--help' }

& $node.Source $options
exit $LASTEXITCODE
