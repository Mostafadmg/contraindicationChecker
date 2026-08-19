param(
  [Parameter(Mandatory = $true)][string]$DocxPath,
  [Parameter(Mandatory = $true)][string]$OutPath
)

$zipPath = Join-Path $env:TEMP ("docx-extract-" + [guid]::NewGuid().ToString() + ".zip")
$extractDir = Join-Path $env:TEMP ("docx-extract-" + [guid]::NewGuid().ToString())

Copy-Item -LiteralPath $DocxPath -Destination $zipPath -Force
Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force

$xmlPath = Join-Path $extractDir "word\document.xml"
$xml = [xml](Get-Content -LiteralPath $xmlPath -Raw)
$ns = New-Object System.Xml.XmlNamespaceManager($xml.NameTable)
$ns.AddNamespace("w", "http://schemas.openxmlformats.org/wordprocessingml/2006/main")

$paras = $xml.SelectNodes("//w:p", $ns)
$sb = New-Object System.Text.StringBuilder
foreach ($p in $paras) {
  $texts = $p.SelectNodes(".//w:t", $ns)
  $line = ($texts | ForEach-Object { $_."#text" }) -join ""
  [void]$sb.AppendLine($line)
}

$text = $sb.ToString()
Set-Content -LiteralPath $OutPath -Value $text -Encoding UTF8
Write-Output ("CHARS=" + $text.Length)
Write-Output ("LINES=" + (($text -split "`n").Count))

Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $extractDir -Recurse -Force -ErrorAction SilentlyContinue
