$ErrorActionPreference = 'Stop'
# Registers the hourly Windows task "CSI Whale Alerts" (runs alerts.js) as a copy of "CSI Whale Watch". Changes no other task.
# Started with "Run with PowerShell" the window would close at once, so it always waits for Enter and explains errors in Ukrainian.
try {
  if (-not (Get-ScheduledTask -TaskName 'CSI Whale Watch' -ErrorAction SilentlyContinue)) { throw 'немає завдання «CSI Whale Watch», за зразком якого створюється нове. Спершу налаштуйте щоденний звіт (README_UA.md, розділ про запуск).' }
  $src = Export-ScheduledTask -TaskName 'CSI Whale Watch'
  [xml]$x = $src
  $ns = New-Object System.Xml.XmlNamespaceManager($x.NameTable)
  $ns.AddNamespace('t', 'http://schemas.microsoft.com/windows/2004/02/mit/task')
  $x.SelectSingleNode('//t:RegistrationInfo/t:URI', $ns).InnerText = '\CSI Whale Alerts'
  $x.SelectSingleNode('//t:RegistrationInfo/t:Description', $ns).InnerText = 'CSI: щогодинна перевірка великих гаманців і сповіщення, коли щось незвичне (лише інформація, нічого не купує і не продає)'
  $argNode = $x.SelectSingleNode('//t:Actions/t:Exec/t:Arguments', $ns)
  $argNode.InnerText = $argNode.InnerText.Replace('\whales\auto_update.js', '\whales\alerts.js')
  if ($argNode.InnerText -notmatch 'alerts\.js') { throw 'у завданні «CSI Whale Watch» не знайдено запуску whales\auto_update.js, тому не вдалося підставити alerts.js.' }
  $set = $x.SelectSingleNode('//t:Settings', $ns)
  $set.SelectSingleNode('t:ExecutionTimeLimit', $ns).InnerText = 'PT15M'
  $set.SelectSingleNode('t:MultipleInstancesPolicy', $ns).InnerText = 'IgnoreNew'
  $set.SelectSingleNode('t:StartWhenAvailable', $ns).InnerText = 'true'
  # trigger: every hour, indefinitely, from the next full hour
  $trg = $x.SelectSingleNode('//t:Triggers', $ns)
  $trg.RemoveAll()
  $next = (Get-Date).Date.AddHours((Get-Date).Hour + 1)
  $tt = $x.CreateElement('TimeTrigger', $x.DocumentElement.NamespaceURI)
  $rep = $x.CreateElement('Repetition', $x.DocumentElement.NamespaceURI)
  $int = $x.CreateElement('Interval', $x.DocumentElement.NamespaceURI); $int.InnerText = 'PT1H'
  $sib = $x.CreateElement('StopAtDurationEnd', $x.DocumentElement.NamespaceURI); $sib.InnerText = 'false'
  [void]$rep.AppendChild($int); [void]$rep.AppendChild($sib)
  $sb = $x.CreateElement('StartBoundary', $x.DocumentElement.NamespaceURI); $sb.InnerText = $next.ToString('yyyy-MM-ddTHH:mm:ss')
  $en = $x.CreateElement('Enabled', $x.DocumentElement.NamespaceURI); $en.InnerText = 'true'
  [void]$tt.AppendChild($rep); [void]$tt.AppendChild($sb); [void]$tt.AppendChild($en)
  [void]$trg.AppendChild($tt)
  Register-ScheduledTask -TaskName 'CSI Whale Alerts' -Xml $x.OuterXml | Out-Null
  $t = Get-ScheduledTask -TaskName 'CSI Whale Alerts'
  $i = Get-ScheduledTaskInfo -TaskName 'CSI Whale Alerts'
  'Готово: завдання «CSI Whale Alerts» створено.'
  "Стан: $($t.State)"
  "Що запускає: $($t.Actions[0].Execute) $($t.Actions[0].Arguments)"
  "Коли: з $($t.Triggers[0].StartBoundary), кожні $($t.Triggers[0].Repetition.Interval)"
  "Обмеження часу: $($t.Settings.ExecutionTimeLimit); другий запуск поверх першого: $($t.Settings.MultipleInstances); пропущений запуск після ввімкнення: $($t.Settings.StartWhenAvailable)"
  "Наступний запуск: $($i.NextRunTime)"
} catch {
  'Не вдалося створити завдання: ' + $_.Exception.Message
}
[void](Read-Host 'Натисніть Enter, щоб закрити')
