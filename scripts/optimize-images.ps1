Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$sourceDir = Join-Path $env:TEMP 'biano-audit'
$imageDir = Join-Path $root 'assets\img'
New-Item -ItemType Directory -Force -Path $imageDir | Out-Null

function Save-CroppedJpeg {
    param(
        [string]$Source,
        [string]$Destination,
        [double]$AspectWidth,
        [double]$AspectHeight,
        [int]$OutWidth,
        [int]$OutHeight,
        [long]$Quality = 82
    )

    $image = [System.Drawing.Image]::FromFile($Source)
    try {
        $sourceAspect = $image.Width / $image.Height
        $targetAspect = $AspectWidth / $AspectHeight

        if ($sourceAspect -gt $targetAspect) {
            $cropHeight = $image.Height
            $cropWidth = [int]($cropHeight * $targetAspect)
            $sourceX = [int](($image.Width - $cropWidth) / 2)
            $sourceY = 0
        } else {
            $cropWidth = $image.Width
            $cropHeight = [int]($cropWidth / $targetAspect)
            $sourceX = 0
            $sourceY = [int](($image.Height - $cropHeight) / 2)
        }

        $bitmap = New-Object System.Drawing.Bitmap($OutWidth, $OutHeight)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

        $destinationRect = New-Object System.Drawing.Rectangle(0, 0, $OutWidth, $OutHeight)
        $sourceRect = New-Object System.Drawing.Rectangle($sourceX, $sourceY, $cropWidth, $cropHeight)
        $graphics.DrawImage($image, $destinationRect, $sourceRect, [System.Drawing.GraphicsUnit]::Pixel)
        $graphics.Dispose()

        $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
            Where-Object { $_.MimeType -eq 'image/jpeg' } |
            Select-Object -First 1
        $parameters = New-Object System.Drawing.Imaging.EncoderParameters(1)
        $parameters.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter(
            [System.Drawing.Imaging.Encoder]::Quality,
            $Quality
        )
        $bitmap.Save($Destination, $codec, $parameters)
        $bitmap.Dispose()
    } finally {
        $image.Dispose()
    }
}

function Save-ResizedPng {
    param(
        [string]$Source,
        [string]$Destination,
        [int]$Size
    )

    $image = [System.Drawing.Image]::FromFile($Source)
    try {
        $bitmap = New-Object System.Drawing.Bitmap($Size, $Size)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        $graphics.Clear([System.Drawing.Color]::Transparent)
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $graphics.DrawImage($image, 0, 0, $Size, $Size)
        $graphics.Dispose()
        $bitmap.Save($Destination, [System.Drawing.Imaging.ImageFormat]::Png)
        $bitmap.Dispose()
    } finally {
        $image.Dispose()
    }
}

Copy-Item -LiteralPath (Join-Path $sourceDir 'img2.png') -Destination (Join-Path $imageDir 'logo-cafe-biano.png') -Force
Save-ResizedPng -Source (Join-Path $sourceDir 'img2.png') -Destination (Join-Path $imageDir 'favicon-32.png') -Size 32
Save-ResizedPng -Source (Join-Path $sourceDir 'img2.png') -Destination (Join-Path $imageDir 'apple-touch-icon.png') -Size 180

Save-CroppedJpeg -Source (Join-Path $sourceDir 'img1.jpg') -Destination (Join-Path $imageDir 'hero-cafe-biano.jpg') -AspectWidth 4 -AspectHeight 5 -OutWidth 1000 -OutHeight 1250
Save-CroppedJpeg -Source (Join-Path $sourceDir 'img3.jpg') -Destination (Join-Path $imageDir 'sobre-cafe-biano.jpg') -AspectWidth 4 -AspectHeight 5 -OutWidth 1000 -OutHeight 1250
Save-CroppedJpeg -Source (Join-Path $sourceDir 'img4.jpg') -Destination (Join-Path $imageDir 'eventos-cafe-biano.jpg') -AspectWidth 4 -AspectHeight 5 -OutWidth 900 -OutHeight 1125
Save-CroppedJpeg -Source (Join-Path $sourceDir 'img1.jpg') -Destination (Join-Path $imageDir 'og-cafe-biano.jpg') -AspectWidth 1200 -AspectHeight 630 -OutWidth 1200 -OutHeight 630

Get-ChildItem -LiteralPath $imageDir | ForEach-Object {
    Write-Output ("{0}  {1} KB" -f $_.Name, [math]::Round($_.Length / 1KB))
}
