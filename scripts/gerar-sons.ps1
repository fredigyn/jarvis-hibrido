#Requires -Version 5.1
<#
.SYNOPSIS
  Gera src\renderer\sons.js a partir de um audio novo para o modo trabalhando.

.DESCRIPTION
  O som do modo trabalhando do Jarvis e o data URI em window.SONS_JARVIS.trabalhando
  (src\renderer\sons.js), carregado por avatar-rosto.html e tocado em loop por
  avatar-sintetizador.js via Web Audio API (decodeAudioData). Aceita mp3, ogg, wav, flac, m4a.
  Mantem o som 'iniciar' atual, a menos que -Iniciar seja informado.
  Faz backup do sons.js antes de sobrescrever e valida o resultado no Node.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\gerar-sons.ps1 -Trabalhando sons-candidatos\01-pulso-do-reator.ogg

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\gerar-sons.ps1 -Restaurar
#>
param(
    [string]$Trabalhando,
    [string]$Iniciar,
    [string]$Saida,
    [switch]$Restaurar
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$alvo = if ($Saida) { $Saida } else { Join-Path $root 'src\renderer\sons.js' }
$backupDir = Join-Path $root 'backups'

function Get-Mime([string]$caminho) {
    switch ([System.IO.Path]::GetExtension($caminho).ToLowerInvariant()) {
        '.mp3'  { return 'audio/mpeg' }
        '.ogg'  { return 'audio/ogg' }
        '.oga'  { return 'audio/ogg' }
        '.wav'  { return 'audio/wav' }
        '.flac' { return 'audio/flac' }
        '.m4a'  { return 'audio/mp4' }
        '.aac'  { return 'audio/mp4' }
        '.webm' { return 'audio/webm' }
        default { throw "Extensao de audio nao suportada: $caminho" }
    }
}

function New-DataUri([string]$caminho) {
    if (-not (Test-Path -LiteralPath $caminho)) { throw "Arquivo nao encontrado: $caminho" }
    $full = (Resolve-Path -LiteralPath $caminho).Path
    $bytes = [System.IO.File]::ReadAllBytes($full)
    if ($bytes.Length -lt 64) { throw "Arquivo de audio vazio ou invalido: $full" }
    $mime = Get-Mime $full
    $b64 = [Convert]::ToBase64String($bytes)
    return "data:$mime;base64,$b64"
}

function Test-SonsJs([string]$caminho) {
    $js = @'
global.window = {};
require(process.argv[2]);
const s = window.SONS_JARVIS || {};
let ok = true;
for (const k of ['iniciar', 'trabalhando']) {
  const u = s[k] || '';
  const m = /^data:audio\/([a-z0-9.+-]+);base64,(.+)$/.exec(u);
  if (!m) { console.log('INVALIDO ' + k); ok = false; continue; }
  const b = Buffer.from(m[2], 'base64');
  if (b.length < 64) { console.log('VAZIO ' + k); ok = false; continue; }
  console.log('OK ' + k + ' ' + m[1] + ' ' + b.length + ' bytes');
}
process.exit(ok ? 0 : 1);
'@
    $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("valida-sons-" + [guid]::NewGuid().ToString('N') + ".js")
    [System.IO.File]::WriteAllText($tmp, $js, (New-Object System.Text.UTF8Encoding($false)))
    try {
        $out = & node $tmp $caminho 2>&1
        if ($LASTEXITCODE -ne 0) { throw "Validacao falhou:`n$($out -join "`n")" }
        return ($out -join "`n")
    } finally {
        Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
    }
}

if ($Restaurar) {
    $ultimo = Get-ChildItem -LiteralPath $backupDir -Filter 'sons-*.js' -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | Select-Object -First 1
    if (-not $ultimo) { throw "Nenhum backup encontrado em $backupDir" }
    Copy-Item -LiteralPath $ultimo.FullName -Destination $alvo -Force
    Write-Host "sons.js restaurado de $($ultimo.Name)"
    Write-Host (Test-SonsJs $alvo)
    exit 0
}

if (-not $Trabalhando) {
    throw "Informe -Trabalhando <audio> (ou use -Restaurar). Ex.: -Trabalhando sons-candidatos\01-pulso-do-reator.ogg"
}
if (-not (Test-Path -LiteralPath $alvo)) { throw "sons.js nao encontrado em $alvo" }

# Le o arquivo atual e preserva o que nao foi pedido para trocar.
$textoAtual = [System.IO.File]::ReadAllText($alvo, [System.Text.Encoding]::UTF8)
$mIni = [regex]::Match($textoAtual, "iniciar:\s*'(data:audio/[a-z0-9.+-]+;base64,[^']+)'")
$mTra = [regex]::Match($textoAtual, "trabalhando:\s*'(data:audio/[a-z0-9.+-]+;base64,[^']+)'")
if (-not $mIni.Success -or -not $mTra.Success) { throw "Nao consegui ler os data URIs atuais de $alvo" }

$uriIniciar = if ($Iniciar) { New-DataUri $Iniciar } else { $mIni.Groups[1].Value }
$uriTrabalhando = New-DataUri $Trabalhando

$novo = "// Arquivo gerado por scripts/gerar-sons.ps1 - nao edite a mao.`n" +
        "window.SONS_JARVIS = {`n" +
        "  iniciar: '$uriIniciar',`n" +
        "  trabalhando: '$uriTrabalhando'`n" +
        "};`n"

# Backup do arquivo atual (so quando o alvo e o sons.js oficial).
if ($alvo -eq (Join-Path $root 'src\renderer\sons.js')) {
    New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $backup = Join-Path $backupDir "sons-$stamp.js"
    Copy-Item -LiteralPath $alvo -Destination $backup -Force
    Write-Host "Backup: $backup"
}

[System.IO.File]::WriteAllText($alvo, $novo, (New-Object System.Text.UTF8Encoding($false)))

try {
    $valid = Test-SonsJs $alvo
} catch {
    if ($alvo -eq (Join-Path $root 'src\renderer\sons.js') -and $backup) {
        Copy-Item -LiteralPath $backup -Destination $alvo -Force
    }
    throw "sons.js gerado ficou invalido; nada foi alterado. Detalhe: $_"
}

$tam = (Get-Item -LiteralPath $alvo).Length
Write-Host "sons.js gravado: $alvo ($tam bytes)"
Write-Host $valid
Write-Host ""
Write-Host "Para valer: feche o Jarvis por completo e abra de novo (o som e carregado ao iniciar o app)."
