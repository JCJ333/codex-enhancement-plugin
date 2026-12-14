using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;

sealed class Opening {
    public sealed class Settings {
        public bool enabled = true;
        public string video = "baili-awake.mp4";
        public int volume = 0;
        public bool coldOnly = true;
        public bool clickSkip = true;
        public string policy = "ready";
    }

    readonly Settings options;
    volatile bool cancelled;
    volatile bool ready;
    public string PipeName { get; private set; }

    public Opening() {
        string file = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "opening.json");
        try {
            if (File.Exists(file)) options = new JavaScriptSerializer().Deserialize<Settings>(File.ReadAllText(file));
        } catch (Exception) { }
        if (options == null) options = new Settings();
    }

    string SelectedVideo() {
        string root = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        string folder = Path.Combine(root, "videos");
        if (!Directory.Exists(folder)) return null;
        var files = new DirectoryInfo(folder).EnumerateFiles()
            .Where(file => (file.Attributes & FileAttributes.ReparsePoint) == 0 &&
                (file.Extension.Equals(".mp4", StringComparison.OrdinalIgnoreCase) ||
                 file.Extension.Equals(".wmv", StringComparison.OrdinalIgnoreCase)))
            .OrderBy(file => file.Name, StringComparer.OrdinalIgnoreCase).ToArray();
        var selected = files.FirstOrDefault(file => file.Name == options.video)
            ?? files.FirstOrDefault(file => file.Name == "baili-awake.mp4")
            ?? files.FirstOrDefault();
        return selected == null ? null : selected.FullName;
    }

    public void Start(bool cold) {
        if (!options.enabled || (options.coldOnly && !cold)) return;
        PipeName = "CodexOpening-" + Guid.NewGuid().ToString("N");
        var thread = new Thread(new ThreadStart(delegate {
            try { Show(false); }
            catch (Exception ex) { Trace.WriteLine(ex.Message); }
        }));
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
    }

    public void Cancel() { cancelled = true; }

    // Each launch gets its own one-shot notification, including launches after a crash.
    NamedPipeServerStream Listen() {
        if (PipeName == null) return null;
        var pipe = new NamedPipeServerStream(PipeName, PipeDirection.In, 1,
            PipeTransmissionMode.Byte, PipeOptions.Asynchronous);
        pipe.BeginWaitForConnection(result => {
            try { pipe.EndWaitForConnection(result); ready = true; }
            catch (ObjectDisposedException) { }
            catch (IOException) { }
        }, null);
        return pipe;
    }

    public void Show(bool preview) {
        using (var pipe = Listen()) {
            var window = CreateWindow(preview);
            try { window.ShowDialog(); }
            finally { if (window.IsVisible) window.Close(); }
        }
    }

    public Window CreateWindow(bool preview) {
        Window window;
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Opening.xaml")) {
            window = (Window)XamlReader.Load(stream);
        }
        window.WindowStartupLocation = WindowStartupLocation.Manual;
        window.Left = window.Top = 0;
        window.Width = SystemParameters.PrimaryScreenWidth;
        window.Height = SystemParameters.PrimaryScreenHeight;
        var media = (MediaElement)window.FindName("Video");
        var stage = (FrameworkElement)window.FindName("Stage");
        var clock = new Stopwatch();
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(60) };
        bool closing = false;
        bool playing = false;
        Action finish = delegate {
            if (closing) return;
            closing = true;
            timer.Stop();
            if (!playing) {
                window.Close();
                return;
            }
            var fade = new DoubleAnimation(0, TimeSpan.FromMilliseconds(270));
            fade.Completed += delegate { window.Close(); };
            stage.BeginAnimation(UIElement.OpacityProperty, fade);
        };
        window.PreviewKeyDown += (s,e) => { if (e.Key == Key.Escape) finish(); };
        window.MouseLeftButtonDown += (s,e) => { if (options.clickSkip) finish(); };
        window.Closed += delegate {
            timer.Stop();
            if (media.Source != null) media.Close();
        };

        string video = SelectedVideo();
        double minimumPlayTime = Path.GetFileName(video) == "baili-awake.mp4" ? 4.6 : .65;
        Action failed = delegate {
            if (preview) Environment.ExitCode = 1;
            finish();
        };
        media.MediaFailed += delegate { failed(); };
        media.MediaEnded += delegate { finish(); };
        window.Loaded += delegate {
            clock.Start();
            timer.Start();
            if (video == null) { failed(); return; }
            try {
                media.Volume = Math.Min(100, Math.Max(0, options.volume)) / 100.0;
                media.Source = new Uri(video, UriKind.Absolute);
                media.Play();
            } catch (Exception) { failed(); }
        };
        timer.Tick += delegate {
            double elapsed = clock.Elapsed.TotalSeconds;
            if (!playing) {
                if (media.NaturalVideoWidth > 0 && media.Position > TimeSpan.Zero) {
                    playing = true;
                    stage.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(1, TimeSpan.FromMilliseconds(160)));
                } else if (elapsed > 5) {
                    failed();
                    return;
                }
            }
            bool endOnReady = !preview && options.policy != "finish";
            double timeout = endOnReady ? 12 : 60;
            bool played = playing && media.Position.TotalSeconds >= minimumPlayTime;
            if (cancelled || elapsed >= timeout || (endOnReady && ready && played)) finish();
        };
        return window;
    }
}
