# Clears the read-only mark from generated build folders, which stops Gradle with "AccessDenied" or
# "Unable to delete directory". Run it just before a build. Deletes nothing and touches no source.
#   powershell -ExecutionPolicy Bypass -File app\tools\unlock-build.ps1
$app = Split-Path $PSScriptRoot
$readOnly = [IO.FileAttributes]::ReadOnly
$dirs = @("$app\android\app\build", "$app\android\app\.cxx", "$app\android\build", "$app\modules\saics-player\android\build")
$dirs += Get-ChildItem "$app\node_modules", "$app\node_modules\@*" -Directory |
  ForEach-Object { "$($_.FullName)\android\build"; "$($_.FullName)\android\.cxx" }
$n = 0
foreach ($d in $dirs | Where-Object { Test-Path -LiteralPath $_ }) {
  @(Get-Item -LiteralPath $d -Force) + @(Get-ChildItem -LiteralPath $d -Recurse -Directory -Force -ErrorAction SilentlyContinue) |
    Where-Object { $_.Attributes -band $readOnly } |
    ForEach-Object { $_.Attributes = $_.Attributes -band (-bnot $readOnly); $n++ }
}
"$n folders unlocked"
