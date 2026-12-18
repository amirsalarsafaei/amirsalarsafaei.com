package ui

import (
	"fmt"
	"math"
	"strings"

	"charm.land/lipgloss/v2"
)

const chaosDurationFrames = 90 // ~7.2s at 12fps

var sparkBlocks = []rune{'▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'}

// meshLatency returns a deterministic simulated p99.9 latency sample (ms) for
// the given animation frame and remaining chaos countdown.
func meshLatency(frame, chaosFrames int) float64 {
	t := float64(frame) * 0.18
	if chaosFrames > 0 {
		if chaosFrames < 24 {
			return 9.2 + math.Sin(t*2.1)*1.3
		}
		return 34.5 + math.Sin(t*3.7)*6.8
	}
	return 3.9 + math.Sin(t*0.9)*0.5 + math.Cos(t*1.9)*0.2
}

func renderSparkline(samples []float64, maxVal float64) string {
	var b strings.Builder
	b.Grow(len(samples) * 3)
	for _, v := range samples {
		norm := v / maxVal
		if norm < 0 {
			norm = 0
		}
		if norm > 1 {
			norm = 1
		}
		idx := int(norm * float64(len(sparkBlocks)-1))
		b.WriteRune(sparkBlocks[idx])
	}
	return b.String()
}

func animatedWire(width, frame int, active bool, style lipgloss.Style, dim lipgloss.Style) string {
	if width < 2 {
		return ""
	}
	if !active {
		return dim.Render(strings.Repeat("·", width))
	}
	pos := frame % width
	var b strings.Builder
	for i := range width {
		if i == pos {
			b.WriteString("●")
		} else {
			b.WriteString("─")
		}
	}
	return style.Render(b.String())
}

// stackView renders the interactive Tier-0 Service Mesh failover simulator and
// the production architecture of amirsalarsafaei.com.
func (m Model) stackView() string {
	inChaos := m.chaosFrames > 0
	recovering := inChaos && m.chaosFrames < 24
	w := min(m.contentWidth(), 96)

	var statusPill string
	var cardStyle lipgloss.Style
	routeLabel := m.styles.Cyan.Render("mTLS-OK")
	if inChaos && !recovering {
		statusPill = m.styles.PillErr.Render("● FAILOVER ACTIVE")
		cardStyle = m.styles.CardErr
		routeLabel = m.styles.Warn.Render("DEGRADED → BACKUP")
	} else if recovering {
		statusPill = m.styles.PillWarn.Render("◐ AUTO-HEALING")
		cardStyle = m.styles.CardWarn
		routeLabel = m.styles.Warn.Render("DRAINING BACKUP")
	} else {
		statusPill = m.styles.PillLive.Render("● HEALTHY")
		cardStyle = m.styles.CardAccent
	}

	// Build animated topology diagram.
	wireLen := 5
	if w < 66 {
		wireLen = 2
	}
	w1 := animatedWire(wireLen, m.frame, true, m.styles.Cyan, m.styles.Dim)
	w2 := animatedWire(wireLen, m.frame+2, !inChaos, m.styles.Accent, m.styles.Err)
	w3 := animatedWire(wireLen, m.frame+4, !inChaos, m.styles.Accent, m.styles.Err)
	w4 := animatedWire(wireLen, m.frame+1, true, m.styles.Cyan, m.styles.Dim)
	wf := animatedWire(wireLen*2+4, m.frame*2, inChaos, m.styles.Warn, m.styles.Dim)

	envoy := m.styles.Cyan.Render("[ENVOY]")
	opa := m.styles.Accent.Render("[OPA <5ms]")
	auth := m.styles.Accent.Render("[AUTH-0]")
	if inChaos && !recovering {
		auth = m.styles.Err.Render("[AUTH-0 ✕]")
	} else if recovering {
		auth = m.styles.Warn.Render("[AUTH-0 ~]")
	}
	grpcNode := m.styles.Violet.Render("[gRPC]")
	pg := m.styles.Cyan.Render("[PG-16]")
	failover := m.styles.Dim.Render("[FAILOVER]")
	if inChaos {
		failover = m.styles.Warn.Render("[FAILOVER ★]")
	}

	primaryRow := fmt.Sprintf("  %s %s▸ %s %s▸ %s %s▸ %s %s▸ %s", envoy, w1, opa, w2, auth, w3, grpcNode, w4, pg)
	indent := strings.Repeat(" ", 12+wireLen)
	branch := m.styles.Dim.Render("│")
	if inChaos {
		branch = m.styles.Warn.Render("╰─▸")
	}
	failoverRow := fmt.Sprintf("%s%s %s %s▸ %s", indent, branch, failover, wf, grpcNode)

	// Rolling sparkline from last 28 simulated frames.
	samples := make([]float64, 28)
	for i := range samples {
		df := 27 - i
		cf := max(m.chaosFrames+df, 0)
		if !inChaos {
			cf = 0
		}
		samples[i] = meshLatency(max(m.frame-df, 0), cf)
	}
	curLat := meshLatency(m.frame, m.chaosFrames)
	rps := 596 + int(math.Sin(float64(m.frame)*0.2)*14)
	if inChaos {
		rps = 512 + int(math.Sin(float64(m.frame)*0.35)*18)
	}
	sparkStyle := m.styles.Accent
	if inChaos {
		sparkStyle = m.styles.Warn
	}

	metrics := fmt.Sprintf(
		"%s  %s   %s  %s   %s  %s",
		m.styles.Dim.Render("OPA p99.9:"),
		sparkStyle.Render(fmt.Sprintf("%4.1fms", curLat)),
		m.styles.Dim.Render("RPS:"),
		m.styles.TrackTitle.Render(fmt.Sprintf("%d/s", rps)),
		m.styles.Dim.Render("ROUTE:"),
		routeLabel,
	)
	sparkLine := fmt.Sprintf(
		"%s %s",
		m.styles.Dim.Render("LATENCY  :"),
		sparkStyle.Render(renderSparkline(samples, 46)),
	)

	hint := m.styles.Dim.Render("Press ") + m.styles.Key.Render("f") + m.styles.Dim.Render(" to inject a fault into AUTH-0 and watch failover routing.")
	if inChaos {
		hint = m.styles.Warn.Render(fmt.Sprintf("Circuit open — auto-healing in %.1fs", float64(m.chaosFrames)*0.08))
	}

	meshBody := lipgloss.JoinVertical(lipgloss.Left,
		lipgloss.JoinHorizontal(lipgloss.Center, m.styles.TrackTitle.Render("MESH-01 · TIER-0 IDENTITY TOPOLOGY"), "   ", statusPill),
		"",
		primaryRow,
		failoverRow,
		"",
		metrics,
		sparkLine,
		"",
		hint,
	)
	meshCard := cardStyle.Width(w - 2).Render(meshBody)

	archLines := []string{
		m.styles.TrackTitle.Render("amirsalarsafaei.com · Production Stack"),
		"",
		fmt.Sprintf("  %s  Next.js 15 + React Three Fiber (WebGL2 3D room, custom POSIX shell)", m.styles.Cyan.Render("Frontend ")),
		fmt.Sprintf("  %s  Rust + Tonic + SQLx (gRPC-Web via ConnectRPC / Buf Protobuf)      ", m.styles.Accent.Render("Backend  ")),
		fmt.Sprintf("  %s  PostgreSQL 16 (compile-time checked sqlx migrations + offline)     ", m.styles.Cyan.Render("Database ")),
		fmt.Sprintf("  %s  Go + Wish + Bubble Tea v2 + Lip Gloss v2 (this session, :22)       ", m.styles.Violet.Render("SSH TUI  ")),
	}
	archCard := m.styles.Card.Width(w - 2).Render(strings.Join(archLines, "\n"))

	return lipgloss.JoinVertical(lipgloss.Left, meshCard, "", archCard)
}
