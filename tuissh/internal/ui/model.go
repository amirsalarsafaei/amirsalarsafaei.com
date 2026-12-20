// Package ui implements the Bubble Tea program that renders the
// amirsalarsafaei.com experience inside an SSH session.
package ui

import (
	"context"
	"fmt"
	"image"
	"strings"
	"time"

	"charm.land/bubbles/v2/spinner"
	"charm.land/bubbles/v2/viewport"
	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/amirsalarsafaei/amirsalarsafaei.com/tuissh/internal/rpc"
	"github.com/amirsalarsafaei/amirsalarsafaei.com/tuissh/internal/shader"
	"github.com/charmbracelet/colorprofile"
	"github.com/charmbracelet/glamour"
)

type view int

const (
	viewMenu view = iota
	viewAbout
	viewBlogList
	viewBlogRead
	viewStack
	viewLinks
)

// frameInterval drives the shader and service-mesh animations (~12fps — smooth
// while staying light on the wire for remote SSH sessions).
const frameInterval = 80 * time.Millisecond

// Model is the root Bubble Tea model for one SSH session.
type Model struct {
	ctx    context.Context
	client *rpc.Client
	styles *Styles

	width  int
	height int

	view     view
	menuIdx  int
	showHelp bool
	quitting bool

	// terminal colour capability, learned at runtime from Bubble Tea.
	colorProfile colorprofile.Profile
	colorful     bool // truecolor or 256 — worth animating
	trueColor    bool // worth half-block image rendering

	// shader & animation ticker state
	shaderOn      bool
	shaderIdx     int
	animTicking   bool
	frame         int
	chaosFrames   int

	// image rendering toggle
	imagesOn bool

	// cowsay easter egg on the home screen, cycled with 'c'.
	cowOn  bool
	cowIdx int

	spinner spinner.Model

	// blog state + live search filter
	blogs         []blogItem
	blogIdx       int
	blogsLoaded   bool
	blogsErr      error
	blogFilter    string
	blogSearching bool

	// shared markdown reader viewport
	viewport      viewport.Model
	readyViewport bool

	// spotify state (pushed over a live stream — see subscribeSong/recvSong)
	songStream rpc.SongStream
	song       *songInfo
	songLoaded bool
	songErr    error
	albumArt   *albumArt

	// profile state (shared about/links content, loaded once per session)
	profile       profileInfo
	profileLoaded bool
	profileErr    error

	// profile photo for the about page
	profileImg         image.Image
	profileImgRendered string
}

// New builds a root model for a session of the given size. ctx is the session
// context; all background RPCs, image fetches, and the live stream inherit it.
func New(ctx context.Context, client *rpc.Client, width, height int) Model {
	if ctx == nil {
		ctx = context.Background()
	}
	styles := NewStyles()

	sp := spinner.New(
		spinner.WithSpinner(spinner.Dot),
		spinner.WithStyle(styles.Spinner),
	)

	return Model{
		ctx:      ctx,
		client:   client,
		styles:   styles,
		width:    width,
		height:   height,
		view:     viewMenu,
		spinner:  sp,
		shaderOn: true,
		imagesOn: true,
	}
}

func (m Model) Init() tea.Cmd {
	if m.client == nil {
		return m.spinner.Tick
	}
	return tea.Batch(m.spinner.Tick, m.loadProfile(), m.subscribeSong())
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
		m.resizeViewport()
		m.renderAlbumArt()
		m.renderProfileImage()
		if m.view == viewAbout && m.profileLoaded {
			m.refreshAbout()
		} else if m.view == viewLinks && m.profileLoaded {
			m.showMarkdown(linksMarkdown(m.profile))
		}
		return m, nil

	case tea.ColorProfileMsg:
		m.colorProfile = msg.Profile
		m.trueColor = msg.Profile == colorprofile.TrueColor
		m.colorful = msg.Profile == colorprofile.TrueColor || msg.Profile == colorprofile.ANSI256
		m.renderAlbumArt()
		m.renderProfileImage()
		if m.view == viewAbout && m.profileLoaded {
			m.refreshAbout()
		}
		return m, tea.Batch(m.maybeStartAnim(), m.maybeLoadAlbumArt())

	case tea.KeyPressMsg:
		return m.handleKey(msg)

	case tea.MouseWheelMsg:
		return m.handleMouseWheel(msg)

	case frameMsg:
		m.frame++
		if m.chaosFrames > 0 {
			m.chaosFrames--
		}
		if m.animRunning() {
			return m, frameCmd()
		}
		m.animTicking = false
		return m, nil

	case blogsLoadedMsg:
		m.blogsLoaded = true
		m.blogsErr = msg.err
		m.blogs = msg.blogs
		if m.blogIdx >= len(m.filteredBlogs()) {
			m.blogIdx = max(0, len(m.filteredBlogs())-1)
		}
		return m, nil

	case songStreamMsg:
		if msg.err != nil {
			m.songLoaded = true
			m.songErr = msg.err
			return m, resubscribeCmd()
		}
		m.songStream = msg.stream
		m.songErr = nil
		return m, recvSong(m.songStream)

	case songLoadedMsg:
		if msg.err != nil {
			m.songErr = msg.err
			m.songStream = nil
			return m, resubscribeCmd()
		}
		m.songLoaded = true
		m.songErr = nil
		m.song = msg.song
		return m, tea.Batch(m.maybeLoadAlbumArt(), recvSong(m.songStream))

	case resubscribeMsg:
		if m.client == nil || m.ctx.Err() != nil {
			return m, nil
		}
		return m, m.subscribeSong()

	case albumArtMsg:
		if msg.err == nil && msg.img != nil {
			m.albumArt = &albumArt{url: msg.url, img: msg.img}
			m.renderAlbumArt()
		}
		return m, nil

	case profileLoadedMsg:
		m.profileLoaded = true
		m.profileErr = msg.err
		m.profile = msg.profile
		switch m.view {
		case viewAbout:
			m.showAbout()
		case viewLinks:
			m.showMarkdown(linksMarkdown(m.profile))
		}
		return m, m.loadProfileImage()

	case profileImageMsg:
		if msg.err == nil && msg.img != nil {
			m.profileImg = msg.img
			m.renderProfileImage()
			if m.view == viewAbout && m.profileLoaded {
				m.refreshAbout()
			}
		}
		return m, nil

	case spinner.TickMsg:
		var cmd tea.Cmd
		m.spinner, cmd = m.spinner.Update(msg)
		return m, cmd
	}

	if m.isViewportView() {
		var cmd tea.Cmd
		m.viewport, cmd = m.viewport.Update(msg)
		return m, cmd
	}
	return m, nil
}

func (m Model) isViewportView() bool {
	return m.view == viewBlogRead || m.view == viewAbout || m.view == viewLinks
}

func (m Model) handleMouseWheel(msg tea.MouseWheelMsg) (tea.Model, tea.Cmd) {
	if m.showHelp {
		return m, nil
	}
	up := msg.Button == tea.MouseWheelUp
	down := msg.Button == tea.MouseWheelDown
	if m.view == viewBlogList {
		items := m.filteredBlogs()
		if up && m.blogIdx > 0 {
			m.blogIdx--
		} else if down && m.blogIdx < len(items)-1 {
			m.blogIdx++
		}
		return m, nil
	}
	if m.isViewportView() {
		if up {
			m.viewport.ScrollUp(3)
		} else if down {
			m.viewport.ScrollDown(3)
		}
	}
	return m, nil
}

func (m Model) handleKey(msg tea.KeyPressMsg) (tea.Model, tea.Cmd) {
	k := msg.String()

	if k == "ctrl+c" {
		m.quitting = true
		return m, tea.Quit
	}

	// Help overlay swallows navigation keys until dismissed.
	if m.showHelp {
		if k == "?" || k == "esc" || k == "q" || k == "enter" {
			m.showHelp = false
		}
		return m, nil
	}

	// While typing a live blog search query, route keys straight to the filter.
	if m.view == viewBlogList && m.blogSearching {
		return m.updateBlogSearch(msg)
	}

	switch k {
	case "?":
		m.showHelp = true
		return m, nil

	case "q":
		if m.view == viewMenu {
			m.quitting = true
			return m, tea.Quit
		}
		m.view = viewMenu
		return m, m.maybeStartAnim()

	case "esc", "left", "h":
		if m.view == viewBlogList && m.blogFilter != "" {
			m.blogFilter = ""
			m.blogIdx = 0
			return m, nil
		}
		if m.view == viewBlogRead {
			m.view = viewBlogList
		} else if m.view != viewMenu {
			m.view = viewMenu
		}
		return m, m.maybeStartAnim()

	// Direct tab switching from anywhere.
	case "1":
		m.view = viewMenu
		return m, m.maybeStartAnim()
	case "2":
		return m.enterMenu(viewAbout)
	case "3":
		return m.enterMenu(viewBlogList)
	case "4":
		return m.enterMenu(viewStack)
	case "5":
		return m.enterMenu(viewLinks)

	case "s":
		// Cycle banner shaders: aurora → plasma → wave → off.
		if m.view == viewMenu {
			if !m.shaderOn {
				m.shaderOn = true
				m.shaderIdx = 0
			} else if m.shaderIdx < len(shader.Presets)-1 {
				m.shaderIdx++
			} else {
				m.shaderOn = false
			}
			return m, m.maybeStartAnim()
		}
		return m, nil

	case "f":
		// Inject a live failover fault on the Stack & Mesh view.
		if m.view == viewStack {
			m.chaosFrames = chaosDurationFrames
			return m, m.maybeStartAnim()
		}
		return m, nil

	case "c":
		if m.view == viewMenu {
			if !m.cowOn {
				m.cowOn = true
				m.cowIdx = 0
			} else {
				m.cowIdx++
				if m.cowIdx >= len(cowFortunes) {
					m.cowOn = false
				}
			}
		}
		return m, nil

	case "i":
		m.imagesOn = !m.imagesOn
		if !m.imagesOn {
			m.albumArt = nil
			m.profileImgRendered = ""
			if m.view == viewAbout && m.profileLoaded {
				m.refreshAbout()
			}
			return m, nil
		}
		m.renderProfileImage()
		if m.view == viewAbout && m.profileLoaded {
			m.refreshAbout()
		}
		return m, m.maybeLoadAlbumArt()
	}

	switch m.view {
	case viewMenu:
		return m.updateMenu(msg)
	case viewBlogList:
		return m.updateBlogList(msg)
	case viewBlogRead, viewAbout, viewLinks:
		switch k {
		case "g", "home":
			m.viewport.GotoTop()
			return m, nil
		case "G", "end":
			m.viewport.GotoBottom()
			return m, nil
		case "u":
			m.viewport.HalfPageUp()
			return m, nil
		case "d":
			m.viewport.HalfPageDown()
			return m, nil
		}
		var cmd tea.Cmd
		m.viewport, cmd = m.viewport.Update(msg)
		return m, cmd
	}
	return m, nil
}

// animRunning reports whether the frame ticker should keep advancing.
func (m Model) animRunning() bool {
	if m.view == viewStack {
		return true
	}
	return m.shaderOn && m.colorful && m.view == viewMenu
}

// maybeStartAnim starts the frame ticker if an animation is active and idle.
func (m *Model) maybeStartAnim() tea.Cmd {
	if m.animRunning() && !m.animTicking {
		m.animTicking = true
		return frameCmd()
	}
	return nil
}

func (m Model) View() tea.View {
	var v tea.View
	v.AltScreen = true
	v.MouseMode = tea.MouseModeCellMotion

	if m.quitting {
		bye := lipgloss.JoinVertical(lipgloss.Left,
			m.styles.Accent.Render("Thanks for visiting — see you on amirsalarsafaei.com"),
			"",
			m.styles.Subtitle.Render(cowsay("So long, and thanks for all the SSH.")),
		)
		v.Content = bye + "\n"
		return v
	}

	var body string
	if m.showHelp {
		body = m.helpView()
	} else {
		switch m.view {
		case viewMenu:
			body = m.menuView()
		case viewAbout, viewLinks:
			if !m.profileLoaded {
				body = m.styles.Spinner.Render(m.spinner.View()) + " loading profile…"
			} else {
				body = m.viewport.View()
			}
		case viewBlogRead:
			body = m.viewport.View()
		case viewBlogList:
			body = m.blogListView()
		case viewStack:
			body = m.stackView()
		}
	}

	divider := m.styles.Divider.Render(strings.Repeat("─", m.contentWidth()))
	v.Content = m.styles.App.Render(
		lipgloss.JoinVertical(lipgloss.Left,
			m.header(),
			divider,
			body,
			"",
			m.footer(),
		),
	)
	return v
}

func (m Model) header() string {
	logo := m.styles.Logo.Render("~/amirsalar")

	type tab struct {
		key   string
		label string
		match bool
	}
	tabs := []tab{
		{"1", "Home", m.view == viewMenu},
		{"2", "About", m.view == viewAbout},
		{"3", "Blog", m.view == viewBlogList || m.view == viewBlogRead},
		{"4", "Stack", m.view == viewStack},
		{"5", "Links", m.view == viewLinks},
	}

	var renderedTabs []string
	for _, t := range tabs {
		text := fmt.Sprintf("%s:%s", t.key, t.label)
		if t.match {
			renderedTabs = append(renderedTabs, m.styles.TabActive.Render(text))
		} else {
			renderedTabs = append(renderedTabs, m.styles.TabInactive.Render(text))
		}
	}

	left := lipgloss.JoinHorizontal(lipgloss.Center, logo, "  ", strings.Join(renderedTabs, " "))
	right := m.headerMeta()
	if right == "" {
		return left
	}
	gap := m.contentWidth() - lipgloss.Width(left) - lipgloss.Width(right)
	if gap < 2 {
		return left
	}
	return left + strings.Repeat(" ", gap) + right
}

func (m Model) headerMeta() string {
	switch {
	case m.isViewportView():
		pct := int(m.viewport.ScrollPercent() * 100)
		return m.styles.Dim.Render(fmt.Sprintf("%3d%%", pct))
	case m.view == viewBlogList && m.blogsLoaded:
		items := m.filteredBlogs()
		if len(items) == 0 {
			return m.styles.Dim.Render("0 posts")
		}
		return m.styles.Dim.Render(fmt.Sprintf("%d/%d", m.blogIdx+1, len(items)))
	case m.view == viewMenu && m.shaderOn && m.colorful:
		preset := shader.Presets[m.shaderIdx%len(shader.Presets)]
		return m.styles.Dim.Render("shader:" + preset.Name)
	case m.view == viewStack:
		if m.chaosFrames > 0 {
			return m.styles.Warn.Render("FAILOVER")
		}
		return m.styles.Accent.Render("LIVE")
	default:
		return ""
	}
}

func (m Model) footer() string {
	var parts []string
	k := func(key, desc string) string {
		return m.styles.Key.Render(key) + " " + m.styles.Dim.Render(desc)
	}
	switch {
	case m.showHelp:
		parts = []string{k("?/esc", "close help")}
	case m.view == viewMenu:
		parts = []string{k("↑/↓", "move"), k("enter", "open"), k("1-5", "tabs"), k("s", "shader"), k("c", "cow"), k("?", "help"), k("q", "quit")}
	case m.view == viewBlogList && m.blogSearching:
		parts = []string{k("type", "filter"), k("enter", "done"), k("esc", "clear")}
	case m.view == viewBlogList:
		parts = []string{k("↑/↓", "move"), k("enter", "read"), k("/", "search"), k("r", "refresh"), k("1-5", "tabs"), k("esc", "back")}
	case m.view == viewStack:
		parts = []string{k("f", "inject fault"), k("1-5", "tabs"), k("esc", "back"), k("?", "help")}
	default:
		parts = []string{k("j/k", "scroll"), k("g/G", "top/end"), k("u/d", "page"), k("1-5", "tabs"), k("esc", "back")}
	}
	return strings.Join(parts, m.styles.Dim.Render("  ·  "))
}

func (m Model) helpView() string {
	rows := []string{
		m.styles.TrackTitle.Render("Keyboard Shortcuts"),
		"",
		fmt.Sprintf("  %s  Switch tabs (Home · About · Blog · Stack · Links)", m.styles.Key.Render("1 .. 5  ")),
		fmt.Sprintf("  %s  Move cursor / scroll (or use mouse wheel)", m.styles.Key.Render("↑/↓ j/k ")),
		fmt.Sprintf("  %s  Jump to top / bottom in reader views", m.styles.Key.Render("g / G   ")),
		fmt.Sprintf("  %s  Half-page up / down", m.styles.Key.Render("u / d   ")),
		fmt.Sprintf("  %s  Filter blog posts by title or tag", m.styles.Key.Render("/       ")),
		fmt.Sprintf("  %s  Inject chaos failover fault on Stack & Mesh", m.styles.Key.Render("f       ")),
		fmt.Sprintf("  %s  Cycle banner shader (aurora → plasma → wave → off)", m.styles.Key.Render("s       ")),
		fmt.Sprintf("  %s  Toggle inline half-block images", m.styles.Key.Render("i       ")),
		fmt.Sprintf("  %s  Summon / cycle the home-screen cow", m.styles.Key.Render("c       ")),
		fmt.Sprintf("  %s  Back / return to menu / quit", m.styles.Key.Render("esc / q ")),
		"",
		m.styles.Dim.Render("  Connect anytime: ssh ssh.amirsalarsafaei.com"),
	}
	card := m.styles.CardAccent.Render(strings.Join(rows, "\n"))
	return lipgloss.Place(m.contentWidth(), m.contentHeight(), lipgloss.Center, lipgloss.Center, card)
}

// contentWidth / contentHeight give the usable area inside the app padding.
func (m Model) contentWidth() int {
	w := m.width - 4 // App padding 1,2 -> 4 horizontal
	if w < 24 {
		w = 24
	}
	return w
}

func (m Model) contentHeight() int {
	// Reserve rows for header, divider, footer and spacing.
	h := m.height - 7
	if h < 6 {
		h = 6
	}
	return h
}

func (m *Model) resizeViewport() {
	w, h := m.contentWidth(), m.contentHeight()
	if !m.readyViewport {
		m.viewport = viewport.New(viewport.WithWidth(w), viewport.WithHeight(h))
		m.readyViewport = true
	} else {
		m.viewport.SetWidth(w)
		m.viewport.SetHeight(h)
	}
}

// renderMarkdown turns markdown into terminal output wrapped to the content width.
func (m Model) renderMarkdown(md string) string {
	r, err := glamour.NewTermRenderer(
		glamour.WithStandardStyle("dark"),
		glamour.WithWordWrap(min(m.contentWidth(), 100)),
	)
	if err != nil {
		return md
	}
	out, err := r.Render(md)
	if err != nil {
		return md
	}
	return out
}

func (m *Model) showMarkdown(md string) {
	m.resizeViewport()
	m.viewport.SetContent(m.renderMarkdown(md))
	m.viewport.GotoTop()
}

// showAbout fills the viewport with a neofetch-style profile header (photo next
// to identity metadata on wide terminals) above the bio, skills, and resume,
// resetting scroll to the top.
func (m *Model) showAbout() {
	m.renderAbout(true)
}

// refreshAbout re-renders the about viewport while preserving the current
// scroll position across resizes, color-profile updates, and image toggles.
func (m *Model) refreshAbout() {
	m.renderAbout(false)
}

func (m *Model) renderAbout(resetTop bool) {
	prevY := 0
	if m.readyViewport && !resetTop {
		prevY = m.viewport.YOffset()
	}
	m.resizeViewport()
	content := m.renderMarkdown(aboutMarkdown(m.profile))
	if m.imagesOn && m.profileImgRendered != "" {
		if m.contentWidth() >= 76 {
			meta := lipgloss.JoinVertical(lipgloss.Left,
				m.styles.Logo.Render("visitor@amirsalar"),
				m.styles.Divider.Render("─────────────────"),
				m.styles.Violet.Render("name  ")+m.styles.Dim.Render(": ")+m.styles.TrackTitle.Render(m.profile.name),
				m.styles.Violet.Render("role  ")+m.styles.Dim.Render(": ")+m.styles.Accent.Render(m.profile.title),
				m.styles.Violet.Render("web   ")+m.styles.Dim.Render(": ")+"https://amirsalarsafaei.com",
				m.styles.Violet.Render("ssh   ")+m.styles.Dim.Render(": ")+"ssh ssh.amirsalarsafaei.com",
				m.styles.Violet.Render("stack ")+m.styles.Dim.Render(": ")+"Go · Rust · TypeScript · Python · NixOS",
			)
			hero := lipgloss.JoinHorizontal(lipgloss.Center, m.profileImgRendered, "   ", meta)
			content = hero + "\n\n" + content
		} else {
			content = m.profileImgRendered + "\n\n" + content
		}
	}
	m.viewport.SetContent(content)
	if resetTop {
		m.viewport.GotoTop()
	} else {
		m.viewport.SetYOffset(prevY)
	}
}

// frameMsg advances the shader and service-mesh animations.
type frameMsg struct{}

func frameCmd() tea.Cmd {
	return tea.Tick(frameInterval, func(time.Time) tea.Msg { return frameMsg{} })
}
