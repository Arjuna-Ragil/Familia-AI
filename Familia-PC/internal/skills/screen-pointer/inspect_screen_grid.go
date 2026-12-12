package screenpointer

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"image/png"
	"Familia/internal/helpers"
	"github.com/kbinani/screenshot"
)

func init() {
	helpers.RegisterTool("inspect_screen_grid", runInspectScreenGrid)
}

func runInspectScreenGrid(_ string) string {
	bounds := screenshot.GetDisplayBounds(0)
	img, err := screenshot.CaptureRect(bounds)
	if err != nil {
		return "Error taking grid screenshot: " + err.Error()
	}
	gridImg := helpers.DrawCoordinateGrid(img)
	var buf bytes.Buffer
	if err := png.Encode(&buf, gridImg); err != nil {
		fmt.Println("PNG Encode Error:", err)
		return "Error encoding grid screenshot"
	}

	return base64.StdEncoding.EncodeToString(buf.Bytes())
}
