# Ã¦Å“Â¬Ã¥Å“Â°Ã¦Å¾â€žÃ¥Â»Âº YXL Ã¥â€°ÂÃ§Â«Â¯Ã¥Â¹Â¶Ã¦â€°â€œÃ¥Å’â€¦ .nextÃ¯Â¼Ë†Ã§Â¦Â»Ã§ÂºÂ¿Ã¥Â­â€”Ã¤Â½â€œ hackÃ¯Â¼Å’Ã©ÂÂ¿Ã¥â€¦Â Google Fonts Ã¦Å¾â€žÃ¥Â»ÂºÃ©ËœÂ»Ã¥Â¡Å¾Ã¯Â¼â€°
$ErrorActionPreference = 'Stop'
Set-Location 'D:\WorkBuddy\2026-12-08-23-15-49\src-live'
$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$buildDir = ".nextbuild-$stamp"
$layout = 'app\layout.tsx'
$backup = "..\.tmp\layout.tsx.fontbak-$stamp"
$log = "..\.tmp\local-build-photowall.log"
$tgz = "..\.tmp\next-photowall-v2.tgz"

Write-Output "=== backup layout -> $backup ==="
Copy-Item $layout $backup -Force

try {
  Write-Output "=== patch layout: drop Noto_Serif_SC ==="
  $c = Get-Content $layout -Raw
  $c = $c -replace 'import \{[^}]*\} from "next/font/google";\r?\n', ''
  $c = $c -replace '(?s)const geistSans = Geist\(\{.*?\}\);\r?\n\r?\n', ''
  $c = $c -replace '(?s)const geistMono = Geist_Mono\(\{.*?\}\);\r?\n\r?\n', ''
  $c = $c -replace '(?s)const notoSerifSC = Noto_Serif_SC\(\{.*?\}\);\r?\n\r?\n', ''
  $cls = 'className={`'+'${geistSans.variable} ${geistMono.variable} ${notoSerifSC.variable} h-full antialiased'+'`}'
  $c = $c.Replace($cls, 'className="h-full antialiased"')
  Set-Content $layout -Value $c -Encoding utf8

  Write-Output "=== build into $buildDir (webpack) ==="
  $env:NEXT_DIST_DIR = $buildDir
  $env:NEXT_TELEMETRY_DISABLED = '1'
  $env:NODE_OPTIONS = '--max-old-space-size=4096'
  $start = Get-Date
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  cmd /c "node .\node_modules\next\dist\bin\next build --webpack > `"$log`" 2>&1"
  $rc = $LASTEXITCODE
  $ErrorActionPreference = $prevEap
  $elapsed = [int]((Get-Date) - $start).TotalSeconds
  Write-Output "build_rc=$rc elapsed=${elapsed}s"
  if ($rc -ne 0) {
    Get-Content $log -Tail 30
    throw "build failed rc=$rc"
  }
}
finally {
  Write-Output "=== restore layout ==="
  Copy-Item $backup $layout -Force
}

$buildIdPath = Join-Path $buildDir 'BUILD_ID'
if (-not (Test-Path $buildIdPath)) { throw "BUILD_ID not found" }
$buildId = (Get-Content $buildIdPath -Raw).Trim()
Write-Output "BUILD_ID=$buildId"

Write-Output "=== pack tarball ==="
if (Test-Path $tgz) { Remove-Item $tgz -Force }
tar -czf $tgz --exclude "cache" -C $buildDir .
$size = [Math]::Round((Get-Item $tgz).Length / 1MB, 2)
Write-Output "tarball=$tgz size=${size}MB"
Write-Output "=== last build log lines ==="
Get-Content $log -Tail 8



