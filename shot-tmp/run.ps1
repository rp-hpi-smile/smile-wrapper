param([string]$Id, [string]$Out = 'C:\Users\james_ng2\Repositories\smile-wrapper\shot-tmp\summary-view.png', [string]$Size = '1366,2800')
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
$u = 'http://localhost:5198/harness.html?id=' + [uri]::EscapeDataString($Id)
$T = $env:TEMP
$tmp = Join-Path $T ('smile-edge-' + [guid]::NewGuid())
$p = Start-Process $edge -ArgumentList '--headless=new', '--disable-gpu', "--user-data-dir=$tmp", '--virtual-time-budget=20000', '--dump-dom', $u -RedirectStandardOutput "$T\shot-dom.html" -RedirectStandardError "$T\shot-dom.err" -PassThru -NoNewWindow
$p | Wait-Process -Timeout 60
$d = (Get-Content "$T\shot-dom.html" -Raw) -replace '(?s)<style.*?</style>', ''
$i = $d.IndexOf('<div id="summary-app">')
$d.Substring($i, [Math]::Min(1500, $d.Length - $i)) | Out-File "$T\shot-dom.short.txt" -Encoding utf8
$tmp2 = Join-Path $T ('smile-edge-' + [guid]::NewGuid())
$p2 = Start-Process $edge -ArgumentList '--headless=new', '--disable-gpu', '--hide-scrollbars', "--user-data-dir=$tmp2", "--window-size=$Size", '--virtual-time-budget=20000', "--screenshot=$Out", $u -PassThru -NoNewWindow
$p2 | Wait-Process -Timeout 60
