param(
    [string]$CommitMessage = ""
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

Write-Host "=== [1/5] Sinkronisasi branch main dari GitHub ===" -ForegroundColor Cyan
git pull --rebase origin main
if ($LASTEXITCODE -ne 0) {
    throw "git pull gagal. Pastikan tidak ada konflik sebelum menjalankan ulang."
}

Write-Host "`n=== [2/5] Memproses data mentah -> data siap pakai (build_spti_dataset.py) ===" -ForegroundColor Cyan
python scripts/build_spti_dataset.py
if ($LASTEXITCODE -ne 0) {
    throw "build_spti_dataset.py gagal. Push dibatalkan demi keamanan data."
}

Write-Host "`n=== [3/5] Validasi kualitas & paritas angka (validate_spti_data.py) ===" -ForegroundColor Cyan
python scripts/validate_spti_data.py
if ($LASTEXITCODE -ne 0) {
    throw "validate_spti_data.py gagal. Periksa pesan error di atas; push dibatalkan."
}

Write-Host "`n=== [4/5] Cek perubahan & push otomatis ke GitHub main ===" -ForegroundColor Cyan
git add data/ dashboard/public/data/ docs/data_sources/ metadata/
$changed = git diff --cached --name-only

if (-not $changed) {
    Write-Host "Tidak ada perubahan data baru untuk di-push. Semua data sudah paling baru." -ForegroundColor Yellow
} else {
    if (-not $CommitMessage) {
        $ts = Get-Date -Format "yyyy-MM-dd HH:mm"
        $CommitMessage = "data(spti): auto-rebuild and sync processed dataset ($ts WIB)"
    }
    git commit -m $CommitMessage
    if ($LASTEXITCODE -ne 0) { throw "git commit gagal." }

    git push origin main
    if ($LASTEXITCODE -ne 0) { throw "git push gagal. Pastikan sudah login via 'gh auth login'." }
    Write-Host "Berhasil push ke GitHub main!" -ForegroundColor Green
}

Write-Host "`n=== [5/5] Verifikasi live endpoint Vercel ===" -ForegroundColor Cyan
try {
    $meta = Invoke-RestMethod -Uri "https://dashboard-sti.vercel.app/api/transit-data?mode=spti&meta=1" -TimeoutSec 15
    Write-Host ("Vercel Live Status : mode={0} | sha={1} | repo={2}/{3}" -f $meta.sync.mode, $meta.sync.commitSha, $meta.sync.owner, $meta.sync.repo) -ForegroundColor Green
} catch {
    Write-Host "Peringatan: gagal mengecek endpoint Vercel (cek koneksi internet). Data di GitHub tetap aman." -ForegroundColor Yellow
}

Write-Host "`nSelesai! Web Vercel (https://dashboard-sti.vercel.app/) dan Google Colab otomatis memakai data terbaru." -ForegroundColor Green
