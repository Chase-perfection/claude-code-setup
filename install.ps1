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
if ($Uninstall)   { $options += '--uninstall' }
if ($Restore -or $Backup) { $options += "--restore=$Backup" }
if ($ListBackups) { $options += '--list-backups' }
# "C:\mon dossier\" arrive avec un guillemet en trop, a cause de la barre finale.
if ($Target)      { $options += "--target=$($Target -replace '(?<!:)[\\"]+$', '')" }
if ($Help)        { $options += '--help' }

& $node.Source $options
exit $LASTEXITCODE
