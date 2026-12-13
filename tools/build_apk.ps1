param(
  [string]$VersionLabel = "1.0.4"
)

$ErrorActionPreference = "Stop"

$env:JAVA_HOME = "D:\Tools\jdk-21"
$env:ANDROID_HOME = "D:\Tools\Android\Sdk"
$env:ANDROID_SDK_ROOT = "D:\Tools\Android\Sdk"
$env:GRADLE_USER_HOME = "D:\Tools\GradleHome"
$env:GRADLE_OPTS = "-Djava.net.preferIPv4Stack=true"
$env:ANDROID_USER_HOME = "D:\Tools\AndroidHome"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
  npx.cmd cap sync android
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  Push-Location (Join-Path $repoRoot "android")
  try {
    $gradleExe = if (Test-Path "D:\Tools\gradle-8.11.1\bin\gradle.bat") {
      "D:\Tools\gradle-8.11.1\bin\gradle.bat"
    } else {
      ".\gradlew.bat"
    }
    & $gradleExe assembleRelease --no-daemon "-Dorg.gradle.java.home=D:/Tools/jdk-21"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } finally {
    Pop-Location
  }

  $builtApk = Join-Path $repoRoot "android\app\build\outputs\apk\release\app-release.apk"
  if (-not (Test-Path $builtApk)) {
    throw "Expected signed APK not found at $builtApk"
  }

  $releaseDir = Join-Path $repoRoot "releases"
  New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
  $outApk = Join-Path $releaseDir "ExamOdia-v$VersionLabel.apk"
  Copy-Item -Force $builtApk $outApk

  $publicDownloadsDir = Join-Path $repoRoot "public\downloads"
  New-Item -ItemType Directory -Force -Path $publicDownloadsDir | Out-Null
  Copy-Item -Force $builtApk (Join-Path $publicDownloadsDir "ExamOdia.apk")

  $apksigner = "D:\Tools\Android\Sdk\build-tools\35.0.0\apksigner.bat"
  if (Test-Path $apksigner) {
    & $apksigner verify --print-certs $outApk
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }

  $sizeMb = [math]::Round((Get-Item $outApk).Length / 1MB, 2)
  Write-Output "APK_READY: $outApk ($sizeMb MB)"
} finally {
  Pop-Location
}
