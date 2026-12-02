# Shows one whale alert as a small always-on-top window in the bottom-right corner of the main screen.
# It does not take the keyboard focus (typing in a trading terminal is never interrupted) and stays until "Закрити".
# Independent of Windows notification settings and "Do not disturb". Text comes from a UTF-8 file named in
# CSI_POPUP_FILE (title on the first line, body after it); the file is deleted after reading. CSI_POPUP_SLOT (0..5)
# stacks several windows above each other. Information only.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System.Windows.Forms;
public class CsiPopupForm : Form {
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams {
    get { CreateParams p = base.CreateParams; p.ExStyle |= 0x08000000 | 0x00000080 | 0x00000008; return p; } // NOACTIVATE | TOOLWINDOW | TOPMOST
  }
}
'@
$file = $env:CSI_POPUP_FILE
$lines = [System.IO.File]::ReadAllLines($file, [System.Text.Encoding]::UTF8)
try { Remove-Item -LiteralPath $file -Force } catch {}
$title = $lines[0]
$body = ($lines | Select-Object -Skip 1) -join "`r`n"
$url = ([regex]::Match($body, 'https://[^\s]+')).Value
$slot = 0; [void][int]::TryParse([string]$env:CSI_POPUP_SLOT, [ref]$slot)

$w = 420
$f = New-Object CsiPopupForm
$f.FormBorderStyle = 'None'; $f.ShowInTaskbar = $false; $f.TopMost = $true; $f.StartPosition = 'Manual'
$f.BackColor = [System.Drawing.Color]::FromArgb(32, 34, 40); $f.ForeColor = [System.Drawing.Color]::White
$f.Font = New-Object System.Drawing.Font('Segoe UI', 10)

$t = New-Object System.Windows.Forms.Label
$t.Text = $title; $t.Font = New-Object System.Drawing.Font('Segoe UI', 11, [System.Drawing.FontStyle]::Bold)
$t.ForeColor = [System.Drawing.Color]::FromArgb(255, 196, 0); $t.AutoSize = $false; $t.SetBounds(14, 10, $w - 28, 24)
$f.Controls.Add($t)

$b = New-Object System.Windows.Forms.Label
$b.Text = $body; $b.AutoSize = $false; $b.MaximumSize = New-Object System.Drawing.Size(($w - 28), 0)
$size = [System.Windows.Forms.TextRenderer]::MeasureText($body, $f.Font, (New-Object System.Drawing.Size(($w - 28), 0)), [System.Windows.Forms.TextFormatFlags]::WordBreak)
$bh = [Math]::Min(260, $size.Height + 6)
$b.SetBounds(14, 40, $w - 28, $bh)
$f.Controls.Add($b)

$y = 40 + $bh + 10
$close = New-Object System.Windows.Forms.Button
$close.Text = 'Закрити'; $close.FlatStyle = 'Flat'; $close.ForeColor = [System.Drawing.Color]::White; $close.SetBounds($w - 114, $y, 100, 30)
$close.Add_Click({ $f.Close() })
$f.Controls.Add($close)
if ($url) {
  $open = New-Object System.Windows.Forms.Button
  $open.Text = 'Транзакція'; $open.FlatStyle = 'Flat'; $open.ForeColor = [System.Drawing.Color]::White; $open.SetBounds($w - 224, $y, 100, 30)
  $open.Add_Click({ Start-Process $url })
  $f.Controls.Add($open)
}
$h = $y + 42
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$f.SetBounds($area.Right - $w - 12, [Math]::Max($area.Top, $area.Bottom - ($h + 10) * ($slot + 1)), $w, $h)
try { [System.Media.SystemSounds]::Asterisk.Play() } catch {}
[System.Windows.Forms.Application]::Run($f)
