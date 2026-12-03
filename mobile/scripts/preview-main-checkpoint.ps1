param(
  [Parameter(Mandatory = $true)]
  [string]$Stage
)

# Preview publishes only the exact current head of main. A publication takes
# 45-60 minutes, and main often moves meanwhile; checking only at the very end
# wasted the whole run and left it red. This cheap check runs before each long
# step: once main has moved, the remaining steps are skipped, the run ends
# without publishing, and the follow-main job dispatches Preview for the newer
# head. publish-preview.ps1 still refuses a moved main right before publishing.

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$candidate = ([string]$env:GITHUB_SHA).Trim().ToLowerInvariant()
if ($candidate -notmatch '^[0-9a-f]{40}$') {
  throw 'Publicación bloqueada: GITHUB_SHA no es un commit válido.'
}

$remoteLines = @(& git ls-remote --exit-code origin refs/heads/main)
if ($LASTEXITCODE -ne 0 -or $remoteLines.Count -ne 1) {
  throw 'Publicación bloqueada: no se pudo comprobar el head remoto de main.'
}
$remoteMain = (($remoteLines[0] -split '\s+')[0]).Trim().ToLowerInvariant()
if ($remoteMain -notmatch '^[0-9a-f]{40}$') {
  throw 'Publicación bloqueada: GitHub devolvió un commit inválido para main.'
}

if ($remoteMain -ceq $candidate) {
  Write-Host "main sigue en $($candidate.Substring(0, 7)) ($Stage)."
  return
}

$note = "main avanzó a $($remoteMain.Substring(0, 7)) antes de '$Stage'; este run ($($candidate.Substring(0, 7))) no publica y el job follow-main publica el head nuevo."
Write-Host "::notice title=Preview reemplazado::$note"
Add-Content -LiteralPath $env:GITHUB_ENV -Value "PREVIEW_SUPERSEDED_BY=$remoteMain" -Encoding utf8
Add-Content -LiteralPath $env:GITHUB_OUTPUT -Value "superseded_by=$remoteMain" -Encoding utf8
if ($env:GITHUB_STEP_SUMMARY) {
  Add-Content -LiteralPath $env:GITHUB_STEP_SUMMARY -Value "Preview reemplazado: $note" -Encoding utf8
}
