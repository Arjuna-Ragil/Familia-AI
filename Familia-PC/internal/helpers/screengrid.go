package helpers

import (
	"fmt"
	"image"
	"image/color"
	"image/draw"
)

// 5x7 bitmap font for digits 0-9.
var digitGlyphs = map[rune][7]uint8{
	'0': {0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110},
	'1': {0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110},
	'2': {0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111},
	'3': {0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110},
	'4': {0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010},
	'5': {0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110},
	'6': {0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110},
	'7': {0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000},
	'8': {0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110},
	'9': {0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110},
}

// DrawCoordinateGrid returns a copy of src with a semi-transparent 0-100 X/Y
// reference grid and edge ruler labels so underlying UI remains clearly readable.
func DrawCoordinateGrid(src image.Image) *image.RGBA {
	bounds := src.Bounds()
	dst := image.NewRGBA(image.Rect(0, 0, bounds.Dx(), bounds.Dy()))
	draw.Draw(dst, dst.Bounds(), src, bounds.Min, draw.Src)

	w := dst.Bounds().Dx()
	h := dst.Bounds().Dy()
	if w <= 0 || h <= 0 {
		return dst
	}

	lineColor := color.NRGBA{R: 236, G: 72, B: 153, A: 100}    // ~39% pink (10% major lines)
	subLineColor := color.NRGBA{R: 56, G: 189, B: 248, A: 70}  // ~27% cyan (5% minor lines)
	badgeBg := color.NRGBA{R: 17, G: 24, B: 39, A: 175}
	textFgMajor := color.NRGBA{R: 249, G: 168, B: 212, A: 255} // pink-300 for 10, 20, ...
	textFgMinor := color.NRGBA{R: 186, G: 230, B: 253, A: 255} // sky-200 for 5, 15, ...

	scale := 2
	if w < 1000 || h < 700 {
		scale = 1
	}

	for pct := 5; pct < 100; pct += 5 {
		x := (pct * w) / 100
		y := (pct * h) / 100
		isMajor := pct%10 == 0
		if isMajor {
			drawVLineBlend(dst, x, 0, h, lineColor)
			drawHLineBlend(dst, 0, w, y, lineColor)
		} else {
			drawVLineBlend(dst, x, 0, h, subLineColor)
			drawHLineBlend(dst, 0, w, y, subLineColor)
		}

		label := fmt.Sprintf("%d", pct)
		fg := textFgMinor
		if isMajor {
			fg = textFgMajor
		}
		drawLabelBadge(dst, x+3, 4, label, scale, badgeBg, fg)
		drawLabelBadge(dst, 4, y+3, label, scale, badgeBg, fg)
	}

	return dst
}

// MapDisplayPercentToWindowNorm converts full-display percentage coordinates (0-100)
// into normalized (0-1) coordinates relative to mainWindow's physical bounds.
func MapDisplayPercentToWindowNorm(xPct, yPct float64, displayBounds image.Rectangle, winX, winY, winW, winH int) (float64, float64) {
	if xPct < 0 {
		xPct = 0
	} else if xPct > 100 {
		xPct = 100
	}
	if yPct < 0 {
		yPct = 0
	} else if yPct > 100 {
		yPct = 100
	}

	if winW <= 0 || winH <= 0 || displayBounds.Dx() <= 0 || displayBounds.Dy() <= 0 {
		return ClampNorm(xPct / 100.0), ClampNorm(yPct / 100.0)
	}

	px := float64(displayBounds.Min.X) + (xPct/100.0)*float64(displayBounds.Dx())
	py := float64(displayBounds.Min.Y) + (yPct/100.0)*float64(displayBounds.Dy())

	normX := (px - float64(winX)) / float64(winW)
	normY := (py - float64(winY)) / float64(winH)
	return ClampNorm(normX), ClampNorm(normY)
}

// ClampNorm clamps a normalized coordinate into [0.01, 0.99].
func ClampNorm(v float64) float64 {
	if v < 0.01 {
		return 0.01
	}
	if v > 0.99 {
		return 0.99
	}
	return v
}

func blendPixel(img *image.RGBA, x, y int, c color.NRGBA) {
	if !image.Pt(x, y).In(img.Bounds()) {
		return
	}
	off := img.PixOffset(x, y)
	a := uint32(c.A)
	invA := 255 - a
	img.Pix[off+0] = uint8((uint32(c.R)*a + uint32(img.Pix[off+0])*invA) / 255)
	img.Pix[off+1] = uint8((uint32(c.G)*a + uint32(img.Pix[off+1])*invA) / 255)
	img.Pix[off+2] = uint8((uint32(c.B)*a + uint32(img.Pix[off+2])*invA) / 255)
	img.Pix[off+3] = 255
}

func drawVLineBlend(img *image.RGBA, x, y0, y1 int, c color.NRGBA) {
	for y := y0; y < y1; y++ {
		blendPixel(img, x, y, c)
	}
}

func drawHLineBlend(img *image.RGBA, x0, x1, y int, c color.NRGBA) {
	for x := x0; x < x1; x++ {
		blendPixel(img, x, y, c)
	}
}

func drawLabelBadge(img *image.RGBA, x, y int, text string, scale int, bg, fg color.NRGBA) {
	padX := 3 * scale
	padY := 2 * scale
	charW := 5 * scale
	gap := 1 * scale
	textW := len(text)*charW + (len(text)-1)*gap
	textH := 7 * scale

	boxW := textW + padX*2
	boxH := textH + padY*2
	for dy := 0; dy < boxH; dy++ {
		for dx := 0; dx < boxW; dx++ {
			blendPixel(img, x+dx, y+dy, bg)
		}
	}

	curX := x + padX
	curY := y + padY
	for _, ch := range text {
		glyph, ok := digitGlyphs[ch]
		if ok {
			for row := 0; row < 7; row++ {
				bits := glyph[row]
				for col := 0; col < 5; col++ {
					if (bits & (1 << uint(4-col))) != 0 {
						for sy := 0; sy < scale; sy++ {
							for sx := 0; sx < scale; sx++ {
								blendPixel(img, curX+col*scale+sx, curY+row*scale+sy, fg)
							}
						}
					}
				}
			}
		}
		curX += charW + gap
	}
}
