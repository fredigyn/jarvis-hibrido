# Vigia leve: avisa (1 ou 0) quando a janela da frente cobre a maior parte da tela do Jarvis.
# Argumentos: pid do Jarvis, x, y, largura, altura da tela do Jarvis. So escreve quando muda.
param([int]$jarvisPid, [int]$x, [int]$y, [int]$w, [int]$h)
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Frente {
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Rt, B; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  public static int Coberto(uint eu, int x, int y, int w, int h) {
    IntPtr f = GetForegroundWindow();
    if (f == IntPtr.Zero || !IsWindowVisible(f) || IsIconic(f)) return 0;
    uint pid; GetWindowThreadProcessId(f, out pid);
    if (pid == eu) return 0;
    var c = new StringBuilder(64); GetClassName(f, c, 64); string k = c.ToString();
    if (k == "Progman" || k == "WorkerW" || k == "Shell_TrayWnd" || k == "Shell_SecondaryTrayWnd") return 0;
    R r; if (!GetWindowRect(f, out r)) return 0;
    long iw = Math.Min(r.Rt, x + w) - Math.Max(r.L, x), ih = Math.Min(r.B, y + h) - Math.Max(r.T, y);
    if (iw <= 0 || ih <= 0) return 0;
    return (iw * ih) * 100 >= (long)w * h * 60 ? 1 : 0;
  }
}
"@
try { $proc = [System.Diagnostics.Process]::GetProcessById($jarvisPid) } catch { exit }
$ultimo = -1
while ($true) {
  try { $v = [Frente]::Coberto([uint32]$jarvisPid, $x, $y, $w, $h) } catch { $v = 0 }
  if ($v -ne $ultimo) { [Console]::Out.WriteLine($v); [Console]::Out.Flush(); $ultimo = $v }
  if ($proc.HasExited) { break }
  Start-Sleep -Milliseconds 1500
}
