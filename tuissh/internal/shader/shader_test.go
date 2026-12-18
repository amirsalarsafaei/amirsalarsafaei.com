package shader

import (
	"strings"
	"testing"
)

func TestRenderBoundsAndDimensions(t *testing.T) {
	t.Parallel()

	if got := Render(0, 3, 0, Aurora); got != "" {
		t.Fatalf("expected empty output for zero cols, got %q", got)
	}
	if got := Render(10, 0, 0, Aurora); got != "" {
		t.Fatalf("expected empty output for zero rows, got %q", got)
	}
	if got := Render(10, 2, 0, nil); got != "" {
		t.Fatalf("expected empty output for nil frag, got %q", got)
	}

	for _, preset := range Presets {
		preset := preset
		t.Run(preset.Name, func(t *testing.T) {
			t.Parallel()
			out := Render(12, 3, 1.25, preset.Frag)
			lines := strings.Split(out, "\n")
			if len(lines) != 3 {
				t.Fatalf("preset %s: expected 3 lines, got %d", preset.Name, len(lines))
			}
			for i, line := range lines {
				if line == "" {
					t.Fatalf("preset %s: line %d is empty", preset.Name, i)
				}
			}
		})
	}
}
