param(
    [string]$Version = "",
    [string]$Notes = "例行更新與優化"
)

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

# Enforce personal ty4EXE credential from Git Credential Manager so work accounts are never used
$credLines = "protocol=https`nhost=github.com`n" | git credential-manager get
$pwLine = $credLines | Where-Object { $_ -like "password=*" } | Select-Object -First 1
$prevGhToken = $env:GH_TOKEN
if ($pwLine) {
    $env:GH_TOKEN = $pwLine.Substring(9).Trim()
}

$ghUser = (gh api user --jq '.login' 2>$null)
if ($ghUser -ne "ty4EXE") {
    $env:GH_TOKEN = $prevGhToken
    throw "GitHub 憑證並非個人帳號 ty4EXE（目前偵測：$ghUser），已中止發佈。"
}

$pkgPath = Join-Path $projectRoot "package.json"
$pkgRaw = Get-Content $pkgPath -Raw
$pkgObj = $pkgRaw | ConvertFrom-Json

if (-not [string]::IsNullOrWhiteSpace($Version)) {
    $cleanVer = $Version.Trim().TrimStart("v", "V")
    if ($cleanVer -notmatch '^\d+\.\d+\.\d+$') {
        throw "版號格式錯誤：請使用 SemVer 格式，例如 0.1.1（目前輸入：$Version）"
    }
    $updatedPkg = [regex]::Replace($pkgRaw, '"version"\s*:\s*"[^"]+"', "`"version`": `"$cleanVer`"", 1)
    [System.IO.File]::WriteAllText($pkgPath, $updatedPkg, [System.Text.UTF8Encoding]::new($false))
    $targetVersion = $cleanVer
    Write-Host "[Release] Bumped package.json version -> $targetVersion"
} else {
    $targetVersion = $pkgObj.version
    Write-Host "[Release] Using current package.json version -> $targetVersion"
}

$tag = "v$targetVersion"

Write-Host "[1/5] Running vitest unit tests..."
npm test
if ($LASTEXITCODE -ne 0) { throw "Tests failed; aborting release." }

Write-Host "[2/5] Building portable & update zip packages..."
& (Join-Path $PSScriptRoot "package-portable.ps1")
if ($LASTEXITCODE -ne 0) { throw "Packaging failed." }

$fullZip = Join-Path $projectRoot "release\ARAM-Helper-Portable-win-x64.zip"
$updateZip = Join-Path $projectRoot "release\ARAM-Helper-Update-win-x64.zip"
if (-not (Test-Path $fullZip) -or -not (Test-Path $updateZip)) {
    throw "Expected release zip artifacts were not produced."
}

Write-Host "[3/5] Committing and pushing git changes..."
git add -A
$pending = git status --porcelain
if ($pending) {
    git commit -m "chore(release): $tag - $Notes"
}
git push origin HEAD
if ($LASTEXITCODE -ne 0) { throw "git push failed." }

Write-Host "[4/5] Ensuring git tag $tag..."
$existingTag = git tag -l $tag
if (-not $existingTag) {
    git tag $tag
    git push origin $tag
}

Write-Host "[5/5] Publishing GitHub Release $tag..."
try {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $null = gh release view $tag -R ty4EXE/aram-helper 2>$null
    $relExists = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = $prevEap
    if ($relExists) {
        gh release upload $tag $fullZip $updateZip -R ty4EXE/aram-helper --clobber
        gh release edit $tag -R ty4EXE/aram-helper --title "ARAM Helper $tag" --notes $Notes
    } else {
        gh release create $tag $fullZip $updateZip -R ty4EXE/aram-helper --title "ARAM Helper $tag" --notes $Notes
    }
    if ($LASTEXITCODE -ne 0) { throw "GitHub release command failed with exit code $LASTEXITCODE" }
}
finally {
    $env:GH_TOKEN = $prevGhToken
}

Write-Host "Release $tag published successfully!"
