# 從 DailySentence.js 抽出背景繪圖段落，產生電腦用的 preview.html
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$js = [IO.File]::ReadAllText("$dir\DailySentence.js", [Text.Encoding]::UTF8)
$m = [regex]::Match($js, '(?s)// ==== SCENE START ====(.*?)// ==== SCENE END ====')
if (-not $m.Success) { throw "DailySentence.js 找不到 SCENE START/END 標記" }
$tpl = [IO.File]::ReadAllText("$dir\preview_template.html", [Text.Encoding]::UTF8)
$out = $tpl.Replace('/*__SCENE_CODE__*/', $m.Groups[1].Value)
[IO.File]::WriteAllText("$dir\preview.html", $out, (New-Object Text.UTF8Encoding $false))
"已產生 $dir\preview.html"
