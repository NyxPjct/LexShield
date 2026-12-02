param([string]$Prefix)
$ErrorActionPreference = 'Stop'
conda create --yes --prefix $Prefix --override-channels -c conda-forge "tesseract=5.5.0" "libcurl>=8,<9"
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar o Tesseract' }
$target = Join-Path $PSScriptRoot '../stage/ocr'
New-Item -Force -ItemType Directory "$target/tessdata" | Out-Null
Copy-Item "$Prefix/Library/bin/tesseract.exe" $target
Copy-Item "$Prefix/Library/bin/*.dll" $target
if (!(Test-Path "$target/libcurl.dll")) { throw 'libcurl.dll não foi encontrada no pacote libcurl' }
Get-ChildItem -Path $Prefix -Filter '*.dll' | Copy-Item -Destination $target
New-Item -Force -ItemType Directory "$target/licenses" | Out-Null
Get-ChildItem "$Prefix/conda-meta" -Filter '*.json' | ForEach-Object {
    $package = Get-Content $_.FullName -Raw | ConvertFrom-Json
    if ($package.link.source) {
        $licenses = Join-Path $package.link.source 'info/licenses'
        if (Test-Path $licenses) {
            $directory = Join-Path $target "licenses/$($package.name)"
            Copy-Item $licenses $directory -Recurse -Force
        }
    }
}
$data = Join-Path $target 'tessdata/por.traineddata'
Invoke-WebRequest 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/por.traineddata' -OutFile $data
if ((Get-FileHash $data -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'c4932b937207a9514b7514d518b931a99938c02a28a5a5a553f8599ed58b7deb') {
    throw 'Checksum do modelo OCR inválido'
}
& "$target/tesseract.exe" --tessdata-dir "$target/tessdata" --list-langs
if ($LASTEXITCODE -ne 0) { throw 'Falha ao carregar o OCR empacotado' }
