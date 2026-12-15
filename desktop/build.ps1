$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force bin,lib | Out-Null
if (!(Test-Path 'lib/sdk/lib/net462/Microsoft.Web.WebView2.WinForms.dll')) {
    $package='lib/sdk.zip'
    $sha='911A472128C82AC8BAA0C486C23342CC9DD6E7DC50D754E676726642CA065C60'
    if (!(Test-Path $package)) {
        Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3650.58/microsoft.web.webview2.1.0.3650.58.nupkg' -OutFile $package -UseBasicParsing
    }
    if ((Get-FileHash $package -Algorithm SHA256).Hash -ne $sha) {throw 'SDK checksum mismatch'}
    Expand-Archive $package -DestinationPath lib/sdk -Force
}
$lib='lib/sdk/lib/net462'
Copy-Item "$lib/Microsoft.Web.WebView2.Core.dll","$lib/Microsoft.Web.WebView2.WinForms.dll","lib/sdk/runtimes/win-x64/native/WebView2Loader.dll","lib/sdk/LICENSE.txt","lib/sdk/NOTICE.txt" -Destination bin -Force
Add-Type -AssemblyName System.Drawing
$b=[Drawing.Bitmap]::new(64,64)
$g=[Drawing.Graphics]::FromImage($b)
$g.SmoothingMode='AntiAlias'
$g.Clear([Drawing.Color]::Transparent)
$brush=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(0,122,255))
$g.FillEllipse($brush,1,1,62,62)
$pen=[Drawing.Pen]::new([Drawing.Color]::White,4)
$pen.LineJoin='Round'
$g.DrawRectangle($pen,15,18,34,30)
$g.DrawLine($pen,15,26,49,26)
$g.DrawLines($pen,[Drawing.Point[]]@([Drawing.Point]::new(24,36),[Drawing.Point]::new(30,41),[Drawing.Point]::new(40,31)))
$ico=[Drawing.Icon]::FromHandle($b.GetHicon())
$stream=[IO.File]::Create("$PSScriptRoot/workspace.ico")
$ico.Save($stream);$stream.Close();$g.Dispose();$b.Dispose()
& "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /win32icon:workspace.ico /out:bin/PersonalWorkspace.exe /reference:bin/Microsoft.Web.WebView2.Core.dll /reference:bin/Microsoft.Web.WebView2.WinForms.dll Workspace.cs
if($LASTEXITCODE){throw 'Compilation failed'}
