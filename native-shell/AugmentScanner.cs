using System.Diagnostics;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;

namespace AramHelperShell;

internal sealed class AugmentScanner : IDisposable
{
    private readonly int _port;
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(5) };
    private readonly SemaphoreSlim _scanLock = new(1, 1);
    private readonly string _tempDir;
    private Process? _ocrProcess;
    private StreamWriter? _ocrIn;
    private StreamReader? _ocrOut;
    private volatile bool _lastDetectedHasCards;
    private bool _disposed;

    public bool LastDetectedHasCards => _lastDetectedHasCards;

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

    [DllImport("user32.dll")]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    public AugmentScanner(int port)
    {
        _port = port;
        _tempDir = Path.Combine(Path.GetTempPath(), "aram-helper-ocr");
        Directory.CreateDirectory(_tempDir);
    }

    public async Task ScanScreenAsync(bool isAuto, CancellationToken ct)
    {
        if (_disposed) return;
        if (!await _scanLock.WaitAsync(0, ct)) return;

        try
        {
            IntPtr fg = GetForegroundWindow();
            if (isAuto)
            {
                if (fg == IntPtr.Zero) return;
                string title = GetActiveWindowTitle(fg);
                if (!title.Contains("League of Legends", StringComparison.OrdinalIgnoreCase))
                {
                    return;
                }
            }

            Rectangle bounds = fg != IntPtr.Zero
                ? Screen.FromHandle(fg).Bounds
                : (Screen.PrimaryScreen?.Bounds ?? new Rectangle(0, 0, 1920, 1080));

            string[] paths3 =
            {
                Path.Combine(_tempDir, "slot_left.png"),
                Path.Combine(_tempDir, "slot_center.png"),
                Path.Combine(_tempDir, "slot_right.png"),
            };
            string[] paths4 =
            {
                Path.Combine(_tempDir, "slot_4_1.png"),
                Path.Combine(_tempDir, "slot_4_2.png"),
                Path.Combine(_tempDir, "slot_4_3.png"),
                Path.Combine(_tempDir, "slot_4_4.png"),
            };

            string[] hcPaths3 =
            {
                Path.Combine(_tempDir, "slot_left_hc.png"),
                Path.Combine(_tempDir, "slot_center_hc.png"),
                Path.Combine(_tempDir, "slot_right_hc.png"),
            };
            string[] hcPaths4 =
            {
                Path.Combine(_tempDir, "slot_4_1_hc.png"),
                Path.Combine(_tempDir, "slot_4_2_hc.png"),
                Path.Combine(_tempDir, "slot_4_3_hc.png"),
                Path.Combine(_tempDir, "slot_4_4_hc.png"),
            };

            CaptureAugmentCardSlots(bounds, paths3, paths4);

            var allRawPaths = paths3.Concat(paths4).ToArray();
            var rawTexts = await RunOcrBatchAsync(allRawPaths, ct);
            if (rawTexts == null || rawTexts.Length < 7) return;

            var texts3 = rawTexts.Take(3).ToArray();
            var texts4 = rawTexts.Skip(3).Take(4).ToArray();

            // Generate high-contrast retry images ONLY when at least one card is already readable
            // and another slot looks weak/blank (saves 7+ bitmap passes on every normal gameplay tick).
            var hcRetryPaths = new List<(int group, int index, string path)>();
            if (texts3.Any(t => CountVisibleChars(t) >= 4))
            {
                for (int i = 0; i < 3; i++)
                {
                    if (CountVisibleChars(texts3[i]) < 4)
                    {
                        CreateHighContrastCopyFromPng(paths3[i], hcPaths3[i]);
                        hcRetryPaths.Add((3, i, hcPaths3[i]));
                    }
                }
            }
            if (texts4.Any(t => CountVisibleChars(t) >= 4))
            {
                for (int i = 0; i < 4; i++)
                {
                    if (CountVisibleChars(texts4[i]) < 4)
                    {
                        CreateHighContrastCopyFromPng(paths4[i], hcPaths4[i]);
                        hcRetryPaths.Add((4, i, hcPaths4[i]));
                    }
                }
            }

            if (hcRetryPaths.Count > 0)
            {
                var hcResults = await RunOcrBatchAsync(hcRetryPaths.Select(x => x.path).ToArray(), ct);
                if (hcResults != null)
                {
                    for (int k = 0; k < Math.Min(hcRetryPaths.Count, hcResults.Length); k++)
                    {
                        var item = hcRetryPaths[k];
                        string candidate = hcResults[k];
                        if (item.group == 3 && CountVisibleChars(candidate) > CountVisibleChars(texts3[item.index]))
                        {
                            texts3[item.index] = candidate;
                        }
                        else if (item.group == 4 && CountVisibleChars(candidate) > CountVisibleChars(texts4[item.index]))
                        {
                            texts4[item.index] = candidate;
                        }
                    }
                }
            }

            var payload = JsonSerializer.Serialize(new
            {
                left = texts3[0],
                center = texts3[1],
                right = texts3[2],
                slots3 = texts3,
                slots4 = texts4,
                source = isAuto ? "auto" : "manual",
            });

            using var content = new StringContent(payload, Encoding.UTF8, "application/json");
            using var resp = await _http.PostAsync($"http://127.0.0.1:{_port}/api/augments/ocr", content, ct);
            if (resp.IsSuccessStatusCode)
            {
                string respBody = await resp.Content.ReadAsStringAsync(ct);
                using var doc = JsonDocument.Parse(respBody);
                int matchedCount = doc.RootElement.TryGetProperty("matchedCount", out var mcEl) && mcEl.ValueKind == JsonValueKind.Number
                    ? mcEl.GetInt32()
                    : 0;
                _lastDetectedHasCards = matchedCount >= 2;
            }
        }
        catch (OperationCanceledException)
        {
            // Cancelling cleanly
        }
        catch
        {
            // Ignore transient capture/OCR failures
        }
        finally
        {
            _scanLock.Release();
        }
    }

    private static int CountVisibleChars(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return 0;
        int count = 0;
        foreach (char ch in s)
        {
            if (!char.IsWhiteSpace(ch)) count++;
        }
        return count;
    }

    private static string GetActiveWindowTitle(IntPtr hwnd)
    {
        int len = GetWindowTextLength(hwnd);
        if (len <= 0) return "";
        var sb = new StringBuilder(len + 1);
        GetWindowText(hwnd, sb, sb.Capacity);
        return sb.ToString();
    }

    private static void CaptureAugmentCardSlots(
        Rectangle screenBounds,
        string[] paths3,
        string[] paths4)
    {
        // Central horizontal band covering 3-card and 4-card augment modals
        int bandY = screenBounds.Y + (int)Math.Round(screenBounds.Height * 0.20);
        int bandH = Math.Max(140, (int)Math.Round(screenBounds.Height * 0.42));

        using var bandBmp = new Bitmap(screenBounds.Width, bandH, PixelFormat.Format24bppRgb);
        using (var g = Graphics.FromImage(bandBmp))
        {
            g.CopyFromScreen(screenBounds.X, bandY, 0, 0, new Size(screenBounds.Width, bandH), CopyPixelOperation.SourceCopy);
        }

        // 3-card layout: Left (13%..37%), Center (38%..62%), Right (63%..87%)
        (double x, double w)[] cols3 =
        {
            (0.13, 0.24),
            (0.38, 0.24),
            (0.63, 0.24),
        };
        for (int i = 0; i < 3; i++)
        {
            SaveScaledCrop(bandBmp, cols3[i].x, cols3[i].w, paths3[i]);
        }

        // 4-card layout: 4 centered cards spanning ~7.5%..93.5%
        (double x, double w)[] cols4 =
        {
            (0.075, 0.21),
            (0.290, 0.205),
            (0.505, 0.205),
            (0.715, 0.215),
        };
        for (int i = 0; i < 4; i++)
        {
            SaveScaledCrop(bandBmp, cols4[i].x, cols4[i].w, paths4[i]);
        }
    }

    private static void SaveScaledCrop(
        Bitmap source,
        double xRatio,
        double wRatio,
        string rawOutPath)
    {
        int x = Math.Clamp((int)Math.Round(source.Width * xRatio), 0, source.Width - 1);
        int w = Math.Clamp((int)Math.Round(source.Width * wRatio), 60, source.Width - x);
        int h = source.Height;

        double scale = h < 450 ? 1.8 : h < 650 ? 1.35 : 1.0;
        int outW = (int)Math.Round(w * scale);
        int outH = (int)Math.Round(h * scale);

        using var dst = new Bitmap(outW, outH, PixelFormat.Format24bppRgb);
        using (var g = Graphics.FromImage(dst))
        {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.DrawImage(source, new Rectangle(0, 0, outW, outH), new Rectangle(x, 0, w, h), GraphicsUnit.Pixel);
        }
        dst.Save(rawOutPath, ImageFormat.Png);
    }

    private static void CreateHighContrastCopyFromPng(string rawPath, string hcOutPath)
    {
        try
        {
            using var src = new Bitmap(rawPath);
            SaveHighContrastTextImage(src, hcOutPath);
        }
        catch
        {
            // Ignore transient read error
        }
    }

    private static void SaveHighContrastTextImage(Bitmap src, string hcOutPath)
    {
        using var hc = new Bitmap(src.Width, src.Height, PixelFormat.Format24bppRgb);
        var rect = new Rectangle(0, 0, src.Width, src.Height);
        var srcData = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
        var hcData = hc.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format24bppRgb);

        try
        {
            int stride = srcData.Stride;
            int bytes = stride * src.Height;
            byte[] buf = new byte[bytes];
            Marshal.Copy(srcData.Scan0, buf, 0, bytes);

            for (int y = 0; y < src.Height; y++)
            {
                int row = y * stride;
                for (int x = 0; x < src.Width; x++)
                {
                    int idx = row + x * 3;
                    byte b = buf[idx];
                    byte g = buf[idx + 1];
                    byte r = buf[idx + 2];

                    int luma = (r * 30 + g * 59 + b * 11) / 100;
                    int maxCh = Math.Max(r, Math.Max(g, b));
                    // Light cream/white/gold text stands out dark on white background
                    byte val = (luma >= 158 || maxCh >= 198) ? (byte)0 : (byte)255;
                    buf[idx] = val;
                    buf[idx + 1] = val;
                    buf[idx + 2] = val;
                }
            }

            Marshal.Copy(buf, 0, hcData.Scan0, bytes);
        }
        finally
        {
            src.UnlockBits(srcData);
            hc.UnlockBits(hcData);
        }

        hc.Save(hcOutPath, ImageFormat.Png);
    }

    private async Task<string[]?> RunOcrBatchAsync(string[] imagePaths, CancellationToken ct)
    {
        EnsureOcrWorker();
        if (_ocrIn == null || _ocrOut == null) return null;

        try
        {
            await _ocrIn.WriteLineAsync(string.Join("|", imagePaths));
            await _ocrIn.FlushAsync();

            var readTask = _ocrOut.ReadLineAsync();
            var delayTask = Task.Delay(3800, ct);
            var completed = await Task.WhenAny(readTask, delayTask);
            if (completed != readTask)
            {
                KillOcrWorker();
                ct.ThrowIfCancellationRequested();
                return null;
            }

            string? line = await readTask;
            if (string.IsNullOrWhiteSpace(line)) return null;

            using var doc = JsonDocument.Parse(line);
            if (doc.RootElement.ValueKind != JsonValueKind.Array) return null;

            var list = new List<string>(imagePaths.Length);
            foreach (var el in doc.RootElement.EnumerateArray())
            {
                list.Add(el.ValueKind == JsonValueKind.String ? el.GetString() ?? "" : "");
            }
            return list.ToArray();
        }
        catch
        {
            KillOcrWorker();
            return null;
        }
    }

    private void EnsureOcrWorker()
    {
        if (_ocrProcess != null && !_ocrProcess.HasExited && _ocrIn != null && _ocrOut != null)
        {
            return;
        }

        KillOcrWorker();

        string scriptPath = Path.Combine(_tempDir, "winrt_ocr_worker.ps1");
        File.WriteAllText(scriptPath, OcrWorkerPowerShellScript, new UTF8Encoding(false));

        var psi = new ProcessStartInfo
        {
            FileName = "powershell.exe",
            Arguments = $"-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File \"{scriptPath}\"",
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardInputEncoding = Encoding.UTF8,
            StandardOutputEncoding = Encoding.UTF8,
        };

        _ocrProcess = Process.Start(psi);
        if (_ocrProcess != null)
        {
            try
            {
                _ocrProcess.PriorityClass = ProcessPriorityClass.BelowNormal;
            }
            catch
            {
                // Ignore priority elevation refusal
            }
            _ocrIn = _ocrProcess.StandardInput;
            _ocrOut = _ocrProcess.StandardOutput;
        }
    }

    private void KillOcrWorker()
    {
        try { _ocrIn?.Dispose(); } catch { }
        try { _ocrOut?.Dispose(); } catch { }
        try
        {
            if (_ocrProcess != null && !_ocrProcess.HasExited)
            {
                _ocrProcess.Kill(entireProcessTree: true);
            }
            _ocrProcess?.Dispose();
        }
        catch { }
        _ocrIn = null;
        _ocrOut = null;
        _ocrProcess = null;
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        KillOcrWorker();
        _http.Dispose();
        _scanLock.Dispose();
    }

    private const string OcrWorkerPowerShellScript = @"
$ErrorActionPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await-WinRt($WinRtTask, $ResultType) {
  $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

$ocr = $null
foreach ($tag in @('zh-Hant-TW', 'zh-Hant', 'zh-Hans-CN')) {
  try {
    $lang = [Windows.Globalization.Language]::new($tag)
    $candidate = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
    if ($null -ne $candidate) { $ocr = $candidate; break }
  } catch {}
}
if ($null -eq $ocr) {
  $ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
}

function Read-ImageText([string]$imgPath) {
  if ([string]::IsNullOrWhiteSpace($imgPath) -or -not (Test-Path $imgPath)) { return '' }
  try {
    $file = Await-WinRt ([Windows.Storage.StorageFile]::GetFileFromPathAsync($imgPath)) ([Windows.Storage.StorageFile])
    $stream = Await-WinRt ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    try {
      $decoder = Await-WinRt ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
      $sbmp = Await-WinRt ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
      $res = Await-WinRt ($ocr.RecognizeAsync($sbmp)) ([Windows.Media.Ocr.OcrResult])
      return $res.Text
    } finally {
      $stream.Dispose()
    }
  } catch {
    return ''
  }
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  $parts = $line.Split('|')
  $results = @()
  foreach ($p in $parts) {
    $results += (Read-ImageText $p)
  }
  $json = ConvertTo-Json -InputObject $results -Compress
  [Console]::Out.WriteLine($json)
  [Console]::Out.Flush()
}
";
}
