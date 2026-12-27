# Tests only the parsed functions. Never invoke the installer entry point, adb or networking.
$ErrorActionPreference = 'Stop'
$file = Join-Path $PSScriptRoot '../installer/install.ps1'
if ([BitConverter]::ToString([IO.File]::ReadAllBytes($file)[0..2]) -ne 'EF-BB-BF') { throw 'UTF-8 BOM required' }
$tokens = $errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($file, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw $errors[0] }
foreach ($name in 'Get-HomeServiceState','Get-HomeRestriction','Repair-HomeButton') {
    $def = $ast.Find({ param($x) $x -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $x.Name -eq $name }, $true)
    . ([scriptblock]::Create($def.Extent.Text))
}
$PkgLauncher = 'ws.luma.launcher'
$Svc = "$PkgLauncher/$PkgLauncher.HomeKeyService"
function Say {}
function Head {}
function Start-Sleep {}
function Pkg-Version { if ($script:installed) { return '0.6.6' } }
function YesNo([string]$q,[bool]$default) {
    if ($default -or !$script:answers.Count) { throw 'Unexpected confirmation' }
    return $script:answers.Dequeue()
}
function Sh([string]$cmd) {
    switch -Exact ($cmd) {
        'settings get secure enabled_accessibility_services' {return $script:services}
        'settings get secure enabled_accessibility_services && echo LUMA_READ_OK' {return $script:probe}
        'settings get secure accessibility_enabled' {return $script:flag}
        'appops get ws.luma.launcher ACCESS_RESTRICTED_SETTINGS' {return "ACCESS_RESTRICTED_SETTINGS: $script:mode"}
    }
    $script:writes += $cmd
    if ($cmd -match '^appops set ws\.luma\.launcher ACCESS_RESTRICTED_SETTINGS (allow|deny|ignore)$') {
        if (!$script:blocked) { $script:mode = $Matches[1] }
    } elseif ($cmd -match "^settings put secure enabled_accessibility_services '([^']+)'$") {
        if (!$script:refuse) { $script:services = $Matches[1] }
    } elseif ($cmd -eq 'settings put secure accessibility_enabled 1') {
        $script:flag = '1'
    } else { throw "Forbidden command: $cmd" }
}
function Reset-Mock {
    $script:Auto = $script:blocked = $script:refuse = $false
    $script:installed = $true
    $script:mode = 'deny'
    $script:probe = ''
    $script:services = 'example.a/.Service:example.b/example.b.Read'
    $script:flag = '1'
    $script:answers = New-Object System.Collections.Queue
    $script:writes = @()
}
function Test-Repair([bool]$expect, [int]$count) {
    $result = Repair-HomeButton
    if ($result -ne $expect -or $writes.Count -ne $count -or $answers.Count) {
        throw "Unexpected result ($result) or writes ($writes) at $($MyInvocation.ScriptLineNumber)"
    }
}
Reset-Mock; $Auto=$true; Test-Repair $false 0
Reset-Mock; $installed=$false; Test-Repair $false 0
Reset-Mock; $answers.Enqueue($false); Test-Repair $false 0
Reset-Mock; $answers.Enqueue($true); $answers.Enqueue($false); Test-Repair $false 0
Reset-Mock; $answers.Enqueue($true); $answers.Enqueue($true); Test-Repair $true 2
if ($services -cne "example.a/.Service:example.b/example.b.Read:$Svc") {throw 'Other services changed'}
Reset-Mock; $mode='allow'; $services='ws.luma.launcher/.HomeKeyService'; Test-Repair $true 0
Reset-Mock; $blocked=$true; $answers.Enqueue($true); $answers.Enqueue($true); Test-Repair $false 1
Reset-Mock; $refuse=$true; $answers.Enqueue($true); $answers.Enqueue($true); Test-Repair $false 3
if ($mode -ne 'deny') { throw 'Restriction not restored' }
Reset-Mock; $services='error: device offline'; Test-Repair $false 0
Reset-Mock; $services='null'; $flag='0'; $mode='unknown'; $answers.Enqueue($true); Test-Repair $true 2
Reset-Mock; $flag='0'; $mode='allow'; $answers.Enqueue($true); Test-Repair $false 0
Reset-Mock; $services=$Svc; $answers.Enqueue($true); $answers.Enqueue($true); Test-Repair $true 1
Reset-Mock; $services=''; Test-Repair $false 0
Reset-Mock; $services=''; $probe='LUMA_READ_OK'; $mode='allow'; $flag='0'; $answers.Enqueue($true); Test-Repair $true 2
'PASS 14 mocked recovery scenarios'

