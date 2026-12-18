package ui

import "charm.land/lipgloss/v2"

// Palette aligned with amirsalarsafaei.com's dark emerald terminal design tokens.
var (
	colorPrimary   = lipgloss.Color("#43D9AD") // primary emerald accent
	colorSecondary = lipgloss.Color("#5EF2C2") // bright mint highlight
	colorAccent    = lipgloss.Color("#2BBC8A") // muted emerald border/badge
	colorViolet    = lipgloss.Color("#7F5AF0") // secondary violet
	colorAmber     = lipgloss.Color("#FFCC66") // warning / failover
	colorRed       = lipgloss.Color("#FF7675") // error / fault
	colorCyan      = lipgloss.Color("#4FC3F7") // telemetry info
	colorMuted     = lipgloss.Color("#607B96") // muted label text
	colorBorder    = lipgloss.Color("#1E3A32") // subtle card border
	colorText      = lipgloss.Color("#D6DEEB") // primary readable text
	colorBg        = lipgloss.Color("#080B0A") // near-black canvas
	colorSurface   = lipgloss.Color("#0D1512") // raised panel surface
)

// Styles holds every lipgloss style used by the UI. With Lip Gloss v2 styles
// are pure values: Bubble Tea handles color downsampling for each client's
// terminal automatically.
type Styles struct {
	App       lipgloss.Style
	Title     lipgloss.Style
	Subtitle  lipgloss.Style
	Logo      lipgloss.Style
	Help      lipgloss.Style
	Key       lipgloss.Style
	Dim       lipgloss.Style
	Err       lipgloss.Style
	Warn      lipgloss.Style
	Accent    lipgloss.Style
	Violet    lipgloss.Style
	Cyan      lipgloss.Style
	Spinner   lipgloss.Style
	StatusBar lipgloss.Style
	Divider   lipgloss.Style

	TabActive   lipgloss.Style
	TabInactive lipgloss.Style
	Badge       lipgloss.Style

	MenuItem         lipgloss.Style
	MenuItemSelected lipgloss.Style
	MenuDesc         lipgloss.Style
	MenuDescSelected lipgloss.Style
	MenuKey          lipgloss.Style

	BlogItem         lipgloss.Style
	BlogItemSelected lipgloss.Style
	BlogMeta         lipgloss.Style
	Tag              lipgloss.Style
	SearchBox        lipgloss.Style

	Card       lipgloss.Style
	CardAccent lipgloss.Style
	CardWarn   lipgloss.Style
	CardErr    lipgloss.Style
	NowPlaying lipgloss.Style
	TrackTitle lipgloss.Style
	Pill       lipgloss.Style
	PillLive   lipgloss.Style
	PillWarn   lipgloss.Style
	PillErr    lipgloss.Style

	BannerName lipgloss.Style
}

// NewStyles builds the style set.
func NewStyles() *Styles {
	s := &Styles{}

	s.App = lipgloss.NewStyle().Padding(1, 2)

	s.Title = lipgloss.NewStyle().
		Foreground(colorBg).
		Background(colorPrimary).
		Bold(true).
		Padding(0, 1)

	s.Subtitle = lipgloss.NewStyle().Foreground(colorMuted).Italic(true)
	s.Logo = lipgloss.NewStyle().Foreground(colorSecondary).Bold(true)
	s.Help = lipgloss.NewStyle().Foreground(colorMuted)
	s.Key = lipgloss.NewStyle().Foreground(colorSecondary).Bold(true)
	s.Dim = lipgloss.NewStyle().Foreground(colorMuted)
	s.Err = lipgloss.NewStyle().Foreground(colorRed).Bold(true)
	s.Warn = lipgloss.NewStyle().Foreground(colorAmber).Bold(true)
	s.Accent = lipgloss.NewStyle().Foreground(colorPrimary).Bold(true)
	s.Violet = lipgloss.NewStyle().Foreground(colorViolet).Bold(true)
	s.Cyan = lipgloss.NewStyle().Foreground(colorCyan).Bold(true)
	s.Spinner = lipgloss.NewStyle().Foreground(colorSecondary)

	s.StatusBar = lipgloss.NewStyle().
		Foreground(colorMuted).
		BorderStyle(lipgloss.NormalBorder()).
		BorderTop(true).
		BorderForeground(colorBorder)

	s.Divider = lipgloss.NewStyle().Foreground(colorBorder)

	s.TabActive = lipgloss.NewStyle().
		Foreground(colorBg).
		Background(colorPrimary).
		Bold(true).
		Padding(0, 1)
	s.TabInactive = lipgloss.NewStyle().
		Foreground(colorMuted).
		Padding(0, 1)
	s.Badge = lipgloss.NewStyle().
		Foreground(colorSecondary).
		Background(colorSurface).
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorBorder).
		Padding(0, 1)

	s.MenuItem = lipgloss.NewStyle().Foreground(colorText).PaddingLeft(2)
	s.MenuItemSelected = lipgloss.NewStyle().
		Foreground(colorSecondary).
		Bold(true).
		PaddingLeft(0).
		SetString("▸ ")
	s.MenuDesc = lipgloss.NewStyle().Foreground(colorMuted).PaddingLeft(4)
	s.MenuDescSelected = lipgloss.NewStyle().Foreground(colorPrimary).PaddingLeft(4)
	s.MenuKey = lipgloss.NewStyle().Foreground(colorViolet).Bold(true)

	s.BlogItem = lipgloss.NewStyle().Foreground(colorText).PaddingLeft(2)
	s.BlogItemSelected = lipgloss.NewStyle().Foreground(colorSecondary).Bold(true)
	s.BlogMeta = lipgloss.NewStyle().Foreground(colorMuted)

	s.Tag = lipgloss.NewStyle().
		Foreground(colorBg).
		Background(colorAccent).
		Padding(0, 1).
		MarginRight(1)

	s.SearchBox = lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorPrimary).
		Padding(0, 1).
		Foreground(colorText)

	s.Card = lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorBorder).
		Padding(1, 2)
	s.CardAccent = lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorAccent).
		Padding(1, 2)
	s.CardWarn = lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorAmber).
		Padding(1, 2)
	s.CardErr = lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorRed).
		Padding(1, 2)

	s.NowPlaying = lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorBorder).
		Padding(1, 2)

	s.TrackTitle = lipgloss.NewStyle().Foreground(colorText).Bold(true)

	s.Pill = lipgloss.NewStyle().Foreground(colorBg).Background(colorMuted).Padding(0, 1).Bold(true)
	s.PillLive = lipgloss.NewStyle().Foreground(colorBg).Background(colorPrimary).Padding(0, 1).Bold(true)
	s.PillWarn = lipgloss.NewStyle().Foreground(colorBg).Background(colorAmber).Padding(0, 1).Bold(true)
	s.PillErr = lipgloss.NewStyle().Foreground(colorBg).Background(colorRed).Padding(0, 1).Bold(true)

	s.BannerName = lipgloss.NewStyle().Foreground(colorText).Bold(true)

	return s
}
