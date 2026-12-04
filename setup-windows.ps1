$ErrorActionPreference = "Stop"

Write-Host "Into the Retroverse local setup" -ForegroundColor Cyan
if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "Created .env from .env.example"
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw "Docker Desktop is required. Install it, start it, and run this script again."
}
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  throw "pnpm is required. Install Node.js, run 'corepack enable', then run this script again."
}

Write-Host "Starting local MySQL..." -ForegroundColor Yellow
docker compose up -d db
Write-Host "Installing JavaScript dependencies..." -ForegroundColor Yellow
pnpm install
Write-Host "Applying database migrations..." -ForegroundColor Yellow
pnpm db:migrate
Write-Host "Seeding sample inventory (safe to rerun)..." -ForegroundColor Yellow
pnpm db:seed-demo
Write-Host "Starting the full local website at http://localhost:3000" -ForegroundColor Green
pnpm dev
