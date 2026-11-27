$baseDir = "assets\backgrounds"
$pages = @("landing", "projetos", "contato", "sobre", "blog", "contrate-me")

$map = @{
    "projetos" = "bg-gosick.jpg"
    "contato" = "bg-kon.jpg"
    "blog" = "bg-abyss.jpg"
    "contrate-me" = "bg-contrate.jpg"
}

$rasterExts = @('.jpg', '.jpeg', '.png', '.webp')
$passthroughExts = @('.gif', '.mp4', '.webm', '.ogv', '.m4v', '.mov', '.avif')

foreach ($p in $pages) {
    foreach ($sub in @("desktop", "mobile")) {
        foreach ($tier in @("avif", "webp", "original")) {
            $dir = Join-Path $baseDir "$p\$sub\$tier"
            if (-not (Test-Path $dir)) {
                New-Item -ItemType Directory -Path $dir -Force | Out-Null
            }
        }
    }

    # Se original/desktop estiver vazio, popula com o wallpaper canônico correspondente
    $desktopOrigDir = Join-Path $baseDir "$p\desktop\original"
    $existing = Get-ChildItem -Path $desktopOrigDir -File -ErrorAction SilentlyContinue
    if ($existing.Count -eq 0 -and $map.ContainsKey($p)) {
        $file = $map[$p]
        $stem = [System.IO.Path]::GetFileNameWithoutExtension($file)
        $srcOrig = "assets\wallpapers\original\$file"
        $srcAvif = "assets\wallpapers\avif\$stem.avif"
        $srcWebp = "assets\wallpapers\webp\$stem.webp"
        if (Test-Path $srcOrig) { Copy-Item $srcOrig (Join-Path $desktopOrigDir $file) -Force }
        if (Test-Path $srcAvif) { Copy-Item $srcAvif (Join-Path $baseDir "$p\desktop\avif\$stem.avif") -Force }
        if (Test-Path $srcWebp) { Copy-Item $srcWebp (Join-Path $baseDir "$p\desktop\webp\$stem.webp") -Force }
    }

    # Se usuário soltou arquivos soltos direto em desktop/ ou mobile/, organiza em original/ e converte via Python se disponível
    foreach ($sub in @("desktop", "mobile")) {
        $subDir = Join-Path $baseDir "$p\$sub"
        $looseFiles = Get-ChildItem -Path $subDir -File -ErrorAction SilentlyContinue
        foreach ($lf in $looseFiles) {
            $destOrig = Join-Path $subDir "original\$($lf.Name)"
            Move-Item $lf.FullName $destOrig -Force
        }
    }
}

# Tenta gerar AVIF/WebP faltantes caso Pillow esteja instalado
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if ($pyCmd) {
    $pyCode = @'
from pathlib import Path
try:
    from PIL import Image, ImageOps
except ImportError:
    raise SystemExit(0)

root = Path("assets/backgrounds")
for page_dir in root.iterdir():
    if not page_dir.is_dir(): continue
    for dev in ("desktop", "mobile"):
        orig_dir = page_dir / dev / "original"
        avif_dir = page_dir / dev / "avif"
        webp_dir = page_dir / dev / "webp"
        if not orig_dir.is_dir(): continue
        for src in orig_dir.iterdir():
            if not src.is_file() or src.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
                continue
            avif_out = avif_dir / f"{src.stem}.avif"
            webp_out = webp_dir / f"{src.stem}.webp"
            if avif_out.is_file() and webp_out.is_file():
                continue
            try:
                with Image.open(src) as im_raw:
                    im = ImageOps.exif_transpose(im_raw)
                    alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
                    enc = im.convert("RGBA" if alpha else "RGB")
                    if im.mode in ("L", "LA", "P"):
                        enc.info.pop("icc_profile", None)
                    if not avif_out.is_file(): enc.save(avif_out, format="AVIF", quality=62, speed=6)
                    if not webp_out.is_file(): enc.save(webp_out, format="WEBP", quality=82, method=6)
            except Exception as exc:
                print(f"Aviso ao converter {src}: {exc}")
'@
    $pyCode | python -
}

$manifest = @{}
foreach ($p in $pages) {
    $manifest[$p] = @{}
    foreach ($sub in @("desktop", "mobile")) {
        $origDir = Join-Path $baseDir "$p\$sub\original"
        $avifDir = Join-Path $baseDir "$p\$sub\avif"
        $webpDir = Join-Path $baseDir "$p\$sub\webp"
        $entries = @()
        if (Test-Path $origDir) {
            $files = Get-ChildItem -Path $origDir -File | Where-Object {
                ($rasterExts -contains $_.Extension.ToLower()) -or ($passthroughExts -contains $_.Extension.ToLower())
            } | Sort-Object Name
            foreach ($f in $files) {
                $stem = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
                $entry = [ordered]@{ orig = $f.Name }
                if (Test-Path (Join-Path $avifDir "$stem.avif")) { $entry.avif = "$stem.avif" }
                if (Test-Path (Join-Path $webpDir "$stem.webp")) { $entry.webp = "$stem.webp" }
                $entries += $entry
            }
        }
        $manifest[$p][$sub] = @($entries)
    }
}

$jsonOut = $manifest | ConvertTo-Json -Depth 5
$utf8NoBom = New-Object System.Text.UTF8Encoding $false
$manifestPath = [System.IO.Path]::GetFullPath((Join-Path $baseDir "manifest.json"))
[System.IO.File]::WriteAllText($manifestPath, $jsonOut + "`n", $utf8NoBom)
Write-Host "Manifesto gerado com sucesso!"
