$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $root 'node_modules\electron\dist\electron.exe'
$shell = New-Object -ComObject WScript.Shell
$folders = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))
$nome = "Jarvis H$([char]0xED)brido"

foreach ($folder in $folders) {
    # Nunca sobrescreve um atalho que aponte para outro lugar.
    $n = 1
    do {
        $name = if ($n -eq 1) { "$nome.lnk" } else { "$nome ($n).lnk" }
        $path = Join-Path $folder $name
        $mine = (Test-Path -LiteralPath $path) -and ($shell.CreateShortcut($path).TargetPath -eq $exe)
        $n++
    } while ((Test-Path -LiteralPath $path) -and -not $mine)

    $link = $shell.CreateShortcut($path)
    $link.TargetPath = $exe
    $link.Arguments = '"' + $root + '"'
    $link.WorkingDirectory = $root
    $link.IconLocation = Join-Path $root 'assets\icon.ico'
    $link.Description = $nome
    $link.Save()
    Write-Host "Atalho criado: $path"

    # Remove o atalho antigo "Open Jarvis" se ele apontar para este mesmo programa.
    $antigo = Join-Path $folder 'Open Jarvis.lnk'
    if ((Test-Path -LiteralPath $antigo) -and ($shell.CreateShortcut($antigo).TargetPath -eq $exe)) {
        Remove-Item -LiteralPath $antigo -Force
        Write-Host "Atalho antigo removido: $antigo"
    }
}
