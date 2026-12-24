# Script de arranque rápido para Plantafari (Backend Rust + Ferron)
$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RepoRoot

$env:CARGO_HOME = "D:\apps\rust\cargo"
$env:RUSTUP_HOME = "D:\apps\rust\rustup"
$env:PATH = "D:\apps\ferron;D:\apps\node;D:\apps\rust\cargo\bin;D:\apps\mingw\mingw64\bin;$env:PATH"

$BackendExe = Join-Path $RepoRoot "backend\target\debug\plantafari-backend.exe"
if (!(Test-Path $BackendExe)) {
    Write-Host "Compilando backend Rust..." -ForegroundColor Cyan
    Push-Location (Join-Path $RepoRoot "backend")
    cargo build
    Pop-Location
}

Write-Host "Iniciando backend Rust en http://127.0.0.1:8080 ..." -ForegroundColor Green
$backend = Start-Process -FilePath $BackendExe -WorkingDirectory $RepoRoot -PassThru

try {
    Write-Host "Iniciando Ferron en http://localhost:8081 ..." -ForegroundColor Green
    & "D:\apps\ferron\ferron.exe" -c (Join-Path $RepoRoot "ferron.kdl")
} finally {
    if ($backend -and !$backend.HasExited) {
        Stop-Process -Id $backend.Id -Force
    }
}
