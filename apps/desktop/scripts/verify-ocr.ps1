param([string]$TemporaryDirectory, [string]$Root = 'apps/desktop/stage', [string]$RunName = 'stage')
$ErrorActionPreference = 'Stop'
$fixture = Join-Path $TemporaryDirectory 'lexshield-ficticio.png'
uv run --directory backend --locked --no-dev python ../apps/desktop/scripts/smoke-image.py $fixture
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar imagem fictícia' }

$ocrPath = (Resolve-Path (Join-Path $Root 'ocr')).Path
$engine = (Resolve-Path (Join-Path $Root 'backend/lexshield-engine.exe')).Path
$env:LEXSHIELD_TESSERACT = Join-Path $ocrPath 'tesseract.exe'
$env:TESSDATA_PREFIX = Join-Path $ocrPath 'tessdata'
$env:OCR_LANG = 'por'
$env:LEXSHIELD_OCR_DIAGNOSTICS = Join-Path $TemporaryDirectory 'lexshield-ocr-error.txt'
$probe = Join-Path $TemporaryDirectory "lexshield-ocr-probe-$RunName"
New-Item -Force -ItemType Directory $probe | Out-Null
$previousPath = $env:Path
try {
    $env:Path = "$ocrPath;$env:WINDIR/System32;$env:WINDIR"
    & $engine extract $fixture $probe 'image/png'
    $exitCode = $LASTEXITCODE
} finally {
    $env:Path = $previousPath
}
$summary = "OCR $RunName exit=$exitCode"
if (Test-Path "$probe/pages.json") {
    $page = @(Get-Content "$probe/pages.json" -Raw | ConvertFrom-Json)[0]
    $summary += " method=$($page.method) quality=$($page.quality) chars=$($page.text.Length)"
}
$summary | Add-Content (Join-Path $TemporaryDirectory 'lexshield-ocr-note.txt')
Write-Host $summary
if ($exitCode -ne 0 -or $page.method -ne 'ocr' -or $page.text -notmatch 'multa') {
    throw 'O motor empacotado não reconheceu a imagem fictícia'
}
