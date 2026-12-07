using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AramHelperShell;

internal sealed class MainWindowForm : Form
{
    public const int DefaultNormalWidth = 1600;
    public const int DefaultNormalHeight = 980;
    public const int MiniWidth = 350;
    public const int MiniHeight = 76;

    private const int WmNcHitTest = 0x0084;
    private const int WmNcLButtonDown = 0x00A1;
    private const int WmGetMinMaxInfo = 0x0024;
    private const int HtCaption = 2;
    private const int HtLeft = 10;
    private const int HtRight = 11;
    private const int HtTop = 12;
    private const int HtTopLeft = 13;
    private const int HtTopRight = 14;
    private const int HtBottom = 15;
    private const int HtBottomLeft = 16;
    private const int HtBottomRight = 17;

    private const int DwmwaUseImmersiveDarkMode = 20;
    private const int DwmwaWindowCornerPreference = 33;
    private const int DwmwaBorderColor = 34;
    private const int DwmwcpRound = 2;
    private const uint MonitorDefaultToNearest = 2;

    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

    [DllImport("user32.dll", CharSet = CharSet.Auto)]
    private static extern bool GetMonitorInfo(IntPtr hMonitor, ref MonitorInfo lpmi);

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int dwAttribute, ref int pvAttribute, int cbAttribute);

    [StructLayout(LayoutKind.Sequential)]
    private struct PointStruct
    {
        public int X;
        public int Y;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MinMaxInfo
    {
        public PointStruct ptReserved;
        public PointStruct ptMaxSize;
        public PointStruct ptMaxPosition;
        public PointStruct ptMinTrackSize;
        public PointStruct ptMaxTrackSize;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    private struct MonitorInfo
    {
        public int cbSize;
        public RectStruct rcMonitor;
        public RectStruct rcWork;
        public uint dwFlags;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct RectStruct
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    private readonly string _url;
    private readonly WebView2 _webView;
    private Rectangle _savedNormalBounds;
    private bool _miniMode;
    private bool _allowClose;
    private bool _webViewReady;

    public event Action? WebViewInitializationFailed;

    public MainWindowForm(string url, Icon appIcon, bool miniMode, bool alwaysOnTop)
    {
        _url = url;
        _miniMode = miniMode;

        Text = "ARAM Helper";
        Icon = appIcon;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        AutoScaleMode = AutoScaleMode.None;
        BackColor = Color.FromArgb(17, 26, 39);
        DoubleBuffered = true;
        ShowInTaskbar = true;
        TopMost = alwaysOnTop;

        _savedNormalBounds = ComputeDefaultNormalBounds();

        if (_miniMode)
        {
            var miniSize = GetScaledMiniSize();
            Padding = new Padding(0);
            MinimumSize = miniSize;
            Bounds = new Rectangle(_savedNormalBounds.X, _savedNormalBounds.Y, miniSize.Width, miniSize.Height);
        }
        else
        {
            Padding = new Padding(4);
            MinimumSize = new Size(360, 560);
            Bounds = _savedNormalBounds;
        }

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(11, 17, 26),
        };
        Controls.Add(_webView);

        Load += async (_, _) => await InitializeWebViewAsync();
        SizeChanged += (_, _) => UpdateFrameState();
    }

    public bool IsWebViewReady => _webViewReady;

    public void AllowClose()
    {
        _allowClose = true;
    }

    public void ApplyTopMostState(bool topmost)
    {
        if (TopMost != topmost)
        {
            TopMost = topmost;
        }
    }

    public void ApplyMiniMode(bool miniMode, bool topmost)
    {
        ApplyTopMostState(topmost);
        if (_miniMode == miniMode)
        {
            return;
        }

        if (!_miniMode && WindowState == FormWindowState.Normal)
        {
            _savedNormalBounds = Bounds;
        }

        _miniMode = miniMode;

        if (miniMode)
        {
            if (WindowState == FormWindowState.Maximized)
            {
                WindowState = FormWindowState.Normal;
            }
            var miniSize = GetScaledMiniSize();
            Padding = new Padding(0);
            MinimumSize = miniSize;
            Size = miniSize;
        }
        else
        {
            Padding = new Padding(4);
            MinimumSize = new Size(360, 560);
            if (_savedNormalBounds.Width < 400 || _savedNormalBounds.Height < 400)
            {
                _savedNormalBounds = ComputeDefaultNormalBounds();
            }
            Bounds = ClampBoundsToScreen(_savedNormalBounds);
        }

        Invalidate();
    }

    public void ShowAndActivateWindow(bool topmost)
    {
        ApplyTopMostState(topmost);
        if (!Visible)
        {
            Show();
        }
        if (WindowState == FormWindowState.Minimized)
        {
            WindowState = FormWindowState.Normal;
        }
        BringToFront();
        Activate();
    }

    protected override void OnVisibleChanged(EventArgs e)
    {
        base.OnVisibleChanged(e);
        if (_webViewReady && _webView.CoreWebView2 != null)
        {
            try
            {
                _webView.CoreWebView2.MemoryUsageTargetLevel = Visible
                    ? CoreWebView2MemoryUsageTargetLevel.Normal
                    : CoreWebView2MemoryUsageTargetLevel.Low;
            }
            catch
            {
                // Ignore if WebView2 is tearing down
            }
        }
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        ApplyDwmWindowStyle();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        if (_miniMode || WindowState == FormWindowState.Maximized) return;

        using var pen = new Pen(Color.FromArgb(42, 62, 87), 1f);
        e.Graphics.DrawRectangle(pen, 0, 0, Width - 1, Height - 1);
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!_allowClose && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            Hide();
            return;
        }
        base.OnFormClosing(e);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WmGetMinMaxInfo)
        {
            WmGetMinMaxInfoHandler(m.LParam);
            m.Result = IntPtr.Zero;
            return;
        }

        if (m.Msg == WmNcHitTest && !_miniMode && WindowState == FormWindowState.Normal)
        {
            long raw = m.LParam.ToInt64();
            int screenX = unchecked((short)(raw & 0xFFFF));
            int screenY = unchecked((short)((raw >> 16) & 0xFFFF));
            var pt = PointToClient(new Point(screenX, screenY));
            const int grip = 6;
            bool left = pt.X <= grip;
            bool right = pt.X >= ClientSize.Width - grip;
            bool top = pt.Y <= grip;
            bool bottom = pt.Y >= ClientSize.Height - grip;

            if (top && left) { m.Result = (IntPtr)HtTopLeft; return; }
            if (top && right) { m.Result = (IntPtr)HtTopRight; return; }
            if (bottom && left) { m.Result = (IntPtr)HtBottomLeft; return; }
            if (bottom && right) { m.Result = (IntPtr)HtBottomRight; return; }
            if (left) { m.Result = (IntPtr)HtLeft; return; }
            if (right) { m.Result = (IntPtr)HtRight; return; }
            if (top) { m.Result = (IntPtr)HtTop; return; }
            if (bottom) { m.Result = (IntPtr)HtBottom; return; }
        }

        base.WndProc(ref m);
    }

    private void UpdateFrameState()
    {
        if (!_miniMode)
        {
            Padding = WindowState == FormWindowState.Maximized ? new Padding(0) : new Padding(4);
            if (WindowState == FormWindowState.Normal && Width >= 360 && Height >= 560)
            {
                _savedNormalBounds = Bounds;
            }
        }
        NotifyMaximizedState();
        Invalidate();
    }

    private void NotifyMaximizedState()
    {
        if (!_webViewReady || _webView.CoreWebView2 == null) return;
        try
        {
            bool isMax = WindowState == FormWindowState.Maximized;
            _webView.CoreWebView2.PostWebMessageAsJson(
                $"{{\"type\":\"window-state\",\"maximized\":{(isMax ? "true" : "false")}}}"
            );
        }
        catch
        {
            // Ignore transient shutdown messages
        }
    }

    private async Task InitializeWebViewAsync()
    {
        try
        {
            string userDataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "aram-helper",
                "webview2-profile"
            );
            Directory.CreateDirectory(userDataDir);

            var env = await CoreWebView2Environment.CreateAsync(null, userDataDir);
            await _webView.EnsureCoreWebView2Async(env);

            var core = _webView.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsPinchZoomEnabled = false;
            core.Settings.IsSwipeNavigationEnabled = false;

            core.WebMessageReceived += (_, args) => HandleWebMessage(args.WebMessageAsJson);
            core.NavigationCompleted += (_, _) => NotifyMaximizedState();

            _webViewReady = true;
            core.Navigate(_url);
        }
        catch
        {
            _webViewReady = false;
            WebViewInitializationFailed?.Invoke();
        }
    }

    private void HandleWebMessage(string rawJson)
    {
        try
        {
            using var doc = System.Text.Json.JsonDocument.Parse(rawJson);
            if (!doc.RootElement.TryGetProperty("type", out var typeEl)) return;
            string? msgType = typeEl.GetString();

            switch (msgType)
            {
                case "window-drag":
                    BeginNativeDrag();
                    break;
                case "window-minimize":
                    WindowState = FormWindowState.Minimized;
                    break;
                case "window-maximize":
                    if (!_miniMode)
                    {
                        WindowState = WindowState == FormWindowState.Maximized
                            ? FormWindowState.Normal
                            : FormWindowState.Maximized;
                    }
                    break;
                case "window-hide":
                    Hide();
                    break;
            }
        }
        catch
        {
            // Ignore malformed message
        }
    }

    private void BeginNativeDrag()
    {
        if (IsDisposed || !IsHandleCreated) return;
        ReleaseCapture();
        SendMessage(Handle, WmNcLButtonDown, (IntPtr)HtCaption, IntPtr.Zero);
    }

    private void ApplyDwmWindowStyle()
    {
        try
        {
            int dark = 1;
            DwmSetWindowAttribute(Handle, DwmwaUseImmersiveDarkMode, ref dark, sizeof(int));

            int corner = DwmwcpRound;
            DwmSetWindowAttribute(Handle, DwmwaWindowCornerPreference, ref corner, sizeof(int));

            int borderColorBgr = 0x004D3624; // #24364D subtle hextech slate border
            DwmSetWindowAttribute(Handle, DwmwaBorderColor, ref borderColorBgr, sizeof(int));
        }
        catch
        {
            // Older Windows 10 builds ignore DWM 33/34 attributes safely
        }
    }

    private void WmGetMinMaxInfoHandler(IntPtr lParam)
    {
        var mmi = Marshal.PtrToStructure<MinMaxInfo>(lParam);
        IntPtr monitor = MonitorFromWindow(Handle, MonitorDefaultToNearest);
        if (monitor != IntPtr.Zero)
        {
            var mi = new MonitorInfo { cbSize = Marshal.SizeOf<MonitorInfo>() };
            if (GetMonitorInfo(monitor, ref mi))
            {
                var work = mi.rcWork;
                var mon = mi.rcMonitor;
                mmi.ptMaxPosition.X = Math.Abs(work.Left - mon.Left);
                mmi.ptMaxPosition.Y = Math.Abs(work.Top - mon.Top);
                mmi.ptMaxSize.X = Math.Abs(work.Right - work.Left);
                mmi.ptMaxSize.Y = Math.Abs(work.Bottom - work.Top);
            }
        }

        if (_miniMode)
        {
            var miniSize = GetScaledMiniSize();
            mmi.ptMinTrackSize.X = miniSize.Width;
            mmi.ptMinTrackSize.Y = miniSize.Height;
        }
        else
        {
            mmi.ptMinTrackSize.X = 360;
            mmi.ptMinTrackSize.Y = 560;
        }

        Marshal.StructureToPtr(mmi, lParam, true);
    }

    private Size GetScaledMiniSize()
    {
        double scale = DeviceDpi > 0 ? DeviceDpi / 96.0 : 1.0;
        return new Size(
            (int)Math.Round(MiniWidth * scale),
            (int)Math.Round(MiniHeight * scale)
        );
    }

    private static Rectangle ComputeDefaultNormalBounds()
    {
        var work = Screen.FromPoint(Cursor.Position).WorkingArea;
        int w = Math.Min(DefaultNormalWidth, Math.Max(360, work.Width - 16));
        int h = Math.Min(DefaultNormalHeight, Math.Max(560, work.Height - 16));
        int x = work.Left + Math.Max(0, (work.Width - w) / 2);
        int y = work.Top + Math.Max(0, (work.Height - h) / 2);
        return new Rectangle(x, y, w, h);
    }

    private static Rectangle ClampBoundsToScreen(Rectangle target)
    {
        var work = Screen.FromRectangle(target).WorkingArea;
        int w = Math.Min(target.Width, Math.Max(360, work.Width - 16));
        int h = Math.Min(target.Height, Math.Max(560, work.Height - 16));
        int x = Math.Clamp(target.X, work.Left, Math.Max(work.Left, work.Right - w));
        int y = Math.Clamp(target.Y, work.Top, Math.Max(work.Top, work.Bottom - h));
        return new Rectangle(x, y, w, h);
    }
}
