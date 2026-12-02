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
$models = @{
    por = 'c4932b937207a9514b7514d518b931a99938c02a28a5a5a553f8599ed58b7deb'
    eng = '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2'
    spa = '6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464'
    fra = 'ced037562e8c80c13122dece28dd477d399af80911a28791a66a63ac1e3445ca'
    deu = '19d219bbb6672c869d20a9636c6816a81eb9a71796cb93ebe0cb1530e2cdb22d'
    ita = 'b8f89e1e785118dac4d51ae042c029a64edb5c3ee42ef73027a6d412748d8827'
}
foreach ($language in $models.Keys) {
    $data = Join-Path $target "tessdata/$language.traineddata"
    Invoke-WebRequest "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/$language.traineddata" -OutFile $data
    if ((Get-FileHash $data -Algorithm SHA256).Hash.ToLowerInvariant() -ne $models[$language]) {
        throw "Checksum inválido para o modelo OCR $language"
    }
}
Invoke-WebRequest 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/LICENSE' -OutFile "$target/licenses/tessdata_fast.txt"
& "$target/tesseract.exe" --tessdata-dir "$target/tessdata" --list-langs
if ($LASTEXITCODE -ne 0) { throw 'Falha ao carregar o OCR empacotado' }
