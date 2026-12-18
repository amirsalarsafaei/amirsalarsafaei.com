package ui

import (
	"context"
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"github.com/amirsalarsafaei/amirsalarsafaei.com/tuissh/internal/shader"
)

func keyMsg(s string) tea.KeyPressMsg {
	r := []rune(s)
	if len(r) == 1 {
		return tea.KeyPressMsg{Code: r[0], Text: s}
	}
	switch s {
	case "esc":
		return tea.KeyPressMsg{Code: tea.KeyEscape}
	case "enter":
		return tea.KeyPressMsg{Code: tea.KeyEnter}
	case "backspace":
		return tea.KeyPressMsg{Code: tea.KeyBackspace}
	default:
		return tea.KeyPressMsg{Text: s}
	}
}

func TestTabSwitchingAndShaderCycling(t *testing.T) {
	t.Parallel()

	m := New(context.Background(), nil, 100, 30)
	if m.view != viewMenu {
		t.Fatalf("expected initial viewMenu, got %v", m.view)
	}

	// Cycle through all presets and wrap to off, then back on.
	for i := range len(shader.Presets) - 1 {
		next, _ := m.Update(keyMsg("s"))
		m = next.(Model)
		if !m.shaderOn || m.shaderIdx != i+1 {
			t.Fatalf("step %d: expected shaderOn=true idx=%d, got on=%v idx=%d", i, i+1, m.shaderOn, m.shaderIdx)
		}
	}
	next, _ := m.Update(keyMsg("s"))
	m = next.(Model)
	if m.shaderOn {
		t.Fatalf("expected shader to turn off after last preset")
	}

	// Switch to Stack & Mesh via '4' and inject chaos fault via 'f'.
	next, _ = m.Update(keyMsg("4"))
	m = next.(Model)
	if m.view != viewStack {
		t.Fatalf("expected viewStack, got %v", m.view)
	}
	next, _ = m.Update(keyMsg("f"))
	m = next.(Model)
	if m.chaosFrames != chaosDurationFrames {
		t.Fatalf("expected chaosFrames=%d, got %d", chaosDurationFrames, m.chaosFrames)
	}
	rendered := m.View().Content
	if !strings.Contains(rendered, "FAILOVER") {
		t.Fatalf("expected Stack view to display FAILOVER status during chaos")
	}

	// Help overlay opens with '?' and closes with 'esc'.
	next, _ = m.Update(keyMsg("?"))
	m = next.(Model)
	if !m.showHelp {
		t.Fatalf("expected showHelp=true")
	}
	next, _ = m.Update(keyMsg("esc"))
	m = next.(Model)
	if m.showHelp {
		t.Fatalf("expected showHelp=false after esc")
	}
}

func TestBlogSearchFiltering(t *testing.T) {
	t.Parallel()

	m := New(context.Background(), nil, 100, 30)
	m.view = viewBlogList
	m.blogsLoaded = true
	m.blogs = []blogItem{
		{id: "1", title: "Zero-Downtime Auth Migration", tags: []string{"envoy", "auth"}, readMins: 6},
		{id: "2", title: "Rust Tonic gRPC-Web Guide", tags: []string{"rust", "grpc"}, readMins: 4},
	}

	next, _ := m.Update(keyMsg("/"))
	m = next.(Model)
	for _, ch := range []string{"r", "u", "s", "t"} {
		next, _ = m.Update(keyMsg(ch))
		m = next.(Model)
	}
	got := m.filteredBlogs()
	if len(got) != 1 || got[0].id != "2" {
		t.Fatalf("expected 1 matching blog (id=2), got %+v", got)
	}

	// Esc clears the filter.
	next, _ = m.Update(keyMsg("esc"))
	m = next.(Model)
	if m.blogFilter != "" || m.blogSearching {
		t.Fatalf("expected filter cleared on esc, got filter=%q searching=%v", m.blogFilter, m.blogSearching)
	}
}
