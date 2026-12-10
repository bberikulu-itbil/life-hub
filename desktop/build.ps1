# Builds K2Life.ai for Windows with the C# compiler that ships with .NET Framework 4.8 (nothing to install).
#   powershell -ExecutionPolicy Bypass -File desktop\build.ps1 -Restore   # first time: fetches the WebView2 SDK from NuGet
#   powershell -ExecutionPolicy Bypass -File desktop\build.ps1 -Notes "Не өзгерді"
# Output: desktop\dist\K2Life\ (the app), desktop\K2Life-win-<version>.zip and desktop\version.json.
# Publishing = committing the zip and version.json: installed apps find the new version and offer «Жаңарту».
param([switch]$Restore, [string]$Notes = "")
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$lib = Join-Path $here "lib"
$obj = Join-Path $here "obj"
$dist = Join-Path $here "dist\K2Life"
$src = Join-Path $here "src\K2Life.cs"
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$version = [regex]::Match((Get-Content $src -Raw), 'const string Version = "([\d.]+)"').Groups[1].Value
if (-not $version) { throw "Version not found in K2Life.cs" }

# ---------- WebView2 SDK (Microsoft.Web.WebView2 from nuget.org) ----------
$need = "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll"
if ($Restore -or ($need | Where-Object { -not (Test-Path (Join-Path $lib $_)) })) {
  if (-not $Restore) { throw "WebView2 SDK is missing in desktop\lib: run with -Restore once." }
  $index = Invoke-RestMethod "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/index.json"
  $sdk = ($index.versions | Where-Object { $_ -notmatch "-" } | Select-Object -Last 1)
  $pkg = Join-Path $obj "webview2.$sdk.nupkg"
  New-Item -ItemType Directory -Force $obj, $lib | Out-Null
  Write-Host "WebView2 SDK $sdk"
  Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$sdk/microsoft.web.webview2.$sdk.nupkg" -OutFile $pkg -UseBasicParsing
  $x = Join-Path $obj "webview2"
  if (Test-Path $x) { Remove-Item -Recurse -Force $x }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($pkg, $x)
  $net = Get-ChildItem (Join-Path $x "lib") -Directory | Where-Object { $_.Name -like "net4*" } | Sort-Object Name | Select-Object -Last 1
  Copy-Item (Join-Path $net.FullName "Microsoft.Web.WebView2.Core.dll"), (Join-Path $net.FullName "Microsoft.Web.WebView2.WinForms.dll") $lib -Force
  Copy-Item (Join-Path $x "runtimes\win-x64\native\WebView2Loader.dll") $lib -Force
}

# ---------- the icon: the logo drawn with GDI+ (brand/logos/lifehub.svg) ----------
Add-Type -AssemblyName System.Drawing
function Logo([int]$size) {
  $bmp = New-Object Drawing.Bitmap $size, $size
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = "AntiAlias"; $g.PixelOffsetMode = "HighQuality"
  $k = $size / 512.0
  $r = 116 * $k; $d = 2 * $r; $w = $size - 1
  $path = New-Object Drawing.Drawing2D.GraphicsPath
  $path.AddArc(0, 0, $d, $d, 180, 90); $path.AddArc($w - $d, 0, $d, $d, 270, 90)
  $path.AddArc($w - $d, $w - $d, $d, $d, 0, 90); $path.AddArc(0, $w - $d, $d, $d, 90, 90); $path.CloseFigure()
  $rect = New-Object Drawing.RectangleF 0, 0, $size, $size
  $g.FillPath((New-Object Drawing.Drawing2D.LinearGradientBrush $rect, ([Drawing.ColorTranslator]::FromHtml("#5a6276")), ([Drawing.ColorTranslator]::FromHtml("#2b3142")), 45), $path)
  $sheen = New-Object Drawing.Drawing2D.LinearGradientBrush $rect, ([Drawing.Color]::FromArgb(87, 255, 255, 255)), ([Drawing.Color]::FromArgb(0, 255, 255, 255)), 45
  $blend = New-Object Drawing.Drawing2D.Blend 3; $blend.Positions = [single[]](0, 0.42, 1); $blend.Factors = [single[]](0, 1, 1); $sheen.Blend = $blend # white .34 → 0 at 42 %
  $g.FillPath($sheen, $path)
  $u = 10.6667 * $k
  $P = { param($cx, $cy) New-Object Drawing.PointF ((128 * $k) + $cx * $u), ((128 * $k) + $cy * $u) }
  $dot = { param($cx, $cy, $rad, $color) $c = & $P $cx $cy; $g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($color))), $c.X - $rad * $u, $c.Y - $rad * $u, 2 * $rad * $u, 2 * $rad * $u) }
  $pen = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(140, 255, 255, 255)), ([single](1.6 * $u))
  $pen.StartCap = "Round"; $pen.EndCap = "Round"
  $spokes = @(@(12, 7.6, 12, 6.3, 12, 4, "#6d93f2"), @(15.81, 9.8, 16.94, 9.15, 18.93, 8, "#a58cff"), @(15.81, 14.2, 16.94, 14.85, 18.93, 16, "#ff7aa6"),
    @(12, 16.4, 12, 17.7, 12, 20, "#ff9152"), @(8.19, 14.2, 7.06, 14.85, 5.07, 16, "#4cc595"), @(8.19, 9.8, 7.06, 9.15, 5.07, 8, "#4cc3d4"))
  foreach ($s in $spokes) { $a = & $P $s[0] $s[1]; $b = & $P $s[2] $s[3]; $g.DrawLine($pen, $a, $b); & $dot $s[4] $s[5] 2.4 $s[6] }
  & $dot 12 12 3.1 "#ffffff"
  $g.Dispose()
  $ms = New-Object IO.MemoryStream; $bmp.Save($ms, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
  return ,$ms.ToArray()
}
New-Item -ItemType Directory -Force $obj | Out-Null
$sizes = 16, 24, 32, 48, 64, 256
$pngs = $sizes | ForEach-Object { ,(Logo $_) }
$ico = New-Object IO.MemoryStream; $bw = New-Object IO.BinaryWriter $ico
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $s = $sizes[$i]; $n = $pngs[$i].Length
  $bw.Write([byte]($s % 256)); $bw.Write([byte]($s % 256)); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$n); $bw.Write([uint32]$offset); $offset += $n
}
foreach ($p in $pngs) { $bw.Write($p) }
[IO.File]::WriteAllBytes((Join-Path $obj "app.ico"), $ico.ToArray())

# ---------- compile ----------
if (Test-Path $dist) { Remove-Item -Recurse -Force $dist }
New-Item -ItemType Directory -Force $dist | Out-Null
$refs = "System.dll", "System.Core.dll", "System.Drawing.dll", "System.Windows.Forms.dll", "System.Web.Extensions.dll", "System.IO.Compression.dll",
  "System.IO.Compression.FileSystem.dll", "Microsoft.VisualBasic.dll", "Microsoft.CSharp.dll", (Join-Path $lib "Microsoft.Web.WebView2.Core.dll"), (Join-Path $lib "Microsoft.Web.WebView2.WinForms.dll")
& $csc /nologo /target:winexe /platform:x64 /optimize+ /utf8output "/out:$(Join-Path $dist 'K2Life.exe')" "/win32icon:$(Join-Path $obj 'app.ico')" ($refs | ForEach-Object { "/r:$_" }) $src
if ($LASTEXITCODE) { throw "csc failed" }
Copy-Item (Join-Path $lib "*.dll") $dist

# ---------- package and feed ----------
Get-ChildItem $here -Filter "K2Life-win-*.zip" | Remove-Item
$zipName = "K2Life-win-$version.zip"
$zip = Join-Path $here $zipName
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($dist, $zip)
$sha = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
$feed = [ordered]@{ version = $version; zip = "desktop/$zipName"; sha256 = $sha; notes = $Notes; size = (Get-Item $zip).Length }
[IO.File]::WriteAllText((Join-Path $here "version.json"), ($feed | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
Write-Host "K2Life.ai $version -> $zip ($([math]::Round((Get-Item $zip).Length / 1KB)) KB)"
