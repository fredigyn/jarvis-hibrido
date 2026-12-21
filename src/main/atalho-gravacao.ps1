# Aperta Win + Shift + R (atalho do gravador de tela do Windows 11 / Ferramenta de Captura).
# Chamado pelo Jarvis quando o icone do cartao "Gravacao de tela" e clicado. (Somente ASCII: o PowerShell 5 le sem BOM como ANSI.)
Add-Type -Namespace Jarvis -Name Teclas -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);'

$LWIN = 0x5B; $SHIFT = 0x10; $R = 0x52; $SOLTAR = 0x2
$zero = [UIntPtr]::Zero

# Espera o botao do mouse ser solto, para o atalho nao se misturar com o clique.
Start-Sleep -Milliseconds 150

[Jarvis.Teclas]::keybd_event($LWIN, 0, 0, $zero)
[Jarvis.Teclas]::keybd_event($SHIFT, 0, 0, $zero)
Start-Sleep -Milliseconds 30
[Jarvis.Teclas]::keybd_event($R, 0, 0, $zero)
Start-Sleep -Milliseconds 30
[Jarvis.Teclas]::keybd_event($R, 0, $SOLTAR, $zero)
[Jarvis.Teclas]::keybd_event($SHIFT, 0, $SOLTAR, $zero)
[Jarvis.Teclas]::keybd_event($LWIN, 0, $SOLTAR, $zero)
