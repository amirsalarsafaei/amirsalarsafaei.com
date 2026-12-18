// Package shader renders small animated, GPU-shader-style effects as coloured
// text. Each cell's colour is a pure function of its position and a time value,
// exactly like a fragment shader — we just sample it onto a character grid.
//
// Output is plain styled text (one "▀" per cell, two stacked sub-pixels), so it
// composes with the rest of the Lip Gloss UI and Bubble Tea downsamples the
// colours to whatever the client's terminal actually supports.
package shader

import (
	"image/color"
	"math"
	"strings"

	"charm.land/lipgloss/v2"
)

// Frag maps a normalised coordinate (uv in [0,1]) and time to an RGB colour.
type Frag func(u, v, t float64) color.RGBA

// Preset pairs a human-readable label with its fragment function.
type Preset struct {
	Name string
	Frag Frag
}

// Presets lists the built-in banner shaders in cycling order.
var Presets = []Preset{
	{Name: "aurora", Frag: Aurora},
	{Name: "plasma", Frag: Plasma},
	{Name: "wave", Frag: Wave},
}

// Render samples frag across a cols × rows grid (with doubled vertical
// resolution via half-blocks) at time t and returns the styled string.
func Render(cols, rows int, t float64, frag Frag) string {
	if cols < 1 || rows < 1 || frag == nil {
		return ""
	}
	h := rows * 2
	var b strings.Builder
	b.Grow(cols * rows * 40)
	cell := lipgloss.NewStyle()
	denomX := float64(max(cols-1, 1))
	for r := range rows {
		topV := float64(2*r) / float64(h)
		botV := float64(2*r+1) / float64(h)
		for c := range cols {
			u := float64(c) / denomX
			top := frag(u, topV, t)
			bot := frag(u, botV, t)
			b.WriteString(cell.Foreground(top).Background(bot).Render("▀"))
		}
		if r < rows-1 {
			b.WriteByte('\n')
		}
	}
	return b.String()
}

var auroraStops = []color.RGBA{
	{0x07, 0x11, 0x0E, 0xFF}, // near-black forest
	{0x10, 0x3A, 0x2D, 0xFF}, // deep emerald
	{0x2B, 0xBC, 0x8A, 0xFF}, // site accent
	{0x5E, 0xF2, 0xC2, 0xFF}, // bright mint
}

var plasmaStops = []color.RGBA{
	{0x08, 0x12, 0x1D, 0xFF}, // deep navy
	{0x38, 0xBD, 0xF8, 0xFF}, // sky blue
	{0x2D, 0xD4, 0xBF, 0xFF}, // teal
	{0x43, 0xD9, 0xAD, 0xFF}, // emerald
}

var waveStops = []color.RGBA{
	{0x0A, 0x0D, 0x18, 0xFF}, // obsidian
	{0x5B, 0x3A, 0x9E, 0xFF}, // deep violet
	{0x38, 0xBD, 0xF8, 0xFF}, // cyan
	{0x5E, 0xF2, 0xC2, 0xFF}, // mint peak
}

// Aurora renders soft horizontal emerald/mint curtains matching the site palette.
func Aurora(u, v, t float64) color.RGBA {
	curtain := math.Sin(u*7.0+t*0.9) * 0.5
	curtain += math.Sin(u*13.0-t*0.6+v*2.0) * 0.3
	curtain += math.Cos(u*4.0+t*0.4-v*3.0) * 0.2
	glow := 1.0 - math.Abs(v-0.5-curtain*0.28)*1.75
	shimmer := 0.5 + 0.5*math.Sin(u*11.0-t*1.3+v*4.0)
	return ramp(glow*0.8+shimmer*0.22, auroraStops)
}

// Plasma is a classic multi-wave plasma fragment shader.
func Plasma(u, v, t float64) color.RGBA {
	x := u * 6.0
	y := v * 6.0
	val := math.Sin(x+t) +
		math.Sin((y+t)*0.7) +
		math.Sin((x+y+t)*0.5) +
		math.Sin(math.Hypot(x-3, y-2)*1.3-t*1.2)
	return ramp((val+4)/8, plasmaStops)
}

// Wave renders radial interference rings in violet/cyan/mint.
func Wave(u, v, t float64) color.RGBA {
	d1 := math.Hypot((u-0.25)*3.2, (v-0.5)*1.8)
	d2 := math.Hypot((u-0.75)*3.2, (v-0.5)*1.8)
	val := math.Sin(d1*6.0-t*1.6) + math.Sin(d2*6.0-t*1.4)
	return ramp((val+2)/4, waveStops)
}

func ramp(n float64, stops []color.RGBA) color.RGBA {
	n = clamp01(n)
	seg := n * float64(len(stops)-1)
	i := int(seg)
	if i >= len(stops)-1 {
		return stops[len(stops)-1]
	}
	return lerp(stops[i], stops[i+1], seg-float64(i))
}

func lerp(a, b color.RGBA, f float64) color.RGBA {
	return color.RGBA{
		R: uint8(float64(a.R) + (float64(b.R)-float64(a.R))*f),
		G: uint8(float64(a.G) + (float64(b.G)-float64(a.G))*f),
		B: uint8(float64(a.B) + (float64(b.B)-float64(a.B))*f),
		A: 0xFF,
	}
}

func clamp01(f float64) float64 {
	if f < 0 {
		return 0
	}
	if f > 1 {
		return 1
	}
	return f
}
