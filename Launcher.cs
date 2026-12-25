using System;
using System.IO;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyVersion("1.86.0.0")]
[assembly: System.Reflection.AssemblyFileVersion("1.86.0.0")]
[assembly: System.Reflection.AssemblyInformationalVersion("1.086")]

class Launcher {
 sealed class PackageInfo {
  public string Executable;
  public string Aumid;
 }
 const int SW_MAXIMIZE = 3;
 [DllImport("user32.dll")]
 static extern bool ShowWindowAsync(IntPtr window, int command);
 [DllImport("user32.dll")]
 static extern bool IsZoomed(IntPtr window);
 [DllImport("user32.dll")]
 static extern bool IsIconic(IntPtr window);

 static void MaximizeOnLaunch(uint processId) {
  // Packaged activation returns before Electron creates the main window.
  try {
   using (var client = Process.GetProcessById((int)processId)) {
    var wait = Stopwatch.StartNew();
    while (wait.ElapsedMilliseconds < 12000 && !client.HasExited) {
     client.Refresh();
     IntPtr window = client.MainWindowHandle;
     if (window != IntPtr.Zero) {
      if (!IsZoomed(window) && !IsIconic(window)) ShowWindowAsync(window, SW_MAXIMIZE);
      return;
     }
     System.Threading.Thread.Sleep(80);
    }
   }
  } catch (ArgumentException) {
   // The activated process exited before we could attach.
  } catch (InvalidOperationException) {
   // The user closed Codex during startup.
  } catch (System.ComponentModel.Win32Exception ex) {
   Trace.WriteLine(ex.Message);
  }
 }
 enum ActivateOptions { None = 0, DesignMode = 1, NoErrorUI = 2, NoSplashScreen = 4 }
 [ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"), ClassInterface(ClassInterfaceType.None)]
 class ApplicationActivationManager { }
 [ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
 interface IApplicationActivationManager {
  int ActivateApplication(
   [MarshalAs(UnmanagedType.LPWStr)] string appUserModelId,
   [MarshalAs(UnmanagedType.LPWStr)] string arguments,
   ActivateOptions options,
   out uint processId);
 }
 static string T(string zh,string en){return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName.Equals("zh",StringComparison.OrdinalIgnoreCase)?zh:en;}
 static string ProductTitle{get{return T("Codex 增强插件","Codex Enhancement Plugin");}}
 [STAThread] static void Main(string[] args) {
  string root=AppDomain.CurrentDomain.BaseDirectory;
  bool check=args.Length>0 && args[0]=="--check";
  Opening opening = null;
  try {
   if (args.Length == 1 && args[0] == "--preview") {
    new Opening().Show(true);
    return;
   }
   if (!check) {
    bool cold = true;
    foreach (Process process in Process.GetProcessesByName("ChatGPT")) {
     using (process) {
      cold = false;
      if (process.MainWindowHandle != IntPtr.Zero) {
       MessageBox.Show(T("Codex 当前正在运行。请自行从客户端菜单完全退出，再使用此快捷方式启动增强。当前窗口不会被关闭。","Codex is already running. Quit it from the app menu, then use this shortcut to launch the enhancement. This window will not be closed."),ProductTitle,MessageBoxButtons.OK,MessageBoxIcon.Information);
       return;
      }
     }
    }
    opening = new Opening();
    opening.Start(cold);
   }
   PackageInfo package=DiscoverApp();
   string app=package.Executable;
   string configPath=Path.Combine(root,"launcher.config");
   string[] config=File.Exists(configPath)?File.ReadAllLines(configPath):new string[0];
   string node=config.Length>1?config[1]:Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
   if(!File.Exists(node))throw new Exception(T("未找到 Node.js，请重新安装 Node.js 22 或更新版本。","Node.js was not found. Install Node.js 22 or later, then try again."));
   string version=Run(node,"--version").Trim();
   Match match=Regex.Match(version,@"^v(\d+)\.");
   if(!match.Success || int.Parse(match.Groups[1].Value)<22)throw new Exception(T("需要 Node.js 22 或更新版本，当前为 ","Node.js 22 or later is required. Current version: ")+version);
   if(!File.Exists(Path.Combine(root,"inject.cjs")) || !File.Exists(Path.Combine(root,"sidebar-toggle.js")))throw new Exception(T("增强脚本缺失，请重新安装插件。","Enhancement files are missing. Reinstall the package."));
   File.WriteAllLines(configPath,new string[]{app,node},new UTF8Encoding(false));
   if(check){File.WriteAllText(Path.Combine(root,"launcher-check.log"),"CHECK_OK\r\napp="+app+"\r\naumid="+package.Aumid+"\r\nnode="+node+"\r\nversion="+version+"\r\nNo app launched or stopped.\r\n");return;}
   var listener=new TcpListener(IPAddress.Loopback,0);listener.Start();int port=((IPEndPoint)listener.LocalEndpoint).Port;listener.Stop();
   uint processId=StartPackaged(package.Aumid,"--remote-debugging-port="+port+" --remote-debugging-address=127.0.0.1");
   Process watcher = StartWatcher(node,root,port,opening.PipeName);
   File.AppendAllText(Path.Combine(root,"launcher.log"),DateTime.Now.ToString("s")+" launcher 1.086 app="+app+" aumid="+package.Aumid+" pid="+processId+" port="+port+Environment.NewLine);
   MaximizeOnLaunch(processId);
   MonitorLifecycle(package,node,root,processId,watcher);
  }catch(Exception e){
   if (opening != null) opening.Cancel();
   if(check){File.WriteAllText(Path.Combine(root,"launcher-check.log"),"CHECK_FAILED "+e.Message);Environment.ExitCode=1;}
   else MessageBox.Show(e.Message,ProductTitle,MessageBoxButtons.OK,MessageBoxIcon.Information);
  }
 }
 static Process StartWatcher(string node,string root,int port,string openingPipe){
  var watcher = new ProcessStartInfo(node, "\"" + Path.Combine(root,"inject.cjs") + "\" " + port) {
   WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden
  };
  if (!String.IsNullOrEmpty(openingPipe)) watcher.EnvironmentVariables["CODEX_PLUGIN_OPENING_PIPE"] = openingPipe;
  return Process.Start(watcher);
 }
 static int NextPort(){
  var listener=new TcpListener(IPAddress.Loopback,0);listener.Start();int port=((IPEndPoint)listener.LocalEndpoint).Port;listener.Stop();return port;
 }
 static bool IsAlive(uint processId){
  try{using(var process=Process.GetProcessById((int)processId))return !process.HasExited;}catch{return false;}
 }
 static uint FindReplacement(uint oldProcessId){
  foreach(Process process in Process.GetProcessesByName("ChatGPT")){
   try{if(process.Id!=(int)oldProcessId&&!process.HasExited&&process.MainWindowHandle!=IntPtr.Zero)return (uint)process.Id;}
   finally{process.Dispose();}
  }
  return 0;
 }
 static void StopWatcher(Process watcher){
  try{if(watcher!=null&&!watcher.HasExited)watcher.Kill();}catch{}
  try{if(watcher!=null)watcher.Dispose();}catch{}
 }
 static void MonitorLifecycle(PackageInfo package,string node,string root,uint processId,Process watcher){
  uint lastReplacement=0;
  var recoveryInterval=Stopwatch.StartNew();
  while(true){
   if(IsAlive(processId)){System.Threading.Thread.Sleep(1500);continue;}
   uint replacement=0;var wait=Stopwatch.StartNew();
   while(wait.ElapsedMilliseconds<5000&&replacement==0){replacement=FindReplacement(processId);if(replacement==0)System.Threading.Thread.Sleep(250);}
   if(replacement==0){StopWatcher(watcher);return;}
   if(replacement==lastReplacement || (lastReplacement!=0 && recoveryInterval.ElapsedMilliseconds<30000)){
    // Activating an existing single-instance app can return a short-lived PID.
    // Watch the actual window instead of activating it again when that PID exits.
    processId=replacement;
    continue;
   }
   lastReplacement=replacement;
   recoveryInterval.Restart();
   StopWatcher(watcher);
   try{
    int port=NextPort();
    uint relaunched=StartPackaged(package.Aumid,"--remote-debugging-port="+port+" --remote-debugging-address=127.0.0.1");
    watcher=StartWatcher(node,root,port,null);
    File.AppendAllText(Path.Combine(root,"launcher.log"),DateTime.Now.ToString("s")+" launcher-reconnect app="+package.Executable+" pid="+relaunched+" port="+port+Environment.NewLine);
    processId=relaunched;MaximizeOnLaunch(processId);
   }catch(Exception error){
    File.AppendAllText(Path.Combine(root,"launcher.log"),DateTime.Now.ToString("s")+" launcher-reconnect-failed "+error.Message+Environment.NewLine);
    return;
   }
  }
 }
 static PackageInfo DiscoverApp(){
  string ps=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),@"WindowsPowerShell\v1.0\powershell.exe");
  string script="$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $p=Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1; if(-not $p){throw 'Windows Codex package not found'}; $m=Get-AppxPackageManifest -Package $p; $a=@($m.Package.Applications.Application | Where-Object { $_.Id -eq 'App' } | Select-Object -First 1); if(-not $a){throw 'Windows Codex application entry not found'}; [Console]::Write($p.PackageFamilyName+'|'+$a.Id+'|'+(Join-Path $p.InstallLocation 'app\\ChatGPT.exe'))";
  string result=Run(ps,"-NoLogo -NoProfile -NonInteractive -EncodedCommand "+Convert.ToBase64String(Encoding.Unicode.GetBytes(script))).Trim().Trim('\uFEFF');
  string[] parts=result.Split(new char[]{'|'},3);
  if(parts.Length!=3 || String.IsNullOrWhiteSpace(parts[0]) || String.IsNullOrWhiteSpace(parts[1]) || String.IsNullOrWhiteSpace(parts[2]))throw new Exception(T("无法读取当前 Codex 程序包标识，请确认 Windows 版 Codex 安装完整。","Could not read the current Codex package identity. Check that the Windows Codex app is installed correctly."));
  string app=parts[2];
  if(!File.Exists(app))throw new Exception(T("未找到当前版本的 Codex 启动文件，请确认 Windows 版 Codex 安装完整。","The Codex launcher for this version was not found. Check that the Windows app is installed correctly."));
  return new PackageInfo{Executable=app,Aumid=parts[0]+"!"+parts[1]};
 }
 static uint StartPackaged(string aumid,string args){
  IApplicationActivationManager manager=null;
  try {
   manager=(IApplicationActivationManager)new ApplicationActivationManager();
   uint processId; int hr=manager.ActivateApplication(aumid,args,ActivateOptions.None,out processId);
   if(hr<0)Marshal.ThrowExceptionForHR(hr);
   return processId;
  } finally { if(manager!=null)Marshal.ReleaseComObject(manager); }
 }
 static string Run(string file,string args){
  var info=new ProcessStartInfo(file,args);info.UseShellExecute=false;info.CreateNoWindow=true;info.WindowStyle=ProcessWindowStyle.Hidden;info.RedirectStandardOutput=true;info.RedirectStandardError=true;info.StandardOutputEncoding=Encoding.UTF8;
  using(var process=Process.Start(info)){
   var output=process.StandardOutput.ReadToEndAsync();var error=process.StandardError.ReadToEndAsync();
   if(!process.WaitForExit(30000))throw new Exception("查询安装信息超时，请稍后重试。");
   if(process.ExitCode!=0)throw new Exception("查询安装信息失败："+error.Result);
   return output.Result;
  }
 }
}
