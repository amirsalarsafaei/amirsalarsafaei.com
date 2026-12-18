package ui

import (
	"fmt"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/amirsalarsafaei/amirsalarsafaei.com/tuissh/internal/shader"
)

type menuEntry struct {
	key   string
	title string
	desc  string
	view  view
}

var menuEntries = []menuEntry{
	{"2", "About & CV", "Bio, skills, and full engineering resume", viewAbout},
	{"3", "Blog", "Technical writing (live from gRPC backend)", viewBlogList},
	{"4", "Stack & Mesh", "Interactive Tier-0 Service Mesh failover sim", viewStack},
	{"5", "Links", "GitHub, LinkedIn, email, and socials", viewLinks},
}

func (m Model) updateMenu(msg tea.KeyPressMsg) (tea.Model, tea.Cmd) {
	switch msg.String() {
	case "up", "k":
		if m.menuIdx > 0 {
			m.menuIdx--
		} else {
			m.menuIdx = len(menuEntries) - 1
		}
	case "down", "j":
		m.menuIdx = (m.menuIdx + 1) % len(menuEntries)
	case "enter", "right", "l":
		return m.enterMenu(menuEntries[m.menuIdx].view)
	}
	return m, nil
}

func (m Model) enterMenu(v view) (tea.Model, tea.Cmd) {
	m.view = v
	switch v {
	case viewAbout:
		if m.profileLoaded {
			m.showAbout()
		}
	case viewLinks:
		if m.profileLoaded {
			m.showMarkdown(linksMarkdown(m.profile))
		}
	case viewBlogList:
		if !m.blogsLoaded && m.client != nil {
			return m, m.loadBlogs()
		}
	case viewStack:
		return m, m.maybeStartAnim()
	}
	return m, nil
}

// shaderBanner renders the animated strip above the tagline. On short
// terminals (< 22 rows) or monochrome clients it stays compact so the menu
// never gets pushed off screen.
func (m Model) shaderBanner() string {
	tagline := m.styles.Subtitle.Render(
		"Technical Team Lead · Distributed Systems & Security")

	w := min(m.contentWidth(), 100)
	if !m.shaderOn || !m.colorful || m.height < 22 {
		return lipgloss.JoinVertical(lipgloss.Center,
			m.styles.BannerName.Render("a m i r s a l a r  s a f a e i"),
			tagline,
		)
	}

	preset := shader.Presets[m.shaderIdx%len(shader.Presets)]
	t := float64(m.frame) * 0.11
	strip := shader.Render(w, 3, t, preset.Frag)
	name := lipgloss.Place(w, 1, lipgloss.Center, lipgloss.Center,
		m.styles.BannerName.Render("~/amirsalar  ·  ssh.amirsalarsafaei.com"))

	return lipgloss.JoinVertical(lipgloss.Center,
		strip,
		name,
		tagline,
	)
}

func (m Model) menuView() string {
	banner := m.shaderBanner()

	var rows []string
	for i, e := range menuEntries {
		badge := m.styles.MenuKey.Render(fmt.Sprintf("[%s] ", e.key))
		if i == m.menuIdx {
			line := m.styles.MenuItemSelected.Render() + badge + m.styles.BlogItemSelected.Render(e.title)
			desc := m.styles.MenuDescSelected.Render(e.desc)
			rows = append(rows, line, desc)
		} else {
			line := m.styles.MenuItem.Render(badge + e.title)
			desc := m.styles.MenuDesc.Render(e.desc)
			rows = append(rows, line, desc)
		}
	}
	menuCard := m.styles.CardAccent.Render(lipgloss.JoinVertical(lipgloss.Left, rows...))
	spotifyCard := m.nowPlayingCard()

	var mainBlock string
	if m.contentWidth() >= 88 && spotifyCard != "" {
		mainBlock = lipgloss.JoinHorizontal(lipgloss.Center, menuCard, "   ", spotifyCard)
	} else if spotifyCard != "" {
		mainBlock = lipgloss.JoinVertical(lipgloss.Center, menuCard, "", spotifyCard)
	} else {
		mainBlock = menuCard
	}

	sections := []string{banner, "", mainBlock}
	if m.cowOn && m.height >= 26 {
		cow := m.styles.Subtitle.Render(cowsay(cowFortunes[m.cowIdx%len(cowFortunes)]))
		sections = append(sections, "", cow)
	}

	return lipgloss.Place(
		m.contentWidth(), m.contentHeight(),
		lipgloss.Center, lipgloss.Center,
		lipgloss.JoinVertical(lipgloss.Center, sections...),
	)
}
