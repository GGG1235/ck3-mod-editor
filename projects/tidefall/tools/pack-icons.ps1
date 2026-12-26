# Transcode the eight cells of the original RGBA sprite atlas to CK3's 120px BGRA DDS layout.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'work/resources/gfx/interface/icons/traits'
New-Item -Path $out -ItemType Directory -Force | Out-Null
$realms = Get-Content -LiteralPath "$PSScriptRoot/realms.json" -Raw -Encoding utf8 | ConvertFrom-Json
$sheet = [Drawing.Bitmap]::new("$root/art/seals.png")
try {
    if ($sheet.Width -ne 2*$sheet.Height -or $realms.Count -ne 8) { throw 'Expected a 4x2 square tile atlas.' }
    $step = $sheet.Width / 4
    $dst = [Drawing.Rectangle]::new(0, 0, 120, 120)
    foreach ($r in $realms) {
        $x = [single](($r.index % 4) * $step)
        $y = [single]([Math]::Floor($r.index / 4) * $step)
        $bitmap = [Drawing.Bitmap]::new(120, 120, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $canvas = [Drawing.Graphics]::FromImage($bitmap)
        try {
            $canvas.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $canvas.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
            $canvas.DrawImage($sheet, $dst, $x, $y, [single]$step, [single]$step, [Drawing.GraphicsUnit]::Pixel)
            $canvas.Flush()
            $pixels = [byte[]]::new(57600)
            $data = $bitmap.LockBits($dst, [Drawing.Imaging.ImageLockMode]::ReadOnly, $bitmap.PixelFormat)
            try { [Runtime.InteropServices.Marshal]::Copy($data.Scan0, $pixels, 0, $pixels.Length) }
            finally { $bitmap.UnlockBits($data) }
            $header = @(0x20534444,124,0x100f,120,120,480,0,0) + (@(0)*11) +
                      @(32,0x41,0,32,0xff0000,0xff00,0xff,-16777216,0x1000,0,0,0,0)
            $writer = [IO.BinaryWriter]::new([IO.File]::Create("$out/tf_mark_$($r.id).dds"))
            try {
                foreach ($v in $header) { $writer.Write([int]$v) }
                $writer.Write($pixels)
            } finally { $writer.Dispose() }
        } finally {
            $canvas.Dispose()
            $bitmap.Dispose()
        }
    }
} finally { $sheet.Dispose() }

# Each warband is a full-bleed tile. Keep the face and the signature weapon
# within CK3's horizontal card and the centered recruitment portrait.
$atlas = [Drawing.Bitmap]::new("$root/art/warbands.png")
try {
    if ($atlas.Width -ne 819 -or $atlas.Height -ne 1920) { throw 'Unexpected warband atlas layout.' }
    $tops = @(4,5,6,18,27,5,4,8)
    foreach ($size in 'big','small') {
        $dest = Join-Path $root "work/resources/gfx/interface/illustrations/men_at_arms_$size"
        New-Item -Path $dest -ItemType Directory -Force | Out-Null
        if ($size -eq 'big') { $width=680; $height=400; $sw=404; $sh=238 }
        else { $width=160; $height=160; $sw=388; $sh=388 }
        foreach ($r in $realms) {
            $x = [single]([Math]::Floor(($r.index%2)*409.5+(409.5-$sw)/2))
            $y = [single]([Math]::Floor($r.index/2)*480+$tops[$r.index])
            $bitmap = [Drawing.Bitmap]::new($width,$height,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
            $dst = [Drawing.Rectangle]::new(0,0,$width,$height)
            $canvas = [Drawing.Graphics]::FromImage($bitmap)
            try {
                $canvas.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $canvas.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
                $canvas.DrawImage($atlas,$dst,$x,$y,[single]$sw,[single]$sh,[Drawing.GraphicsUnit]::Pixel)
                $canvas.Flush()
                $data = $bitmap.LockBits($dst,[Drawing.Imaging.ImageLockMode]::ReadOnly,$bitmap.PixelFormat)
                $pixels = [byte[]]::new($width*$height*4)
                try { [Runtime.InteropServices.Marshal]::Copy($data.Scan0,$pixels,0,$pixels.Length) }
                finally { $bitmap.UnlockBits($data) }
                $header = @(0x20534444,124,0x100f,$height,$width,($width*4),0,0)+(@(0)*11)+
                    @(32,0x41,0,32,0xff0000,0xff00,0xff,-16777216,0x1000,0,0,0,0)
                $writer = [IO.BinaryWriter]::new([IO.File]::Create("$dest/tf_maa_$($r.id).dds"))
                try {
                    foreach ($v in $header) { $writer.Write([int]$v) }
                    $writer.Write($pixels)
                } finally { $writer.Dispose() }
            } finally { $canvas.Dispose(); $bitmap.Dispose() }
        }
    }
} finally { $atlas.Dispose() }
