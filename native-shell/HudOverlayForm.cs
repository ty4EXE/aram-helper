using System.Collections.Concurrent;
using System.Drawing.Drawing2D;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace AramHelperShell;

internal sealed class HudItemTile
{
    public string NameZh { get; init; } = "";
    public string IconUrl { get; init; } = "";
    public string SlotLabel { get; init; } = "";
    public string ReasonZh { get; init; } = "";
    public bool IsCounter { get; init; }
    public bool IsOwned { get; init; }
    public bool IsNextBuy { get; init; }
}

internal sealed class HudDetailRow
{
    public string Tag { get; init; } = "";
    public string Title { get; init; } = "";
    public string Subtitle { get; init; } = "";
    public Color TagColor { get; init; } = Color.FromArgb(200, 155, 60);
}

internal sealed class HudItemStripPanel : Panel
{
    private static readonly HttpClient ImageHttp = new() { Timeout = TimeSpan.FromSeconds(8) };
    private static readonly ConcurrentDictionary<string, Image?> ImageCache = new();
    private static readonly ConcurrentDictionary<string, byte> InFlight = new();

    private List<HudItemTile> _items = new();
    private readonly ToolTip _tooltip = new();
    private int _hoveredIndex = -1;

    public HudItemStripPanel()
    {
        DoubleBuffered = true;
        BackColor = Color.FromArgb(14, 22, 34);
        Height = 48;
        MouseMove += OnStripMouseMove;
        MouseLeave += (_, _) =>
        {
            _hoveredIndex = -1;
            _tooltip.SetToolTip(this, "");
        };
    }

    public void SetItems(List<HudItemTile> items)
    {
        _items = items;
        foreach (var item in items)
        {
            if (!string.IsNullOrWhiteSpace(item.IconUrl))
            {
                EnsureImageLoaded(item.IconUrl);
            }
        }
        Invalidate();
    }

    private void EnsureImageLoaded(string url)
    {
        if (ImageCache.ContainsKey(url) || !InFlight.TryAdd(url, 1)) return;

        _ = Task.Run(async () =>
        {
            try
            {
                byte[] bytes = await ImageHttp.GetByteArrayAsync(url);
                using var ms = new MemoryStream(bytes);
                using var temp = Image.FromStream(ms);
                ImageCache[url] = new Bitmap(temp);
                if (!IsDisposed && IsHandleCreated)
                {
                    BeginInvoke(() => Invalidate());
                }
            }
            catch
            {
                ImageCache[url] = null;
            }
            finally
            {
                InFlight.TryRemove(url, out _);
            }
        });
    }

    private void OnStripMouseMove(object? sender, MouseEventArgs e)
    {
        if (_items.Count == 0) return;
        int tileSize = 36;
        int gap = 8;
        int startX = 8;
        int idx = -1;
        for (int i = 0; i < _items.Count; i++)
        {
            int x = startX + i * (tileSize + gap);
            if (e.X >= x && e.X <= x + tileSize && e.Y >= 6 && e.Y <= 6 + tileSize)
            {
                idx = i;
                break;
            }
        }
        if (idx != _hoveredIndex)
        {
            _hoveredIndex = idx;
            if (idx >= 0)
            {
                var it = _items[idx];
                string tip = string.IsNullOrWhiteSpace(it.ReasonZh)
                    ? $"{it.SlotLabel} · {it.NameZh}"
                    : $"{it.SlotLabel} · {it.NameZh}\n{it.ReasonZh}";
                _tooltip.SetToolTip(this, tip);
            }
            else
            {
                _tooltip.SetToolTip(this, "");
            }
        }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;

        if (_items.Count == 0)
        {
            using var emptyFont = new Font("Microsoft JhengHei UI", 8.5f);
            using var emptyBrush = new SolidBrush(Color.FromArgb(148, 163, 184));
            g.DrawString("等待 ARAM 對戰或模擬出裝資料...", emptyFont, emptyBrush, 10, 16);
            return;
        }

        int tileSize = 36;
        int gap = 8;
        int startX = 8;
        int y = 6;

        using var labelFont = new Font("Microsoft JhengHei UI", 6.5f, FontStyle.Bold);
        using var checkBrush = new SolidBrush(Color.FromArgb(48, 209, 88));
        using var counterBrush = new SolidBrush(Color.FromArgb(10, 200, 185));
        using var darkText = new SolidBrush(Color.FromArgb(6, 16, 14));
        using var placeholderBrush = new SolidBrush(Color.FromArgb(24, 36, 54));

        for (int i = 0; i < Math.Min(7, _items.Count); i++)
        {
            var item = _items[i];
            int x = startX + i * (tileSize + gap);
            var rect = new Rectangle(x, y, tileSize, tileSize);

            if (!string.IsNullOrWhiteSpace(item.IconUrl) &&
                ImageCache.TryGetValue(item.IconUrl, out var img) &&
                img != null)
            {
                g.DrawImage(img, rect);
            }
            else
            {
                g.FillRectangle(placeholderBrush, rect);
            }

            Color borderCol = item.IsNextBuy
                ? Color.FromArgb(240, 200, 90)
                : item.IsOwned
                    ? Color.FromArgb(48, 209, 88)
                    : item.IsCounter
                        ? Color.FromArgb(10, 200, 185)
                        : Color.FromArgb(52, 72, 98);
            float borderWidth = item.IsNextBuy ? 2.2f : 1.4f;
            using var borderPen = new Pen(borderCol, borderWidth);
            g.DrawRectangle(borderPen, x, y, tileSize - 1, tileSize - 1);

            if (item.IsOwned)
            {
                g.FillEllipse(checkBrush, x + tileSize - 12, y + 1, 11, 11);
                g.DrawString("✓", labelFont, darkText, x + tileSize - 11, y);
            }
            else if (item.IsCounter)
            {
                g.FillRectangle(counterBrush, x + 1, y + 1, 19, 11);
                g.DrawString("針對", labelFont, darkText, x + 1, y);
            }
            else if (item.IsNextBuy)
            {
                using var goldBrush = new SolidBrush(Color.FromArgb(200, 155, 60));
                g.FillRectangle(goldBrush, x + 1, y + tileSize - 11, 19, 10);
                g.DrawString("下件", labelFont, darkText, x + 1, y + tileSize - 12);
            }
        }
    }
}

internal sealed class BufferedPanel : Panel
{
    public BufferedPanel()
    {
        DoubleBuffered = true;
    }
}

internal sealed class BufferedFlowPanel : FlowLayoutPanel
{
    public BufferedFlowPanel()
    {
        DoubleBuffered = true;
    }
}

internal sealed class HudOverlayForm : Form
{
    private static readonly Font FontTag = new("Microsoft JhengHei UI", 7f, FontStyle.Bold);
    private static readonly Font FontTitle = new("Microsoft JhengHei UI", 8f, FontStyle.Bold);
    private static readonly Font FontSub = new("Microsoft JhengHei UI", 7.2f);
    private static readonly Font FontAugTop = new("Microsoft JhengHei UI", 7.2f, FontStyle.Bold);
    private static readonly Font FontAugName = new("Microsoft JhengHei UI", 8.2f, FontStyle.Bold);
    private static readonly Font FontAugReason = new("Microsoft JhengHei UI", 6.8f);

    private const int GwlExStyle = -20;
    private const int WsExTransparent = 0x00000020;
    private const int WsExToolWindow = 0x00000080;
    private const int WsExLayered = 0x00080000;
    private const int WsExTopMost = 0x00000008;
    private const int WsExNoActivate = 0x08000000;

    private static readonly IntPtr HwndTopMost = new(-1);
    private const uint SwpNoMove = 0x0002;
    private const uint SwpNoSize = 0x0001;
    private const uint SwpNoActivate = 0x0010;
    private const uint SwpFrameChanged = 0x0020;

    [DllImport("user32.dll", EntryPoint = "GetWindowLong")]
    private static extern int GetWindowLong32(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")]
    private static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll", EntryPoint = "SetWindowLong")]
    private static extern int SetWindowLong32(IntPtr hWnd, int nIndex, int dwNewLong);

    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")]
    private static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(
        IntPtr hWnd,
        IntPtr hWndInsertAfter,
        int x,
        int y,
        int cx,
        int cy,
        uint uFlags
    );

    private static long GetExStyle(IntPtr hWnd) =>
        IntPtr.Size == 8 ? GetWindowLongPtr64(hWnd, GwlExStyle).ToInt64() : GetWindowLong32(hWnd, GwlExStyle);

    private static void SetExStyle(IntPtr hWnd, long style)
    {
        if (IntPtr.Size == 8) SetWindowLongPtr64(hWnd, GwlExStyle, new IntPtr(style));
        else SetWindowLong32(hWnd, GwlExStyle, unchecked((int)style));
    }

    public event Action? LockRequested;
    public event Action? ExitGameModeRequested;
    public event Action? ScanAugmentsRequested;
    public event Action? SwitchVariantRequested;

    private readonly Panel _headerPanel;
    private readonly Label _modeBadgeLabel;
    private readonly Label _heroTitleLabel;
    private readonly Button _scanBtn;
    private readonly Button _lockBtn;
    private readonly Button _exitBtn;
    private readonly Label _alertLabel;
    private readonly Panel _variantBar;
    private readonly Label _variantLabel;
    private readonly Button _switchVariantBtn;
    private readonly Panel _augmentPanel;
    private readonly Label _augmentSummaryLabel;
    private readonly TableLayoutPanel _augmentCardsGrid;
    private readonly HudItemStripPanel _itemStrip;
    private readonly Panel _scrollPanel;
    private readonly FlowLayoutPanel _detailsFlow;

    private string _gameModeHotkey = "Alt+H";
    private string _hudInteractiveHotkey = "F2";
    private string _augmentScanHotkey = "F3";
    private string _switchBuildHotkey = "F5";
    private string _lastRowsSig = "";
    private string _lastItemsSig = "";
    private string _lastAugSig = "";
    private bool _interactive;
    private bool _dragging;
    private Point _dragStartScreen;
    private Point _dragStartForm;

    public bool Interactive => _interactive;

    public HudOverlayForm()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        Size = new Size(354, 344);
        BackColor = Color.FromArgb(11, 17, 26);
        DoubleBuffered = true;
        Opacity = 0.88;

        _headerPanel = new Panel
        {
            Dock = DockStyle.Top,
            Height = 30,
            BackColor = Color.FromArgb(17, 26, 39),
            Padding = new Padding(8, 4, 6, 4),
        };

        _modeBadgeLabel = new Label
        {
            AutoSize = true,
            Location = new Point(8, 7),
            Font = new Font("Microsoft JhengHei UI", 8f, FontStyle.Bold),
            ForeColor = Color.FromArgb(10, 200, 185),
            Text = "🔒 穿透防誤觸 (F2 解鎖)",
        };

        _heroTitleLabel = new Label
        {
            AutoSize = false,
            Size = new Size(100, 18),
            Location = new Point(160, 7),
            Anchor = AnchorStyles.Top | AnchorStyles.Right,
            TextAlign = ContentAlignment.MiddleRight,
            Font = new Font("Microsoft JhengHei UI", 8.5f, FontStyle.Bold),
            ForeColor = Color.FromArgb(232, 224, 204),
            Text = "ARAM HUD",
        };

        _scanBtn = new Button
        {
            Size = new Size(26, 20),
            Location = new Point(268, 5),
            Anchor = AnchorStyles.Top | AnchorStyles.Right,
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(18, 36, 46),
            ForeColor = Color.FromArgb(10, 200, 185),
            Font = new Font("Microsoft JhengHei UI", 7.2f, FontStyle.Bold),
            Text = "掃",
            Visible = false,
            TabStop = false,
        };
        _scanBtn.FlatAppearance.BorderColor = Color.FromArgb(10, 200, 185);
        _scanBtn.Click += (_, _) => ScanAugmentsRequested?.Invoke();

        _lockBtn = new Button
        {
            Size = new Size(24, 20),
            Location = new Point(296, 5),
            Anchor = AnchorStyles.Top | AnchorStyles.Right,
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(26, 38, 56),
            ForeColor = Color.FromArgb(200, 155, 60),
            Font = new Font("Microsoft JhengHei UI", 7.5f, FontStyle.Bold),
            Text = "鎖",
            Visible = false,
            TabStop = false,
        };
        _lockBtn.FlatAppearance.BorderColor = Color.FromArgb(200, 155, 60);
        _lockBtn.Click += (_, _) => LockRequested?.Invoke();

        _exitBtn = new Button
        {
            Size = new Size(26, 20),
            Location = new Point(322, 5),
            Anchor = AnchorStyles.Top | AnchorStyles.Right,
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(24, 34, 48),
            ForeColor = Color.FromArgb(245, 196, 81),
            Font = new Font("Microsoft JhengHei UI", 7.2f, FontStyle.Bold),
            Text = "詳",
            Visible = false,
            TabStop = false,
        };
        _exitBtn.FlatAppearance.BorderColor = Color.FromArgb(140, 110, 48);
        _exitBtn.Click += (_, _) => ExitGameModeRequested?.Invoke();

        _headerPanel.Controls.Add(_modeBadgeLabel);
        _headerPanel.Controls.Add(_heroTitleLabel);
        _headerPanel.Controls.Add(_scanBtn);
        _headerPanel.Controls.Add(_lockBtn);
        _headerPanel.Controls.Add(_exitBtn);

        _headerPanel.MouseDown += OnHeaderMouseDown;
        _headerPanel.MouseMove += OnHeaderMouseMove;
        _headerPanel.MouseUp += OnHeaderMouseUp;
        _modeBadgeLabel.MouseDown += OnHeaderMouseDown;
        _modeBadgeLabel.MouseMove += OnHeaderMouseMove;
        _modeBadgeLabel.MouseUp += OnHeaderMouseUp;
        _heroTitleLabel.MouseDown += OnHeaderMouseDown;
        _heroTitleLabel.MouseMove += OnHeaderMouseMove;
        _heroTitleLabel.MouseUp += OnHeaderMouseUp;

        _alertLabel = new Label
        {
            Dock = DockStyle.Top,
            Height = 24,
            BackColor = Color.FromArgb(20, 30, 44),
            ForeColor = Color.FromArgb(245, 196, 81),
            Font = new Font("Microsoft JhengHei UI", 8f, FontStyle.Bold),
            TextAlign = ContentAlignment.MiddleLeft,
            Padding = new Padding(8, 0, 8, 0),
            Text = "待機中 · 進入 ARAM 自動更新敵我出裝",
        };

        _variantBar = new Panel
        {
            Dock = DockStyle.Top,
            Height = 24,
            BackColor = Color.FromArgb(16, 25, 38),
            Padding = new Padding(8, 2, 6, 2),
            Visible = false,
        };

        _variantLabel = new Label
        {
            Dock = DockStyle.Fill,
            Font = new Font("Microsoft JhengHei UI", 7.6f, FontStyle.Bold),
            ForeColor = Color.FromArgb(182, 204, 228),
            TextAlign = ContentAlignment.MiddleLeft,
            Text = "流派：預設推薦",
        };

        _switchVariantBtn = new Button
        {
            Dock = DockStyle.Right,
            Width = 74,
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(24, 38, 56),
            ForeColor = Color.FromArgb(245, 196, 81),
            Font = new Font("Microsoft JhengHei UI", 7.2f, FontStyle.Bold),
            Text = "F5 換流派",
            TabStop = false,
        };
        _switchVariantBtn.FlatAppearance.BorderColor = Color.FromArgb(140, 110, 48);
        _switchVariantBtn.Click += (_, _) => SwitchVariantRequested?.Invoke();

        _variantBar.Controls.Add(_variantLabel);
        _variantBar.Controls.Add(_switchVariantBtn);

        _augmentPanel = new Panel
        {
            Dock = DockStyle.Top,
            Height = 114,
            BackColor = Color.FromArgb(14, 23, 36),
            Padding = new Padding(6, 4, 6, 4),
            Visible = false,
        };

        _augmentSummaryLabel = new Label
        {
            Dock = DockStyle.Top,
            Height = 18,
            Font = new Font("Microsoft JhengHei UI", 7.8f, FontStyle.Bold),
            ForeColor = Color.FromArgb(10, 200, 185),
            Text = "增幅裝置推薦",
        };

        _augmentCardsGrid = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            ColumnCount = 3,
            RowCount = 1,
            BackColor = Color.Transparent,
            Margin = new Padding(0),
            Padding = new Padding(0, 2, 0, 0),
        };
        _augmentCardsGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.33f));
        _augmentCardsGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.33f));
        _augmentCardsGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.34f));

        _augmentPanel.Controls.Add(_augmentCardsGrid);
        _augmentPanel.Controls.Add(_augmentSummaryLabel);

        _itemStrip = new HudItemStripPanel
        {
            Dock = DockStyle.Top,
        };

        _scrollPanel = new BufferedPanel
        {
            Dock = DockStyle.Fill,
            AutoScroll = true,
            BackColor = Color.FromArgb(13, 20, 31),
            Padding = new Padding(6, 4, 6, 6),
        };
        _scrollPanel.MouseEnter += (_, _) =>
        {
            if (_interactive && CanFocus)
            {
                _scrollPanel.Focus();
            }
        };

        _detailsFlow = new BufferedFlowPanel
        {
            FlowDirection = FlowDirection.TopDown,
            WrapContents = false,
            AutoSize = true,
            AutoSizeMode = AutoSizeMode.GrowAndShrink,
            BackColor = Color.Transparent,
            Margin = new Padding(0),
            Padding = new Padding(0),
        };
        _scrollPanel.Controls.Add(_detailsFlow);

        Controls.Add(_scrollPanel);
        Controls.Add(_itemStrip);
        Controls.Add(_augmentPanel);
        Controls.Add(_variantBar);
        Controls.Add(_alertLabel);
        Controls.Add(_headerPanel);

        RestorePosition();
        Paint += (_, e) =>
        {
            Color border = _interactive
                ? Color.FromArgb(200, 155, 60)
                : Color.FromArgb(30, 44, 62);
            using var pen = new Pen(border, _interactive ? 2f : 1f);
            e.Graphics.DrawRectangle(pen, 0, 0, Width - 1, Height - 1);
        };
    }

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.ExStyle |= WsExTopMost | WsExToolWindow | WsExLayered | WsExNoActivate;
            if (!_interactive)
            {
                cp.ExStyle |= WsExTransparent;
            }
            return cp;
        }
    }

    protected override bool ShowWithoutActivation => !_interactive;

    public void SetHotkeyLabels(string hudInteractiveHotkey, string augmentScanHotkey, string? detailPanelHotkey = null, string? switchBuildHotkey = null)
    {
        _hudInteractiveHotkey = string.IsNullOrWhiteSpace(hudInteractiveHotkey) ? "F2" : hudInteractiveHotkey;
        _augmentScanHotkey = string.IsNullOrWhiteSpace(augmentScanHotkey) ? "F3" : augmentScanHotkey;
        if (!string.IsNullOrWhiteSpace(detailPanelHotkey)) _gameModeHotkey = detailPanelHotkey;
        if (!string.IsNullOrWhiteSpace(switchBuildHotkey)) _switchBuildHotkey = switchBuildHotkey;
        RefreshHeaderBadge();
    }

    private void RefreshHeaderBadge()
    {
        _modeBadgeLabel.Text = _interactive
            ? $"🔓 可觸碰 ({_hudInteractiveHotkey}鎖 · {_gameModeHotkey}詳)"
            : $"🔒 穿透 ({_hudInteractiveHotkey}鎖 · {_augmentScanHotkey}掃 · {_gameModeHotkey}詳)";
        _modeBadgeLabel.ForeColor = _interactive
            ? Color.FromArgb(245, 196, 81)
            : Color.FromArgb(10, 200, 185);
        int w = Math.Max(354, ClientSize.Width);
        _exitBtn.Location = new Point(w - 32, 5);
        _lockBtn.Location = new Point(w - 58, 5);
        _scanBtn.Location = new Point(w - 86, 5);
        int rightEdge = _interactive ? (w - 92) : (w - 8);
        int heroW = Math.Max(70, Math.Min(140, rightEdge - 190));
        _heroTitleLabel.Location = new Point(rightEdge - heroW, 7);
        _heroTitleLabel.Width = heroW;
        _scanBtn.Visible = _interactive;
        _lockBtn.Visible = _interactive;
        _exitBtn.Visible = _interactive;
        _switchVariantBtn.Text = $"{_switchBuildHotkey} 換流派";
    }

    public void SetInteractive(bool interactive)
    {
        _interactive = interactive;

        if (IsHandleCreated)
        {
            long ex = GetExStyle(Handle);
            ex |= WsExTopMost | WsExToolWindow | WsExLayered;
            if (interactive)
            {
                ex &= ~WsExTransparent;
                ex &= ~WsExNoActivate;
            }
            else
            {
                ex |= WsExTransparent | WsExNoActivate;
            }
            SetExStyle(Handle, ex);
            SetWindowPos(
                Handle,
                HwndTopMost,
                0, 0, 0, 0,
                SwpNoMove | SwpNoSize | SwpNoActivate | SwpFrameChanged
            );
        }

        RefreshHeaderBadge();
        _headerPanel.Cursor = interactive ? Cursors.SizeAll : Cursors.Default;
        Invalidate();
    }

    public void ApplyOpacity(double opacity)
    {
        double clamped = Math.Clamp(opacity, 0.45, 1.0);
        if (Math.Abs(Opacity - clamped) > 0.005)
        {
            Opacity = clamped;
        }
    }

    private static int ReadJsonInt(JsonElement obj, string propertyName, int fallback = 0)
    {
        if (!obj.TryGetProperty(propertyName, out var el)) return fallback;
        if (el.ValueKind != JsonValueKind.Number) return fallback;
        if (el.TryGetInt32(out int intVal)) return intVal;
        if (el.TryGetDouble(out double dblVal) && !double.IsNaN(dblVal) && !double.IsInfinity(dblVal))
        {
            return (int)Math.Round(dblVal);
        }
        return fallback;
    }

    public void UpdateFromStateJson(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            string phase = root.TryGetProperty("phase", out var ph) ? ph.GetString() ?? "Idle" : "Idle";
            string statusMsg = root.TryGetProperty("statusMessageZh", out var sm) ? sm.GetString() ?? "" : "";

            var tiles = new List<HudItemTile>();
            var rows = new List<HudDetailRow>();
            string heroTitle = "ARAM HUD";
            string alertLine = statusMsg;
            string variantLine = "";
            bool canSwitchVariant = false;

            if (root.TryGetProperty("inGame", out var ig) && ig.ValueKind == JsonValueKind.Object)
            {
                string champName = ig.TryGetProperty("champion", out var cObj) && cObj.TryGetProperty("nameZh", out var cnEl)
                    ? cnEl.GetString() ?? ""
                    : "";
                int gold = ReadJsonInt(ig, "currentGold");
                heroTitle = $"{champName} · {gold}G";
                (variantLine, canSwitchVariant) = BuildVariantLine(ig);

                if (ig.TryGetProperty("threats", out var threats))
                {
                    if (threats.TryGetProperty("alertsZh", out var alertsEl) &&
                        alertsEl.ValueKind == JsonValueKind.Array &&
                        alertsEl.GetArrayLength() > 0)
                    {
                        alertLine = alertsEl[0].GetString() ?? alertLine;
                    }
                    else
                    {
                        int ap = ReadJsonInt(threats, "apThreat");
                        int ad = ReadJsonInt(threats, "adThreat");
                        int heal = ReadJsonInt(threats, "healingThreat");
                        alertLine = $"威脅指標 · AP {ap} / AD {ad} / 回血 {heal}";
                    }
                }

                if (ig.TryGetProperty("boots", out var bootsEl) && bootsEl.ValueKind == JsonValueKind.Object)
                {
                    var bootTile = ParseTile(bootsEl);
                    tiles.Add(bootTile);
                    rows.Add(new HudDetailRow
                    {
                        Tag = "鞋子",
                        Title = bootTile.NameZh,
                        Subtitle = bootTile.ReasonZh,
                        TagColor = bootTile.IsCounter ? Color.FromArgb(10, 200, 185) : Color.FromArgb(200, 155, 60),
                    });
                }

                if (ig.TryGetProperty("items", out var itemsEl) && itemsEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var it in itemsEl.EnumerateArray())
                    {
                        var tile = ParseTile(it);
                        tiles.Add(tile);
                        rows.Add(new HudDetailRow
                        {
                            Tag = tile.IsOwned ? "已買" : tile.IsNextBuy ? "下件" : tile.IsCounter ? "針對" : tile.SlotLabel,
                            Title = tile.NameZh,
                            Subtitle = tile.ReasonZh,
                            TagColor = tile.IsOwned
                                ? Color.FromArgb(48, 209, 88)
                                : tile.IsCounter
                                    ? Color.FromArgb(10, 200, 185)
                                    : Color.FromArgb(200, 155, 60),
                        });
                    }
                }

                if (ig.TryGetProperty("enemies", out var enemiesEl) && enemiesEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var en in enemiesEl.EnumerateArray())
                    {
                        string eName = en.TryGetProperty("nameZh", out var nEl) ? nEl.GetString() ?? "" : "";
                        string style = en.TryGetProperty("detectedStyleZh", out var sEl) ? sEl.GetString() ?? "" : "";
                        bool offmeta = en.TryGetProperty("isOffmetaDetected", out var oEl) && oEl.GetBoolean();
                        string? offAlert = en.TryGetProperty("offmetaAlertZh", out var aEl) ? aEl.GetString() : null;
                        rows.Add(new HudDetailRow
                        {
                            Tag = offmeta ? "⚡ 變陣" : "敵方",
                            Title = $"{eName} — {style}",
                            Subtitle = offAlert ?? "常規流派",
                            TagColor = offmeta ? Color.FromArgb(232, 64, 87) : Color.FromArgb(148, 163, 184),
                        });
                    }
                }
            }
            else if (root.TryGetProperty("champSelect", out var cs) && cs.ValueKind == JsonValueKind.Object)
            {
                string champName = cs.TryGetProperty("champion", out var cObj) && cObj.TryGetProperty("nameZh", out var cnEl)
                    ? cnEl.GetString() ?? ""
                    : "";
                heroTitle = $"{champName} · 選角";
                (variantLine, canSwitchVariant) = BuildVariantLine(cs);

                if (cs.TryGetProperty("teamComp", out var tc) &&
                    tc.TryGetProperty("warningsZh", out var wEl) &&
                    wEl.ValueKind == JsonValueKind.Array &&
                    wEl.GetArrayLength() > 0)
                {
                    alertLine = wEl[0].GetString() ?? alertLine;
                }

                if (cs.TryGetProperty("items", out var itemsEl) && itemsEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var it in itemsEl.EnumerateArray())
                    {
                        var tile = ParseTile(it);
                        tiles.Add(tile);
                        rows.Add(new HudDetailRow
                        {
                            Tag = tile.SlotLabel,
                            Title = tile.NameZh,
                            Subtitle = tile.ReasonZh,
                            TagColor = Color.FromArgb(200, 155, 60),
                        });
                    }
                }

                if (cs.TryGetProperty("bench", out var benchEl) && benchEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var b in benchEl.EnumerateArray())
                    {
                        string bName = b.TryGetProperty("nameZh", out var bn) ? bn.GetString() ?? "" : "";
                        string? badge = b.TryGetProperty("compFitBadge", out var cb) ? cb.GetString() : null;
                        if (!string.IsNullOrWhiteSpace(badge))
                        {
                            rows.Add(new HudDetailRow
                            {
                                Tag = "備選",
                                Title = $"{bName} [{badge}]",
                                Subtitle = "可考慮於備選池交換補強陣容",
                                TagColor = Color.FromArgb(10, 200, 185),
                            });
                        }
                    }
                }
            }
            else
            {
                heroTitle = phase == "Lobby" ? "ARAM 大廳" : "ARAM 待機";
                rows.Add(new HudDetailRow
                {
                    Tag = "提示",
                    Title = "已開啟遊戲模式穿透 HUD",
                    Subtitle = $"平時滑鼠穿透；按 {_hudInteractiveHotkey} 解鎖觸碰/滾動，點 [詳] 或 {_gameModeHotkey} 開完整視窗",
                    TagColor = Color.FromArgb(10, 200, 185),
                });
            }

            if (_heroTitleLabel.Text != heroTitle) _heroTitleLabel.Text = heroTitle;
            string nextAlert = string.IsNullOrWhiteSpace(alertLine) ? "ARAM 助手就緒" : alertLine;
            if (_alertLabel.Text != nextAlert) _alertLabel.Text = nextAlert;

            bool showVariantBar = !string.IsNullOrWhiteSpace(variantLine);
            if (_variantBar.Visible != showVariantBar) _variantBar.Visible = showVariantBar;
            if (showVariantBar && _variantLabel.Text != variantLine) _variantLabel.Text = variantLine;
            if (_switchVariantBtn.Visible != canSwitchVariant) _switchVariantBtn.Visible = canSwitchVariant;

            RenderAugmentSection(root);

            string itemsSig = string.Join("|", tiles.Select(t => $"{t.NameZh}:{t.IsOwned}:{t.IsNextBuy}:{t.IsCounter}"));
            if (itemsSig != _lastItemsSig)
            {
                _lastItemsSig = itemsSig;
                _itemStrip.SetItems(tiles);
            }

            RenderDetailRows(rows);
        }
        catch
        {
            // Ignore transient JSON parse failures
        }
    }

    private static void DisposeChildControls(Control.ControlCollection controls)
    {
        for (int i = controls.Count - 1; i >= 0; i--)
        {
            var ctrl = controls[i];
            controls.RemoveAt(i);
            ctrl.Dispose();
        }
    }

    private void RenderAugmentSection(JsonElement root)
    {
        int targetBaseHeight = _variantBar.Visible ? 344 : 320;
        if (!root.TryGetProperty("augmentRecommendation", out var augRec) ||
            augRec.ValueKind != JsonValueKind.Object ||
            !augRec.TryGetProperty("choices", out var choices) ||
            choices.ValueKind != JsonValueKind.Array ||
            choices.GetArrayLength() == 0)
        {
            if (_augmentPanel.Visible || Height != targetBaseHeight)
            {
                _lastAugSig = "";
                _augmentPanel.Visible = false;
                if (Width != 354 || Height != targetBaseHeight)
                {
                    Width = 354;
                    Height = targetBaseHeight;
                    RefreshHeaderBadge();
                }
            }
            return;
        }

        int choiceCount = choices.GetArrayLength();
        int targetCols = Math.Max(3, Math.Min(4, choiceCount));
        int targetWidth = targetCols >= 4 ? 436 : 354;

        string summary = augRec.TryGetProperty("summaryZh", out var sumEl)
            ? sumEl.GetString() ?? "增幅裝置推薦"
            : "增幅裝置推薦";
        bool reroll = augRec.TryGetProperty("shouldReroll", out var rrEl) && rrEl.GetBoolean();
        string augSig = $"{targetCols}:{reroll}:{summary}:" + choices.GetRawText();
        if (augSig == _lastAugSig && _augmentPanel.Visible && Width == targetWidth)
        {
            return;
        }
        _lastAugSig = augSig;

        _augmentSummaryLabel.Text = reroll ? $"🎲 {summary}" : $"✦ {summary}";
        _augmentSummaryLabel.ForeColor = reroll
            ? Color.FromArgb(245, 196, 81)
            : Color.FromArgb(10, 200, 185);

        _augmentCardsGrid.SuspendLayout();
        DisposeChildControls(_augmentCardsGrid.Controls);
        if (_augmentCardsGrid.ColumnCount != targetCols)
        {
            _augmentCardsGrid.ColumnCount = targetCols;
            _augmentCardsGrid.ColumnStyles.Clear();
            float pct = 100f / targetCols;
            for (int c = 0; c < targetCols; c++)
            {
                _augmentCardsGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, pct));
            }
        }

        int col = 0;
        foreach (var ch in choices.EnumerateArray())
        {
            if (col >= 4) break;
            string posLabel = ch.TryGetProperty("positionLabelZh", out var pl) ? pl.GetString() ?? "" : "";
            int rank = ReadJsonInt(ch, "rank", 3);
            int score = ReadJsonInt(ch, "score", 60);
            string tier = ch.TryGetProperty("tier", out var tr) ? tr.GetString() ?? "B" : "B";
            bool best = ch.TryGetProperty("isBestPick", out var bp) && bp.GetBoolean();
            string reason = ch.TryGetProperty("reasonZh", out var rs) ? rs.GetString() ?? "" : "";
            string nameZh = "";
            if (ch.TryGetProperty("augment", out var augObj))
            {
                nameZh = augObj.TryGetProperty("nameZh", out var nm) ? nm.GetString() ?? "" : "";
            }

            var card = new BufferedPanel
            {
                Dock = DockStyle.Fill,
                Margin = new Padding(2),
                BackColor = best ? Color.FromArgb(30, 34, 24) : Color.FromArgb(19, 29, 44),
                Padding = new Padding(4, 3, 4, 3),
            };
            card.Paint += (_, e) =>
            {
                Color b = best ? Color.FromArgb(200, 155, 60) : Color.FromArgb(38, 54, 76);
                using var pen = new Pen(b, best ? 1.8f : 1f);
                e.Graphics.DrawRectangle(pen, 0, 0, card.Width - 1, card.Height - 1);
            };

            var topLbl = new Label
            {
                Dock = DockStyle.Top,
                Height = 15,
                Font = FontAugTop,
                ForeColor = best ? Color.FromArgb(245, 196, 81) : Color.FromArgb(148, 163, 184),
                Text = best ? $"[{posLabel}] ★#{rank} {tier}({score})" : $"[{posLabel}] #{rank} {tier}({score})",
            };

            var nameLbl = new Label
            {
                Dock = DockStyle.Top,
                Height = 17,
                Font = FontAugName,
                ForeColor = Color.FromArgb(238, 232, 214),
                Text = nameZh,
            };

            var reasonLbl = new Label
            {
                Dock = DockStyle.Fill,
                Font = FontAugReason,
                ForeColor = Color.FromArgb(168, 184, 206),
                Text = reason,
            };

            card.Controls.Add(reasonLbl);
            card.Controls.Add(nameLbl);
            card.Controls.Add(topLbl);
            _augmentCardsGrid.Controls.Add(card, col, 0);
            col++;
        }

        _augmentCardsGrid.ResumeLayout();

        int targetExpandedHeight = _variantBar.Visible ? 458 : 434;
        if (!_augmentPanel.Visible || Width != targetWidth || Height != targetExpandedHeight)
        {
            _augmentPanel.Visible = true;
            Width = targetWidth;
            Height = targetExpandedHeight;
            RefreshHeaderBadge();
        }
    }

    private static (string text, bool canSwitch) BuildVariantLine(JsonElement holder)
    {
        string activeId = holder.TryGetProperty("activeVariantId", out var av) ? av.GetString() ?? "" : "";
        string label = "";
        int idx = 0;
        int count = 0;

        if (holder.TryGetProperty("variants", out var vars) && vars.ValueKind == JsonValueKind.Array)
        {
            count = vars.GetArrayLength();
            int i = 0;
            foreach (var v in vars.EnumerateArray())
            {
                string id = v.TryGetProperty("id", out var idEl) ? idEl.GetString() ?? "" : "";
                if (id == activeId || i == 0)
                {
                    label = v.TryGetProperty("labelZh", out var lbEl) ? lbEl.GetString() ?? "" : "";
                    if (id == activeId) idx = i;
                }
                i++;
            }
        }

        string questTag = "";
        if (holder.TryGetProperty("activeQuests", out var qs) && qs.ValueKind == JsonValueKind.Array && qs.GetArrayLength() > 0)
        {
            var names = new List<string>();
            foreach (var q in qs.EnumerateArray())
            {
                string qName = q.TryGetProperty("labelZh", out var qn) ? qn.GetString() ?? "" : "";
                bool done = q.TryGetProperty("completed", out var dc) && dc.GetBoolean();
                if (!string.IsNullOrWhiteSpace(qName))
                {
                    names.Add(done ? $"{qName}✓" : qName);
                }
            }
            if (names.Count > 0)
            {
                questTag = " · ✦" + string.Join("/", names);
            }
        }

        if (string.IsNullOrWhiteSpace(label))
        {
            return (questTag.TrimStart(' ', '·'), false);
        }

        string indexStr = count > 1 ? $" ({idx + 1}/{count})" : "";
        return ($"流派：{label}{indexStr}{questTag}", count > 1);
    }

    private static HudItemTile ParseTile(JsonElement el) => new()
    {
        NameZh = el.TryGetProperty("nameZh", out var n) ? n.GetString() ?? "" : "",
        IconUrl = el.TryGetProperty("iconUrl", out var u) ? u.GetString() ?? "" : "",
        SlotLabel = el.TryGetProperty("slotLabel", out var s) ? s.GetString() ?? "" : "",
        ReasonZh = el.TryGetProperty("reasonZh", out var r) ? r.GetString() ?? "" : "",
        IsCounter = el.TryGetProperty("isCounter", out var c) && c.GetBoolean(),
        IsOwned = el.TryGetProperty("isOwned", out var o) && o.GetBoolean(),
        IsNextBuy = el.TryGetProperty("isNextBuy", out var nb) && nb.GetBoolean(),
    };

    private void RenderDetailRows(List<HudDetailRow> rows)
    {
        string sig = string.Join("|", rows.Select(r => $"{r.Tag}:{r.Title}:{r.Subtitle}"));
        if (sig == _lastRowsSig)
        {
            return;
        }
        _lastRowsSig = sig;

        int savedScrollY = -_scrollPanel.AutoScrollPosition.Y;
        _detailsFlow.SuspendLayout();
        DisposeChildControls(_detailsFlow.Controls);

        int rowWidth = Math.Max(302, _scrollPanel.ClientSize.Width - 26);
        foreach (var row in rows)
        {
            var card = new BufferedPanel
            {
                Width = rowWidth,
                Height = 36,
                Margin = new Padding(0, 0, 0, 4),
                BackColor = Color.FromArgb(18, 28, 43),
            };

            var tagLbl = new Label
            {
                Text = row.Tag,
                AutoSize = false,
                Size = new Size(44, 18),
                Location = new Point(5, 4),
                TextAlign = ContentAlignment.MiddleCenter,
                Font = FontTag,
                BackColor = Color.FromArgb(24, 38, 56),
                ForeColor = row.TagColor,
            };

            var titleLbl = new Label
            {
                Text = row.Title,
                AutoSize = false,
                Size = new Size(rowWidth - 58, 16),
                Location = new Point(54, 3),
                Font = FontTitle,
                ForeColor = Color.FromArgb(232, 224, 204),
            };

            var subLbl = new Label
            {
                Text = row.Subtitle,
                AutoSize = false,
                Size = new Size(rowWidth - 58, 14),
                Location = new Point(54, 19),
                Font = FontSub,
                ForeColor = Color.FromArgb(156, 174, 198),
            };

            card.Controls.Add(tagLbl);
            card.Controls.Add(titleLbl);
            card.Controls.Add(subLbl);
            _detailsFlow.Controls.Add(card);
        }

        _detailsFlow.ResumeLayout();
        if (savedScrollY > 0)
        {
            _scrollPanel.AutoScrollPosition = new Point(0, savedScrollY);
        }
    }

    private void OnHeaderMouseDown(object? sender, MouseEventArgs e)
    {
        if (!_interactive || e.Button != MouseButtons.Left) return;
        _dragging = true;
        _dragStartScreen = Cursor.Position;
        _dragStartForm = Location;
    }

    private void OnHeaderMouseMove(object? sender, MouseEventArgs e)
    {
        if (!_dragging) return;
        var cur = Cursor.Position;
        Location = new Point(
            _dragStartForm.X + (cur.X - _dragStartScreen.X),
            _dragStartForm.Y + (cur.Y - _dragStartScreen.Y)
        );
    }

    private void OnHeaderMouseUp(object? sender, MouseEventArgs e)
    {
        if (!_dragging) return;
        _dragging = false;
        SavePosition();
    }

    private static string GetHudPosPath()
    {
        string dir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "aram-helper"
        );
        Directory.CreateDirectory(dir);
        return Path.Combine(dir, "hud-pos.json");
    }

    private void RestorePosition()
    {
        Rectangle area = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1920, 1080);
        int defaultX = Math.Max(area.Left + 16, area.Right - Width - 20);
        int defaultY = area.Top + 20;

        try
        {
            string path = GetHudPosPath();
            if (File.Exists(path))
            {
                using var doc = JsonDocument.Parse(File.ReadAllText(path));
                int x = doc.RootElement.GetProperty("x").GetInt32();
                int y = doc.RootElement.GetProperty("y").GetInt32();
                var pt = new Point(x, y);
                var screen = Screen.FromPoint(pt).WorkingArea;
                Location = new Point(
                    Math.Clamp(x, screen.Left, Math.Max(screen.Left, screen.Right - Width)),
                    Math.Clamp(y, screen.Top, Math.Max(screen.Top, screen.Bottom - Height))
                );
                return;
            }
        }
        catch
        {
            // Fall back to top-right
        }

        Location = new Point(defaultX, defaultY);
    }

    private void SavePosition()
    {
        try
        {
            File.WriteAllText(GetHudPosPath(), $"{{\"x\":{Location.X},\"y\":{Location.Y}}}");
        }
        catch
        {
            // Ignore persistence errors
        }
    }
}
