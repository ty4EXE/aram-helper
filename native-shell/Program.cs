using System.Diagnostics;
using System.Drawing.Drawing2D;
using System.IO.Compression;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Win32;

namespace AramHelperShell;

internal static class Program
{
    private const int Port = 41735;
    private const string WakeEventName = @"Local\AramHelperWakeEvent";
    private static readonly string BaseUrl = $"http://127.0.0.1:{Port}";

    [STAThread]
    private static void Main()
    {
        using var mutex = new Mutex(true, @"Local\AramHelperShellSingleton", out bool createdNew);
        if (!createdNew)
        {
            // Another instance is already running; wake its window via event or handle fallback.
            try
            {
                using var wakeEvent = EventWaitHandle.OpenExisting(WakeEventName);
                wakeEvent.Set();
                return;
            }
            catch
            {
                var existing = WindowHelper.FindAramWindow();
                if (existing != IntPtr.Zero)
                {
                    WindowHelper.ShowAndFocus(existing, topmost: false);
                }
            }
            return;
        }

        ApplicationConfiguration.Initialize();
        using var ctx = new TrayAppContext();
        Application.Run(ctx);
    }
}

internal sealed class HotkeyWindow : NativeWindow, IDisposable
{
    private const int WhKeyboardLl = 13;
    private const int WmKeyDown = 0x0100;
    private const int WmKeyUp = 0x0101;
    private const int WmSysKeyDown = 0x0104;
    private const int WmSysKeyUp = 0x0105;

    private const uint ModAlt = 0x0001;
    private const uint ModCtrl = 0x0002;
    private const uint ModShift = 0x0004;
    private const uint ModWin = 0x0008;

    private const int HotkeyToggleVisibility = 0x4152;
    private const int HotkeyToggleGameMode = 0x4153;
    private const int HotkeyToggleHudLock = 0x4154;
    private const int HotkeyScanAugments = 0x4155;
    private const int HotkeyOpenDetailPanel = 0x4156;

    private readonly record struct HotkeyBinding(int Id, uint Modifiers, uint Vk);

    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

    public event Action? HotkeyPressed;
    public event Action? GameModeHotkeyPressed;
    public event Action? HudInteractiveHotkeyPressed;
    public event Action? AugmentScanHotkeyPressed;
    public event Action? DetailPanelHotkeyPressed;

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr GetModuleHandle(string? lpModuleName);

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    private readonly LowLevelKeyboardProc _hookProc;
    private readonly IntPtr _hookId;
    private readonly HashSet<uint> _downKeys = new();
    private readonly HashSet<int> _pollDownIds = new();
    private readonly Dictionary<int, long> _lastFiredMs = new();
    private readonly System.Windows.Forms.Timer _fallbackPollTimer;
    private readonly Control _marshalControl;
    private volatile HotkeyBinding[] _bindings = Array.Empty<HotkeyBinding>();

    public HotkeyWindow()
    {
        CreateHandle(new CreateParams());
        _marshalControl = new Control();
        _ = _marshalControl.Handle;

        _hookProc = HookCallback;
        using var curProc = Process.GetCurrentProcess();
        using var curMod = curProc.MainModule;
        IntPtr hMod = GetModuleHandle(curMod?.ModuleName);
        _hookId = SetWindowsHookEx(WhKeyboardLl, _hookProc, hMod, 0);

        UpdateHotkeys("Alt+E", "Alt+H", "F2", "F3", "F4");

        // Fallback edge-triggered poll in case foreground raw-input isolates WH_KEYBOARD_LL
        _fallbackPollTimer = new System.Windows.Forms.Timer { Interval = 55 };
        _fallbackPollTimer.Tick += (_, _) => PollKeyStatesFallback();
        _fallbackPollTimer.Start();
    }

    public void UpdateHotkeys(
        string toggleKey,
        string gameModeKey,
        string hudLockKey,
        string augmentScanKey,
        string detailPanelKey)
    {
        var list = new List<HotkeyBinding>(5);
        if (TryParseHotkey(toggleKey, out uint m1, out uint k1)) list.Add(new(HotkeyToggleVisibility, m1, k1));
        if (TryParseHotkey(gameModeKey, out uint m2, out uint k2)) list.Add(new(HotkeyToggleGameMode, m2, k2));
        if (TryParseHotkey(hudLockKey, out uint m3, out uint k3)) list.Add(new(HotkeyToggleHudLock, m3, k3));
        if (TryParseHotkey(augmentScanKey, out uint m4, out uint k4)) list.Add(new(HotkeyScanAugments, m4, k4));
        if (TryParseHotkey(detailPanelKey, out uint m5, out uint k5)) list.Add(new(HotkeyOpenDetailPanel, m5, k5));
        _bindings = list.ToArray();
    }

    private static uint ReadCurrentModifiers()
    {
        uint mods = 0;
        if ((GetAsyncKeyState(0x12) & 0x8000) != 0) mods |= ModAlt;
        if ((GetAsyncKeyState(0x11) & 0x8000) != 0) mods |= ModCtrl;
        if ((GetAsyncKeyState(0x10) & 0x8000) != 0) mods |= ModShift;
        if (((GetAsyncKeyState(0x5B) | GetAsyncKeyState(0x5C)) & 0x8000) != 0) mods |= ModWin;
        return mods;
    }

    private IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0)
        {
            int msg = wParam.ToInt32();
            uint vk = (uint)Marshal.ReadInt32(lParam);

            if (msg == WmKeyUp || msg == WmSysKeyUp)
            {
                _downKeys.Remove(vk);
            }
            else if (msg == WmKeyDown || msg == WmSysKeyDown)
            {
                if (_downKeys.Add(vk))
                {
                    uint mods = ReadCurrentModifiers();
                    var bindings = _bindings;
                    for (int i = 0; i < bindings.Length; i++)
                    {
                        if (bindings[i].Vk == vk && bindings[i].Modifiers == mods)
                        {
                            int id = bindings[i].Id;
                            TriggerActionDebounced(id);
                            break;
                        }
                    }
                }
            }
        }
        return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    private void PollKeyStatesFallback()
    {
        uint mods = ReadCurrentModifiers();
        var bindings = _bindings;
        for (int i = 0; i < bindings.Length; i++)
        {
            var b = bindings[i];
            bool keyDown = (GetAsyncKeyState((int)b.Vk) & 0x8000) != 0 && b.Modifiers == mods;
            if (keyDown)
            {
                if (_pollDownIds.Add(b.Id))
                {
                    TriggerActionDebounced(b.Id);
                }
            }
            else
            {
                _pollDownIds.Remove(b.Id);
            }
        }
    }

    private void TriggerActionDebounced(int id)
    {
        long now = Environment.TickCount64;
        lock (_lastFiredMs)
        {
            if (_lastFiredMs.TryGetValue(id, out long prev) && now - prev < 260)
            {
                return;
            }
            _lastFiredMs[id] = now;
        }

        if (_marshalControl.IsDisposed || !_marshalControl.IsHandleCreated) return;
        try
        {
            _marshalControl.BeginInvoke(() =>
            {
                switch (id)
                {
                    case HotkeyToggleVisibility:
                        HotkeyPressed?.Invoke();
                        break;
                    case HotkeyToggleGameMode:
                        GameModeHotkeyPressed?.Invoke();
                        break;
                    case HotkeyToggleHudLock:
                        HudInteractiveHotkeyPressed?.Invoke();
                        break;
                    case HotkeyScanAugments:
                        AugmentScanHotkeyPressed?.Invoke();
                        break;
                    case HotkeyOpenDetailPanel:
                        DetailPanelHotkeyPressed?.Invoke();
                        break;
                }
            });
        }
        catch
        {
            // Ignore during shutdown
        }
    }

    public static bool TryParseHotkey(string? spec, out uint modifiers, out uint vk)
    {
        modifiers = 0;
        vk = 0;
        if (string.IsNullOrWhiteSpace(spec)) return false;

        var parts = spec.Split('+', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (parts.Length == 0) return false;

        for (int i = 0; i < parts.Length - 1; i++)
        {
            string mod = parts[i].ToUpperInvariant();
            switch (mod)
            {
                case "ALT": modifiers |= ModAlt; break;
                case "CTRL":
                case "CONTROL": modifiers |= ModCtrl; break;
                case "SHIFT": modifiers |= ModShift; break;
                case "WIN":
                case "META": modifiers |= ModWin; break;
            }
        }

        string keyPart = parts[^1].ToUpperInvariant();
        if (keyPart.Length == 1 && keyPart[0] >= 'A' && keyPart[0] <= 'Z')
        {
            vk = (uint)keyPart[0];
            return true;
        }
        if (keyPart.Length == 1 && keyPart[0] >= '0' && keyPart[0] <= '9')
        {
            vk = (uint)keyPart[0];
            return true;
        }
        if (keyPart.StartsWith("F", StringComparison.Ordinal) &&
            int.TryParse(keyPart[1..], out int fn) && fn >= 1 && fn <= 24)
        {
            vk = (uint)(0x70 + (fn - 1));
            return true;
        }
        if (keyPart.StartsWith("NUMPAD", StringComparison.Ordinal) &&
            int.TryParse(keyPart[6..], out int np) && np >= 0 && np <= 9)
        {
            vk = (uint)(0x60 + np);
            return true;
        }

        vk = keyPart switch
        {
            "`" or "~" or "BACKQUOTE" or "OEM3" => (uint)Keys.Oemtilde,
            "TAB" => (uint)Keys.Tab,
            "SPACE" => (uint)Keys.Space,
            "INSERT" => (uint)Keys.Insert,
            "DELETE" => (uint)Keys.Delete,
            "HOME" => (uint)Keys.Home,
            "END" => (uint)Keys.End,
            "PAGEUP" => (uint)Keys.PageUp,
            "PAGEDOWN" => (uint)Keys.PageDown,
            "PAUSE" => (uint)Keys.Pause,
            "MINUS" or "-" => (uint)Keys.OemMinus,
            "EQUAL" or "=" => (uint)Keys.Oemplus,
            "[" => (uint)Keys.OemOpenBrackets,
            "]" => (uint)Keys.OemCloseBrackets,
            ";" => (uint)Keys.OemSemicolon,
            "'" => (uint)Keys.OemQuotes,
            "," => (uint)Keys.Oemcomma,
            "." => (uint)Keys.OemPeriod,
            "/" => (uint)Keys.OemQuestion,
            "\\" => (uint)Keys.OemPipe,
            _ => Enum.TryParse<Keys>(keyPart, ignoreCase: true, out var parsed) ? (uint)parsed : 0u,
        };

        return vk != 0;
    }

    public void Dispose()
    {
        _fallbackPollTimer.Stop();
        _fallbackPollTimer.Dispose();
        if (_hookId != IntPtr.Zero)
        {
            UnhookWindowsHookEx(_hookId);
        }
        _marshalControl.Dispose();
        if (Handle != IntPtr.Zero)
        {
            DestroyHandle();
        }
    }
}

internal static class WindowHelper
{
    private static readonly IntPtr HwndTopMost = new(-1);
    private static readonly IntPtr HwndNoTopMost = new(-2);
    private const uint SwpNoMove = 0x0002;
    private const uint SwpNoActivate = 0x0010;
    private const uint SwpShowWindow = 0x0040;
    private const int SwHide = 0;
    private const int SwShow = 5;
    private const int SwRestore = 9;

    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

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

    [DllImport("user32.dll")]
    private static extern uint GetDpiForWindow(IntPtr hWnd);

    public static IntPtr FindAramWindow()
    {
        IntPtr found = IntPtr.Zero;
        EnumWindows((hWnd, _) =>
        {
            int len = GetWindowTextLength(hWnd);
            if (len <= 0) return true;
            var title = new StringBuilder(len + 1);
            GetWindowText(hWnd, title, title.Capacity);
            string text = title.ToString();
            if (!text.Contains("ARAM Helper", StringComparison.Ordinal)) return true;

            var cls = new StringBuilder(64);
            GetClassName(hWnd, cls, cls.Capacity);
            if (cls.ToString().StartsWith("Chrome_WidgetWin", StringComparison.Ordinal))
            {
                found = hWnd;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    public static void HideWindow(IntPtr hWnd)
    {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
        ShowWindow(hWnd, SwHide);
    }

    public static void ShowAndFocus(IntPtr hWnd, bool topmost)
    {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
        ShowWindow(hWnd, IsIconic(hWnd) ? SwRestore : SwShow);
        SetWindowPos(
            hWnd,
            topmost ? HwndTopMost : HwndNoTopMost,
            0, 0, 0, 0,
            SwpNoMove | 0x0001 /* SWP_NOSIZE */ | SwpShowWindow
        );
        SetForegroundWindow(hWnd);
    }

    public static void ApplyTopMost(IntPtr hWnd, bool topmost)
    {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
        SetWindowPos(
            hWnd,
            topmost ? HwndTopMost : HwndNoTopMost,
            0, 0, 0, 0,
            SwpNoMove | 0x0001 /* SWP_NOSIZE */ | SwpNoActivate
        );
    }

    public static void ResizeWindow(IntPtr hWnd, int logicalW, int logicalH, bool topmost)
    {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
        uint dpi = GetDpiForWindow(hWnd);
        double scale = dpi > 0 ? dpi / 96.0 : 1.0;
        int w = (int)Math.Round(logicalW * scale);
        int h = (int)Math.Round(logicalH * scale);
        SetWindowPos(
            hWnd,
            topmost ? HwndTopMost : HwndNoTopMost,
            0, 0, w, h,
            SwpNoMove | SwpNoActivate
        );
    }
}

internal sealed class TrayAppContext : ApplicationContext
{
    private const int Port = 41735;
    private static readonly string BaseUrl = $"http://127.0.0.1:{Port}";

    private readonly NotifyIcon _trayIcon;
    private readonly HotkeyWindow _hotkeyWindow;
    private readonly Control _uiMarshal;
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(10) };
    private readonly CancellationTokenSource _cts = new();

    private readonly ToolStripMenuItem _visibilityItem;
    private readonly ToolStripMenuItem _detailPanelItem;
    private readonly ToolStripMenuItem _gameModeItem;
    private readonly ToolStripMenuItem _hudInteractiveItem;
    private readonly ToolStripMenuItem _scanAugmentsItem;
    private readonly ToolStripMenuItem _pinItem;
    private readonly ToolStripMenuItem _miniItem;
    private readonly ToolStripMenuItem _autostartItem;
    private readonly HudOverlayForm _hudOverlay;
    private readonly AugmentScanner _augmentScanner;
    private readonly EventWaitHandle _wakeEvent;

    private MainWindowForm? _mainWindow;
    private bool _useEdgeFallback;
    private Process? _nodeProcess;
    private IntPtr _edgeHwnd = IntPtr.Zero;
    private bool _alwaysOnTop;
    private bool _miniMode;
    private bool _autostart;
    private bool _gameMode;
    private bool _hudInteractive;
    private double _hudOpacity = 0.88;
    private bool _autoDetectAugments = true;
    private string _currentPhase = "Idle";
    private string _hotkeyToggle = "Alt+E";
    private string _hotkeyGameMode = "Alt+H";
    private string _hotkeyHudInteractive = "F2";
    private string _hotkeyAugmentScan = "F3";
    private string _hotkeyDetailPanel = "F4";
    private string? _lastStateJson;
    private bool _disposed;

    public TrayAppContext()
    {
        _augmentScanner = new AugmentScanner(Port);
        _wakeEvent = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\AramHelperWakeEvent");

        _visibilityItem = new ToolStripMenuItem("顯示 / 隱藏 (Alt+E)", null, (_, _) => ToggleWindowVisibility());
        _detailPanelItem = new ToolStripMenuItem("召喚 / 切換完整詳細面板 (F4)", null, async (_, _) => await ToggleDetailPanelAsync());
        _gameModeItem = new ToolStripMenuItem("遊戲模式 HUD (Alt+H)", null, async (_, _) => await PostToggleGameModeAsync());
        _hudInteractiveItem = new ToolStripMenuItem("HUD 可觸碰與滾動 (F2)", null, async (_, _) => await PostToggleHudInteractiveAsync());
        _scanAugmentsItem = new ToolStripMenuItem("掃描增幅裝置 (F3)", null, (_, _) => _ = _augmentScanner.ScanScreenAsync(isAuto: false, _cts.Token));
        _pinItem = new ToolStripMenuItem("視窗置頂", null, async (_, _) => await PostTogglePinAsync());
        _miniItem = new ToolStripMenuItem("迷你條模式", null, async (_, _) => await PostToggleMiniAsync());
        _autostartItem = new ToolStripMenuItem("開機自動啟動", null, async (_, _) => await PostToggleAutostartAsync());

        var menu = new ContextMenuStrip();
        menu.Items.Add(_visibilityItem);
        menu.Items.Add(_detailPanelItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(_gameModeItem);
        menu.Items.Add(_hudInteractiveItem);
        menu.Items.Add(_scanAugmentsItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(_pinItem);
        menu.Items.Add(_miniItem);
        menu.Items.Add(_autostartItem);
        menu.Items.Add("重新整理版本快取", null, async (_, _) => await PostSimpleAsync("/api/refresh-cache", "{}"));
        menu.Items.Add("檢查版本更新 (GitHub)", null, async (_, _) =>
        {
            await PostSimpleAsync("/api/update/check", "{}");
            RunOnUi(ShowOrCreateMainWindow);
        });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("結束 ARAM Helper", null, (_, _) => ExitAll());

        _trayIcon = new NotifyIcon
        {
            Icon = CreateHextechIcon(),
            Text = "ARAM Helper — Alt+E 顯隱 | F2 觸碰 | F3 掃增幅",
            ContextMenuStrip = menu,
            Visible = true,
        };
        _trayIcon.MouseClick += (_, e) =>
        {
            if (e.Button == MouseButtons.Left)
            {
                ToggleWindowVisibility();
            }
        };

        _hudOverlay = new HudOverlayForm();
        _hudOverlay.LockRequested += () => _ = PostSetHudInteractiveAsync(false);
        _hudOverlay.ExitGameModeRequested += () => _ = PostSetGameModeAsync(false);
        _hudOverlay.ScanAugmentsRequested += () => _ = _augmentScanner.ScanScreenAsync(isAuto: false, _cts.Token);

        _hotkeyWindow = new HotkeyWindow();
        _hotkeyWindow.HotkeyPressed += ToggleWindowVisibility;
        _hotkeyWindow.GameModeHotkeyPressed += () => _ = PostToggleGameModeAsync();
        _hotkeyWindow.HudInteractiveHotkeyPressed += () => _ = PostToggleHudInteractiveAsync();
        _hotkeyWindow.AugmentScanHotkeyPressed += () => _ = _augmentScanner.ScanScreenAsync(isAuto: false, _cts.Token);
        _hotkeyWindow.DetailPanelHotkeyPressed += () => _ = ToggleDetailPanelAsync();
        _uiMarshal = new Control();
        _ = _uiMarshal.Handle;

        Application.ApplicationExit += (_, _) => Cleanup();
        AppDomain.CurrentDomain.ProcessExit += (_, _) => Cleanup();

        _ = Task.Run(() => ListenWakeSignal(_cts.Token));
        _ = InitializeAsync();
    }

    private async Task InitializeAsync()
    {
        try
        {
            StartNodeBackend();
            await WaitForBackendAsync(_cts.Token);
            await SyncInitialStateAsync(_cts.Token);
            RunOnUi(() =>
            {
                ApplyUpdatedHotkeys();
                if (_gameMode)
                {
                    ApplyGameModeVisuals(showWindow: true);
                }
                else
                {
                    ShowOrCreateMainWindow();
                }
            });
            _ = ListenSseEventsAsync(_cts.Token);
            _ = RunAutoAugmentScanLoopAsync(_cts.Token);
        }
        catch (OperationCanceledException)
        {
            // Exiting cleanly
        }
        catch (Exception ex)
        {
            _trayIcon.ShowBalloonTip(
                4000,
                "ARAM Helper 啟動異常",
                ex.Message,
                ToolTipIcon.Error
            );
        }
    }

    private static string? FindProjectRoot()
    {
        var starts = new[]
        {
            Environment.CurrentDirectory,
            AppContext.BaseDirectory,
        };

        foreach (var start in starts)
        {
            var dir = new DirectoryInfo(start);
            for (int i = 0; i < 6 && dir != null; i++)
            {
                string serverEntry = Path.Combine(dir.FullName, "dist-server", "server", "index.js");
                if (File.Exists(serverEntry))
                {
                    return dir.FullName;
                }
                dir = dir.Parent;
            }
        }
        return null;
    }

    private static string ResolveNodeExecutable(string root)
    {
        string[] candidates =
        {
            Path.Combine(root, "runtime", "node.exe"),
            Path.Combine(AppContext.BaseDirectory, "runtime", "node.exe"),
            Path.Combine(AppContext.BaseDirectory, "node.exe"),
        };

        foreach (var path in candidates)
        {
            if (File.Exists(path)) return path;
        }
        return "node";
    }

    private void StartNodeBackend()
    {
        string? root = FindProjectRoot();
        if (root == null)
        {
            throw new InvalidOperationException("找不到 dist-server/server/index.js，請先執行 npm run build");
        }

        CleanupStaleBackend();

        string serverEntry = Path.Combine(root, "dist-server", "server", "index.js");
        string nodeExe = ResolveNodeExecutable(root);
        var psi = new ProcessStartInfo
        {
            FileName = nodeExe,
            Arguments = $"\"{serverEntry}\"",
            WorkingDirectory = root,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = false,
            RedirectStandardError = false,
        };
        psi.Environment["PORT"] = Port.ToString();
        _nodeProcess = Process.Start(psi);
    }

    private void CleanupStaleBackend()
    {
        try
        {
            using var quickHttp = new HttpClient { Timeout = TimeSpan.FromMilliseconds(450) };
            using var emptyContent = new StringContent("{}", Encoding.UTF8, "application/json");
            quickHttp.PostAsync($"{BaseUrl}/api/shutdown", emptyContent).GetAwaiter().GetResult();
            Thread.Sleep(150);
        }
        catch
        {
            // No prior backend listening or older version without /api/shutdown
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "powershell",
                Arguments = "-NoProfile -WindowStyle Hidden -Command \"Get-CimInstance Win32_Process -Filter \\\"Name='node.exe'\\\" | Where-Object { $_.CommandLine -like '*dist-server*index.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }\"",
                UseShellExecute = false,
                CreateNoWindow = true,
            };
            using var ps = Process.Start(psi);
            ps?.WaitForExit(2000);
        }
        catch
        {
            // Ignore cleanup errors
        }
    }

    private async Task WaitForBackendAsync(CancellationToken ct)
    {
        for (int i = 0; i < 40; i++)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                using var resp = await _http.GetAsync($"{BaseUrl}/api/state", ct);
                if (resp.IsSuccessStatusCode) return;
            }
            catch
            {
                // Waiting for node server to bind
            }
            await Task.Delay(150, ct);
        }
        throw new TimeoutException("本地 ARAM Helper 服務逾時未回應");
    }

    private async Task SyncInitialStateAsync(CancellationToken ct)
    {
        try
        {
            string json = await _http.GetStringAsync($"{BaseUrl}/api/state", ct);
            ApplySettingsFromStateJson(json);
        }
        catch
        {
            // Ignore; defaults are fine
        }
    }

    private static string FindMsEdgePath()
    {
        string[] candidates =
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Microsoft", "Edge", "Application", "msedge.exe"),
        };

        foreach (var path in candidates)
        {
            if (File.Exists(path)) return path;
        }
        return "msedge.exe";
    }

    private void LaunchEdgeWindow()
    {
        string edgeExe = FindMsEdgePath();
        string profileDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "aram-helper",
            "edge-profile"
        );
        Directory.CreateDirectory(profileDir);

        int w = _miniMode ? MainWindowForm.MiniWidth : MainWindowForm.DefaultNormalWidth;
        int h = _miniMode ? MainWindowForm.MiniHeight : MainWindowForm.DefaultNormalHeight;

        var psi = new ProcessStartInfo
        {
            FileName = edgeExe,
            Arguments = $"--app={BaseUrl} --user-data-dir=\"{profileDir}\" --window-size={w},{h} --disable-features=msEdgeSidebarV2",
            UseShellExecute = true,
        };
        Process.Start(psi);

        _ = Task.Run(async () =>
        {
            for (int i = 0; i < 30; i++)
            {
                await Task.Delay(200);
                var hwnd = WindowHelper.FindAramWindow();
                if (hwnd != IntPtr.Zero)
                {
                    _edgeHwnd = hwnd;
                    RunOnUi(() =>
                    {
                        WindowHelper.ResizeWindow(
                            _edgeHwnd,
                            _miniMode ? MainWindowForm.MiniWidth : MainWindowForm.DefaultNormalWidth,
                            _miniMode ? MainWindowForm.MiniHeight : MainWindowForm.DefaultNormalHeight,
                            _alwaysOnTop
                        );
                    });
                    break;
                }
            }
        });
    }

    private void ShowOrCreateMainWindow()
    {
        if (_useEdgeFallback)
        {
            var hwnd = EnsureWindowHandle();
            if (hwnd == IntPtr.Zero)
            {
                LaunchEdgeWindow();
            }
            else
            {
                WindowHelper.ShowAndFocus(hwnd, _alwaysOnTop);
            }
            return;
        }

        if (_mainWindow == null || _mainWindow.IsDisposed)
        {
            var icon = _trayIcon.Icon ?? CreateHextechIcon();
            _mainWindow = new MainWindowForm(BaseUrl, icon, _miniMode, _alwaysOnTop);
            _mainWindow.WebViewInitializationFailed += () =>
            {
                RunOnUi(() =>
                {
                    _useEdgeFallback = true;
                    try
                    {
                        _mainWindow?.AllowClose();
                        _mainWindow?.Close();
                    }
                    catch { }
                    _mainWindow = null;
                    LaunchEdgeWindow();
                });
            };
        }

        _mainWindow.ShowAndActivateWindow(_alwaysOnTop);
    }

    private void ListenWakeSignal(CancellationToken ct)
    {
        var handles = new WaitHandle[] { _wakeEvent, ct.WaitHandle };
        while (!ct.IsCancellationRequested)
        {
            try
            {
                int signaled = WaitHandle.WaitAny(handles);
                if (signaled != 0) break;
                RunOnUi(() =>
                {
                    if (_gameMode)
                    {
                        ApplyGameModeVisuals(showWindow: true);
                    }
                    else
                    {
                        ShowOrCreateMainWindow();
                    }
                });
            }
            catch
            {
                break;
            }
        }
    }

    private IntPtr EnsureWindowHandle()
    {
        if (_edgeHwnd != IntPtr.Zero && WindowHelper.IsWindow(_edgeHwnd))
        {
            return _edgeHwnd;
        }
        _edgeHwnd = WindowHelper.FindAramWindow();
        return _edgeHwnd;
    }

    private void ToggleWindowVisibility()
    {
        if (_gameMode)
        {
            if (_hudOverlay.Visible)
            {
                _hudOverlay.Hide();
            }
            else
            {
                if (!string.IsNullOrEmpty(_lastStateJson))
                {
                    _hudOverlay.UpdateFromStateJson(_lastStateJson);
                }
                _hudOverlay.ApplyOpacity(_hudOpacity);
                _hudOverlay.SetInteractive(_hudInteractive);
                _hudOverlay.Show();
                if (_hudInteractive)
                {
                    _hudOverlay.Activate();
                }
            }
            return;
        }

        if (!_useEdgeFallback && _mainWindow != null && !_mainWindow.IsDisposed)
        {
            if (_mainWindow.Visible && _mainWindow.WindowState != FormWindowState.Minimized)
            {
                _mainWindow.Hide();
            }
            else
            {
                _mainWindow.ShowAndActivateWindow(_alwaysOnTop);
            }
            return;
        }

        if (!_useEdgeFallback)
        {
            ShowOrCreateMainWindow();
            return;
        }

        var hwnd = EnsureWindowHandle();
        if (hwnd == IntPtr.Zero)
        {
            LaunchEdgeWindow();
            return;
        }

        if (WindowHelper.IsWindowVisible(hwnd))
        {
            WindowHelper.HideWindow(hwnd);
        }
        else
        {
            WindowHelper.ShowAndFocus(hwnd, _alwaysOnTop);
        }
    }

    private async Task ListenSseEventsAsync(CancellationToken ct)
    {
        using var sseClient = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
        while (!ct.IsCancellationRequested)
        {
            try
            {
                using var req = new HttpRequestMessage(HttpMethod.Get, $"{BaseUrl}/api/events");
                using var resp = await sseClient.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
                using var stream = await resp.Content.ReadAsStreamAsync(ct);
                using var reader = new StreamReader(stream, Encoding.UTF8);

                string? eventName = null;
                var dataBuf = new StringBuilder();

                while (!ct.IsCancellationRequested)
                {
                    string? line = await reader.ReadLineAsync(ct);
                    if (line == null)
                    {
                        await Task.Delay(400, ct);
                        break;
                    }

                    if (line.Length == 0)
                    {
                        if (dataBuf.Length > 0)
                        {
                            HandleSseEvent(eventName ?? "message", dataBuf.ToString());
                            dataBuf.Clear();
                        }
                        eventName = null;
                        continue;
                    }

                    if (line.StartsWith("event:", StringComparison.Ordinal))
                    {
                        eventName = line[6..].Trim();
                    }
                    else if (line.StartsWith("data:", StringComparison.Ordinal))
                    {
                        if (dataBuf.Length > 0) dataBuf.Append('\n');
                        dataBuf.Append(line[5..].TrimStart());
                    }
                }
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch
            {
                await Task.Delay(1500, ct);
            }
        }
    }

    private void HandleSseEvent(string eventName, string json)
    {
        if (eventName == "state")
        {
            ApplySettingsFromStateJson(json);
            return;
        }

        if (eventName == "window-cmd")
        {
            try
            {
                using var doc = JsonDocument.Parse(json);
                var root = doc.RootElement;
                string? action = root.TryGetProperty("action", out var a) ? a.GetString() : null;
                RunOnUi(() => HandleWindowCommand(action, root));
            }
            catch
            {
                // Ignore malformed command
            }
        }
    }

    private void HandleWindowCommand(string? action, JsonElement root)
    {
        var hwnd = EnsureWindowHandle();
        switch (action)
        {
            case "pin":
                _alwaysOnTop = root.TryGetProperty("alwaysOnTop", out var p) && p.GetBoolean();
                _pinItem.Checked = _alwaysOnTop;
                if (_mainWindow != null && !_mainWindow.IsDisposed)
                {
                    _mainWindow.ApplyTopMostState(_alwaysOnTop);
                }
                else
                {
                    WindowHelper.ApplyTopMost(hwnd, _alwaysOnTop);
                }
                break;
            case "mini":
                _miniMode = root.TryGetProperty("miniMode", out var m) && m.GetBoolean();
                _miniItem.Checked = _miniMode;
                if (_mainWindow != null && !_mainWindow.IsDisposed)
                {
                    _mainWindow.ApplyMiniMode(_miniMode, _alwaysOnTop);
                }
                else
                {
                    WindowHelper.ResizeWindow(
                        hwnd,
                        _miniMode ? MainWindowForm.MiniWidth : MainWindowForm.DefaultNormalWidth,
                        _miniMode ? MainWindowForm.MiniHeight : MainWindowForm.DefaultNormalHeight,
                        _alwaysOnTop
                    );
                }
                break;
            case "hide":
                if (_mainWindow != null && !_mainWindow.IsDisposed)
                {
                    _mainWindow.Hide();
                }
                else
                {
                    WindowHelper.HideWindow(hwnd);
                }
                break;
            case "wake":
                if (_gameMode)
                {
                    ApplyGameModeVisuals(showWindow: true);
                }
                else
                {
                    ShowOrCreateMainWindow();
                }
                break;
            case "autostart":
                _autostart = root.TryGetProperty("autostart", out var au) && au.GetBoolean();
                _autostartItem.Checked = _autostart;
                ApplyWindowsAutostart(_autostart);
                break;
            case "game-mode":
                if (root.TryGetProperty("gameMode", out var gm)) _gameMode = gm.GetBoolean();
                if (root.TryGetProperty("hudInteractive", out var hi)) _hudInteractive = hi.GetBoolean();
                if (root.TryGetProperty("hudOpacity", out var ho)) _hudOpacity = ho.GetDouble();
                _gameModeItem.Checked = _gameMode;
                _hudInteractiveItem.Checked = _hudInteractive;
                ApplyGameModeVisuals(showWindow: true);
                break;
            case "hotkeys":
                if (root.TryGetProperty("hotkey", out var hk1)) _hotkeyToggle = hk1.GetString() ?? _hotkeyToggle;
                if (root.TryGetProperty("gameModeHotkey", out var hk2)) _hotkeyGameMode = hk2.GetString() ?? _hotkeyGameMode;
                if (root.TryGetProperty("hudInteractiveHotkey", out var hk3)) _hotkeyHudInteractive = hk3.GetString() ?? _hotkeyHudInteractive;
                if (root.TryGetProperty("augmentScanHotkey", out var hk4)) _hotkeyAugmentScan = hk4.GetString() ?? _hotkeyAugmentScan;
                if (root.TryGetProperty("detailPanelHotkey", out var hk5)) _hotkeyDetailPanel = hk5.GetString() ?? _hotkeyDetailPanel;
                ApplyUpdatedHotkeys();
                break;
            case "augment-config":
                if (root.TryGetProperty("autoDetectAugments", out var ada)) _autoDetectAugments = ada.GetBoolean();
                break;
            case "scan-augments":
                _ = _augmentScanner.ScanScreenAsync(isAuto: false, _cts.Token);
                break;
            case "apply-update":
                string? dlUrl = root.TryGetProperty("url", out var uEl) ? uEl.GetString() : null;
                string? ver = root.TryGetProperty("version", out var vEl) ? vEl.GetString() : null;
                string? relUrl = root.TryGetProperty("releaseUrl", out var rEl) ? rEl.GetString() : null;
                if (!string.IsNullOrWhiteSpace(dlUrl))
                {
                    _ = DownloadAndApplyUpdateAsync(dlUrl, ver ?? "", relUrl ?? "");
                }
                break;
        }
    }

    private async Task DownloadAndApplyUpdateAsync(string url, string version, string releaseUrl)
    {
        try
        {
            string appBase = AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
            bool isPortableInstall =
                File.Exists(Path.Combine(appBase, "dist-server", "server", "index.js")) &&
                !appBase.Contains(Path.Combine("native-shell", "bin"), StringComparison.OrdinalIgnoreCase);

            if (!isPortableInstall)
            {
                RunOnUi(() =>
                {
                    _trayIcon.ShowBalloonTip(
                        4500,
                        $"發現新版 v{version}",
                        "目前為開發原始碼目錄模式，已為你開啟 GitHub Releases 頁面。",
                        ToolTipIcon.Info
                    );
                });
                if (!string.IsNullOrWhiteSpace(releaseUrl))
                {
                    Process.Start(new ProcessStartInfo(releaseUrl) { UseShellExecute = true });
                }
                return;
            }

            string workDir = Path.Combine(Path.GetTempPath(), "aram-helper-update");
            if (Directory.Exists(workDir)) Directory.Delete(workDir, recursive: true);
            Directory.CreateDirectory(workDir);

            string zipPath = Path.Combine(workDir, "update.zip");
            string extractDir = Path.Combine(workDir, "staged");

            using (var dlClient = new HttpClient { Timeout = TimeSpan.FromMinutes(3) })
            {
                dlClient.DefaultRequestHeaders.UserAgent.ParseAdd("AramHelper-Updater/1.0");
                await using var netStream = await dlClient.GetStreamAsync(url, _cts.Token);
                await using var fileStream = File.Create(zipPath);
                await netStream.CopyToAsync(fileStream, _cts.Token);
            }

            ZipFile.ExtractToDirectory(zipPath, extractDir, overwriteFiles: true);

            string exeTarget = Environment.ProcessPath ?? Path.Combine(appBase, "AramHelper.exe");
            int currentPid = Environment.ProcessId;
            string psPath = Path.Combine(workDir, "apply_update.ps1");
            string psScript = $@"$ErrorActionPreference = 'SilentlyContinue'
for ($i = 0; $i -lt 40; $i++) {{
  if (-not (Get-Process -Id {currentPid} -ErrorAction SilentlyContinue)) {{ break }}
  Start-Sleep -Milliseconds 250
}}
Get-CimInstance Win32_Process -Filter ""Name='node.exe'"" | Where-Object {{ $_.CommandLine -like '*dist-server*index.js*' }} | ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }}
Start-Sleep -Milliseconds 300
Copy-Item -Path ""{extractDir}\*"" -Destination ""{appBase}"" -Recurse -Force
Start-Process -FilePath ""{exeTarget}"" -WorkingDirectory ""{appBase}""
Remove-Item -Path ""{workDir}"" -Recurse -Force
";
            File.WriteAllText(psPath, psScript, Encoding.UTF8);

            Process.Start(new ProcessStartInfo
            {
                FileName = "powershell.exe",
                Arguments = $"-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"{psPath}\"",
                UseShellExecute = false,
                CreateNoWindow = true,
            });

            RunOnUi(ExitAll);
        }
        catch (Exception ex)
        {
            RunOnUi(() =>
            {
                _trayIcon.ShowBalloonTip(
                    5000,
                    "自動更新失敗",
                    $"下載或解壓更新時發生錯誤：{ex.Message}",
                    ToolTipIcon.Error
                );
            });
        }
    }

    private void ApplyUpdatedHotkeys()
    {
        _hotkeyWindow.UpdateHotkeys(_hotkeyToggle, _hotkeyGameMode, _hotkeyHudInteractive, _hotkeyAugmentScan, _hotkeyDetailPanel);
        _visibilityItem.Text = $"顯示 / 隱藏 ({_hotkeyToggle})";
        _detailPanelItem.Text = $"召喚 / 切換完整詳細面板 ({_hotkeyDetailPanel})";
        _gameModeItem.Text = $"遊戲模式 HUD ({_hotkeyGameMode})";
        _hudInteractiveItem.Text = $"HUD 可觸碰與滾動 ({_hotkeyHudInteractive})";
        _scanAugmentsItem.Text = $"掃描增幅裝置 ({_hotkeyAugmentScan})";
        _hudOverlay.SetHotkeyLabels(_hotkeyHudInteractive, _hotkeyAugmentScan, _hotkeyDetailPanel);
        _trayIcon.Text = $"ARAM Helper — {_hotkeyToggle} 顯隱 | {_hotkeyDetailPanel} 詳情 | {_hotkeyAugmentScan} 掃增幅";
    }

    private async Task ToggleDetailPanelAsync()
    {
        if (_gameMode)
        {
            await PostSetGameModeAsync(false);
            return;
        }

        bool isMainVisible = _mainWindow != null && !_mainWindow.IsDisposed && _mainWindow.Visible && _mainWindow.WindowState != FormWindowState.Minimized;
        if (!isMainVisible)
        {
            RunOnUi(ShowOrCreateMainWindow);
            return;
        }

        if (_currentPhase == "InProgress")
        {
            await PostSetGameModeAsync(true);
        }
        else
        {
            RunOnUi(() => _mainWindow?.Hide());
        }
    }

    private async Task RunAutoAugmentScanLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(1500, ct);
                if (_autoDetectAugments && _currentPhase == "InProgress")
                {
                    await _augmentScanner.ScanScreenAsync(isAuto: true, ct);
                }
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch
            {
                // Ignore transient errors in background scan
            }
        }
    }

    private void ApplyGameModeVisuals(bool showWindow)
    {
        var hwnd = EnsureWindowHandle();
        if (_gameMode)
        {
            if (_mainWindow != null && !_mainWindow.IsDisposed && _mainWindow.Visible)
            {
                _mainWindow.Hide();
            }
            if (hwnd != IntPtr.Zero)
            {
                WindowHelper.HideWindow(hwnd);
            }
            if (!string.IsNullOrEmpty(_lastStateJson))
            {
                _hudOverlay.UpdateFromStateJson(_lastStateJson);
            }
            if (_currentPhase != "InProgress" || string.IsNullOrEmpty(_lastStateJson))
            {
                _ = SyncInitialStateAsync(_cts.Token);
            }
            _hudOverlay.ApplyOpacity(_hudOpacity);
            _hudOverlay.SetInteractive(_hudInteractive);
            if (showWindow && !_hudOverlay.Visible)
            {
                _hudOverlay.Show();
            }
            if (_hudInteractive && _hudOverlay.Visible)
            {
                _hudOverlay.Activate();
            }
        }
        else
        {
            if (_hudOverlay.Visible)
            {
                _hudOverlay.Hide();
            }
            if (showWindow)
            {
                ShowOrCreateMainWindow();
            }
        }
    }

    private void ApplySettingsFromStateJson(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            string phase = root.TryGetProperty("phase", out var phEl) ? phEl.GetString() ?? "Idle" : "Idle";
            if (!root.TryGetProperty("settings", out var s)) return;

            bool pin = s.TryGetProperty("alwaysOnTop", out var p) && p.GetBoolean();
            bool mini = s.TryGetProperty("miniMode", out var m) && m.GetBoolean();
            bool auto = s.TryGetProperty("autostart", out var a) && a.GetBoolean();
            bool gm = s.TryGetProperty("gameMode", out var gmEl) && gmEl.GetBoolean();
            bool hi = s.TryGetProperty("hudInteractive", out var hiEl) && hiEl.GetBoolean();
            double ho = s.TryGetProperty("hudOpacity", out var hoEl) ? hoEl.GetDouble() : 0.88;
            bool ada = !s.TryGetProperty("autoDetectAugments", out var adaEl) || adaEl.GetBoolean();
            string hk1 = s.TryGetProperty("hotkey", out var hk1El) ? hk1El.GetString() ?? "Alt+E" : "Alt+E";
            string hk2 = s.TryGetProperty("gameModeHotkey", out var hk2El) ? hk2El.GetString() ?? "Alt+H" : "Alt+H";
            string hk3 = s.TryGetProperty("hudInteractiveHotkey", out var hk3El) ? hk3El.GetString() ?? "F2" : "F2";
            string hk4 = s.TryGetProperty("augmentScanHotkey", out var hk4El) ? hk4El.GetString() ?? "F3" : "F3";
            string hk5 = s.TryGetProperty("detailPanelHotkey", out var hk5El) ? hk5El.GetString() ?? "F4" : "F4";

            RunOnUi(() =>
            {
                _lastStateJson = json;
                _currentPhase = phase;
                _alwaysOnTop = pin;
                _miniMode = mini;
                _autostart = auto;
                _gameMode = gm;
                _hudInteractive = hi;
                _hudOpacity = ho;
                _autoDetectAugments = ada;
                _pinItem.Checked = pin;
                _miniItem.Checked = mini;
                _autostartItem.Checked = auto;
                _gameModeItem.Checked = gm;
                _hudInteractiveItem.Checked = hi;

                if (hk1 != _hotkeyToggle || hk2 != _hotkeyGameMode || hk3 != _hotkeyHudInteractive || hk4 != _hotkeyAugmentScan || hk5 != _hotkeyDetailPanel)
                {
                    _hotkeyToggle = hk1;
                    _hotkeyGameMode = hk2;
                    _hotkeyHudInteractive = hk3;
                    _hotkeyAugmentScan = hk4;
                    _hotkeyDetailPanel = hk5;
                    ApplyUpdatedHotkeys();
                }

                if (_gameMode && _hudOverlay.Visible)
                {
                    _hudOverlay.UpdateFromStateJson(json);
                    _hudOverlay.ApplyOpacity(_hudOpacity);
                    if (_hudOverlay.Interactive != _hudInteractive)
                    {
                        _hudOverlay.SetInteractive(_hudInteractive);
                    }
                }
            });
        }
        catch
        {
            // ignore
        }
    }

    private static void ApplyWindowsAutostart(bool enable)
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(
                @"Software\Microsoft\Windows\CurrentVersion\Run",
                writable: true
            );
            if (key == null) return;
            const string appName = "AramHelper";
            if (enable)
            {
                string? exePath = Environment.ProcessPath;
                if (!string.IsNullOrWhiteSpace(exePath))
                {
                    key.SetValue(appName, $"\"{exePath}\"");
                }
            }
            else
            {
                key.DeleteValue(appName, throwOnMissingValue: false);
            }
        }
        catch
        {
            // Ignore registry permission errors
        }
    }

    private async Task PostTogglePinAsync()
    {
        bool next = !_alwaysOnTop;
        await PostSimpleAsync("/api/window/pin", $"{{\"alwaysOnTop\":{(next ? "true" : "false")}}}");
    }

    private async Task PostToggleMiniAsync()
    {
        bool next = !_miniMode;
        await PostSimpleAsync("/api/window/mini", $"{{\"miniMode\":{(next ? "true" : "false")}}}");
    }

    private async Task PostToggleAutostartAsync()
    {
        bool next = !_autostart;
        await PostSimpleAsync("/api/settings", $"{{\"autostart\":{(next ? "true" : "false")}}}");
    }

    private async Task PostToggleGameModeAsync()
    {
        bool next = !_gameMode;
        await PostSetGameModeAsync(next);
    }

    private async Task PostSetGameModeAsync(bool enable)
    {
        await PostSimpleAsync(
            "/api/window/game-mode",
            $"{{\"gameMode\":{(enable ? "true" : "false")}}}"
        );
    }

    private async Task PostToggleHudInteractiveAsync()
    {
        if (!_gameMode)
        {
            await PostSimpleAsync(
                "/api/window/game-mode",
                "{\"gameMode\":true,\"hudInteractive\":true}"
            );
            return;
        }
        await PostSetHudInteractiveAsync(!_hudInteractive);
    }

    private async Task PostSetHudInteractiveAsync(bool interactive)
    {
        await PostSimpleAsync(
            "/api/window/game-mode",
            $"{{\"hudInteractive\":{(interactive ? "true" : "false")}}}"
        );
    }

    private async Task PostSimpleAsync(string endpoint, string jsonBody)
    {
        try
        {
            using var content = new StringContent(jsonBody, Encoding.UTF8, "application/json");
            await _http.PostAsync($"{BaseUrl}{endpoint}", content);
        }
        catch
        {
            // ignore
        }
    }

    private void RunOnUi(Action action)
    {
        if (_disposed || _uiMarshal.IsDisposed) return;
        try
        {
            if (_uiMarshal.InvokeRequired)
            {
                _uiMarshal.BeginInvoke(action);
            }
            else
            {
                action();
            }
        }
        catch
        {
            // ignore
        }
    }

    private void ExitAll()
    {
        Cleanup();
        ExitThread();
    }

    private void Cleanup()
    {
        if (_disposed) return;
        _disposed = true;
        try { _cts.Cancel(); } catch { }
        try { _hotkeyWindow.Dispose(); } catch { }
        try { _augmentScanner.Dispose(); } catch { }
        try { _hudOverlay.Dispose(); } catch { }
        try
        {
            if (_mainWindow != null && !_mainWindow.IsDisposed)
            {
                _mainWindow.AllowClose();
                _mainWindow.Dispose();
            }
        }
        catch { }
        try { _wakeEvent.Dispose(); } catch { }
        try { _uiMarshal.Dispose(); } catch { }
        try { _trayIcon.Visible = false; _trayIcon.Dispose(); } catch { }
        try
        {
            if (_nodeProcess != null && !_nodeProcess.HasExited)
            {
                _nodeProcess.Kill(entireProcessTree: true);
            }
        }
        catch
        {
            // ignore
        }
    }

    private static Icon CreateHextechIcon()
    {
        using var bmp = new Bitmap(32, 32);
        using var g = Graphics.FromImage(bmp);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.Clear(Color.FromArgb(11, 17, 26));

        var hexPts = new[]
        {
            new PointF(16, 2),
            new PointF(28, 9),
            new PointF(28, 23),
            new PointF(16, 30),
            new PointF(4, 23),
            new PointF(4, 9),
        };
        using var bgBrush = new SolidBrush(Color.FromArgb(17, 26, 39));
        using var goldPen = new Pen(Color.FromArgb(200, 155, 60), 2.2f);
        using var tealPen = new Pen(Color.FromArgb(10, 200, 185), 2.0f);

        g.FillPolygon(bgBrush, hexPts);
        g.DrawPolygon(goldPen, hexPts);
        g.DrawLine(tealPen, 16, 8, 16, 24);
        g.DrawLine(tealPen, 10, 13, 22, 19);
        g.DrawLine(tealPen, 22, 13, 10, 19);

        return Icon.FromHandle(bmp.GetHicon());
    }
}
