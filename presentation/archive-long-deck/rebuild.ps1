# From the repository root, run .\presentation\rebuild.ps1
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)
function Invoke-DeckStep([string]$Program,[string[]]$Inputs) {
    & $Program @Inputs
    if ($LASTEXITCODE -ne 0) { throw "Stopped at $Program $Inputs ($LASTEXITCODE)" }
}
try {
    $runtime = if ($env:DF_RUNTIME) { $env:DF_RUNTIME } else { 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1216-1161-0_26.1216.1161.0_x64__3k8sg7r9htsxt/dependencies' }
    Invoke-DeckStep node 'presentation/facts.mts'
    Invoke-DeckStep node 'presentation/check-facts.mts'
    Invoke-DeckStep node 'presentation/bundle.mts'
    Invoke-DeckStep node 'presentation/demo.mts'
    Invoke-DeckStep node @('presentation/offline.mts','--probe')
    Invoke-DeckStep node 'presentation/html.mts'
    Invoke-DeckStep node 'presentation/offline.mts'
    Invoke-DeckStep "$runtime/node/bin/node.exe" 'presentation/powerpoint.mts'
    Invoke-DeckStep node 'presentation/print.mts'
    Invoke-DeckStep node 'presentation/handouts.mts'
    Invoke-DeckStep "$runtime/python/python.exe" 'presentation/audit.py'
    Invoke-DeckStep node 'presentation/verify.mts'
    Invoke-DeckStep npm.cmd @('--offline','test')
} finally { Pop-Location }
