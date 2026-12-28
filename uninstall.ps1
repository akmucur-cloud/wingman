param([switch]$Quiet)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$utf8 = New-Object Text.UTF8Encoding $false
[Console]::OutputEncoding = $utf8
$dataDir = if ($env:WINGMAN_HOME) { $env:WINGMAN_HOME } else { Join-Path $env:USERPROFILE '.wingman' }
$texts = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'lang.json'), $utf8) | ConvertFrom-Json
$lang = try { ([IO.File]::ReadAllText((Join-Path $dataDir 'settings.json'), $utf8) | ConvertFrom-Json).lang } catch { $null }
if (-not $lang) { $lang = [Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName }
if (-not $texts.$lang) { $lang = 'en' }
if (-not $Quiet -and [Windows.Forms.MessageBox]::Show($texts.$lang.'remove.ask', 'Wingman', 'YesNo', 'Question') -ne 'Yes') { exit }
Set-Location $env:SystemRoot
$nodeDir = Join-Path $dataDir 'node'; $appDir = Join-Path $dataDir 'app'
$node = Join-Path $nodeDir 'node.exe'
if (-not (Test-Path -LiteralPath $node)) { $node = 'node' }
$out = (& $node (Join-Path $PSScriptRoot 'install.mjs') uninstall) -join "`r`n"
$code = $LASTEXITCODE
if ($code -eq 0) {
    foreach ($d in $nodeDir, $appDir) { if (Test-Path -LiteralPath $d) { Remove-Item -LiteralPath $d -Recurse -Force -ErrorAction SilentlyContinue } }
    $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Wingman'
    if (Test-Path $key) { Remove-Item $key }
}
if ($Quiet) { $out } else { [void][Windows.Forms.MessageBox]::Show($(if ($out) { $out } else { "Error $code" }), 'Wingman') }
exit $code
