using System;
using System.Drawing;
using System.Windows.Forms;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class Workspace : Form {
    const string Origin="http://127.0.0.1:18761/";
    static readonly string Root=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\.."));
    static readonly string Prefs=Path.Combine(Root,"data","desktop.ini");
    static EventWaitHandle wake;
    static Mutex mutex;
    readonly Form widget=new Form();
    readonly WebView2 mainView=new WebView2(), mini=new WebView2();
    readonly NotifyIcon tray=new NotifyIcon();
    readonly System.Windows.Forms.Timer clock=new System.Windows.Forms.Timer();
    readonly Button pin=new Button();
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window,IntPtr after,int x,int y,int w,int h,uint flags);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window,System.Text.StringBuilder text,int count);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window,int command);
    IntPtr previousForeground;
    void DesktopLayer(bool force=false){
        if(!widget.Visible||widget.TopMost||widget.IsDisposed)return;
        IntPtr front=GetForegroundWindow();
        if(!force&&front==previousForeground&&widget.WindowState!=FormWindowState.Minimized)return;
        previousForeground=front;
        var name=new System.Text.StringBuilder(128);
        GetClassName(front,name,name.Capacity);
        bool desktop=name.ToString()=="Progman"||name.ToString()=="WorkerW";
        if(widget.WindowState==FormWindowState.Minimized){
            if(!desktop)return;
            ShowWindow(widget.Handle,4);
        }
        // Keep normal windows above the widget without taking keyboard focus.
        SetWindowPos(widget.Handle,new IntPtr(1),0,0,0,0,0x0013);
    }
    readonly Button opacityButton=new Button();
    readonly ContextMenuStrip opacityMenu=new ContextMenuStrip();
    int transparency=30;
    Process backend;
    bool quitting,ready;
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread] static void Main(){
        bool first;
        mutex=new Mutex(true,@"Local\PersonalWorkspace-18761",out first);
        wake=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\PersonalWorkspace-Show");
        if(!first){wake.Set();return;}
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Workspace());
        GC.KeepAlive(mutex);
    }
    Workspace(){
        var screen=Screen.PrimaryScreen.WorkingArea;
        Text="Personal Workspace";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(242,242,247);
        MinimumSize=new Size(600,440);
        StartPosition=FormStartPosition.Manual;
        int w=Math.Min(1380,screen.Width-390);
        if(w<900)w=screen.Width-50;
        Bounds=new Rectangle(screen.Left+14,screen.Top+18,w,Math.Min(960,screen.Height-42));
        mainView.Dock=DockStyle.Fill;
        Controls.Add(mainView);
        widget.StartPosition=FormStartPosition.Manual;
        widget.Text="日历与待办";
        widget.Icon=Icon;
        widget.ShowInTaskbar=false;
        widget.FormBorderStyle=FormBorderStyle.SizableToolWindow;
        widget.MinimumSize=new Size(310,360);
        widget.Bounds=new Rectangle(screen.Right-365,screen.Top+20,350,Math.Min(640,screen.Height-48));
        widget.TopMost=false;
        try{
            string[] v=File.ReadAllLines(Prefs);
            Rectangle r=new Rectangle(int.Parse(v[0]),int.Parse(v[1]),int.Parse(v[2]),int.Parse(v[3]));
            foreach(Screen s in Screen.AllScreens)if(s.WorkingArea.Contains(r))widget.Bounds=r;
            widget.TopMost=v.Length>5 && v[5]=="layer-v2" && bool.Parse(v[4]);
        }catch{}
        int previous;
        if(int.TryParse(ReadOpacity(),out previous) && previous>=0 && previous<=75)
            transparency=previous;
        widget.Opacity=(100-transparency)/100.0;
        mini.Dock=DockStyle.Fill;
        var bar=new Panel{Dock=DockStyle.Top,Height=35,BackColor=Color.FromArgb(242,242,247)};
        bar.MouseDown+=(s,e)=>{if(e.Button==MouseButtons.Left){ReleaseCapture();SendMessage(widget.Handle,161,(IntPtr)2,IntPtr.Zero);}};
        var open=new Button{Text="打开工作台",Dock=DockStyle.Left,Width=104};
        open.Click+=(s,e)=>ShowMain();
        pin.Dock=DockStyle.Right;pin.Width=95;SetPin();
        pin.Click+=(s,e)=>{widget.TopMost=!widget.TopMost;SetPin();SaveBounds();DesktopLayer(true);};
        opacityButton.Dock=DockStyle.Right;opacityButton.Width=98;
        opacityButton.Click+=(s,e)=>opacityMenu.Show(opacityButton,0,opacityButton.Height);
        foreach(var b in new Button[]{open,pin,opacityButton}){
            b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderSize=0;b.ForeColor=Color.FromArgb(0,103,211);
            b.Font=new Font("Microsoft YaHei UI",9);bar.Controls.Add(b);
        }
        widget.Controls.Add(mini);widget.Controls.Add(bar);
        widget.FormClosing+=(s,e)=>{if(!quitting&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;SaveBounds();widget.Hide();}};
        widget.ResizeEnd+=(s,e)=>{SaveBounds();DesktopLayer(true);};
        widget.Deactivate+=(s,e)=>previousForeground=IntPtr.Zero;
        var menu=new ContextMenuStrip();
        menu.Items.Add("打开工作台",null,(s,e)=>ShowMain());
        menu.Items.Add("显示或隐藏浮窗",null,(s,e)=>{if(widget.Visible)widget.Hide();else ShowWidget();});
        menu.Items.Add("桌面模式 / 始终置顶",null,(s,e)=>pin.PerformClick());
        var opacityTray=new ToolStripMenuItem("浮窗透明度");
        menu.Items.Add(opacityTray);
        foreach(int amount in new int[]{0,15,30,45,60,75}){
            int percent=amount;
            foreach(var collection in new ToolStripItemCollection[]{opacityMenu.Items,opacityTray.DropDownItems}){
                var option=new ToolStripMenuItem(amount==0?"不透明":amount+"% 透明");
                option.Tag=percent;
                option.Click+=(s,e)=>{
                    transparency=percent;
                    try{File.WriteAllText(Path.Combine(Root,"data","widget-opacity.txt"),percent.ToString());}
                    catch(IOException){MessageBox.Show("无法保存透明度设置");}
                    UpdateOpacityLabels(opacityTray);
                    ApplyOpacity();
                };
                collection.Add(option);
            }
        }
        UpdateOpacityLabels(opacityTray);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("退出软件",null,(s,e)=>{quitting=true;Close();});
        tray.Icon=Icon;tray.Text=Text;tray.ContextMenuStrip=menu;tray.DoubleClick+=(s,e)=>ShowMain();
        tray.Visible=true;
        clock.Interval=180;
        clock.Tick+=(s,e)=>{if(widget.Visible){ApplyOpacity();DesktopLayer();}if(wake.WaitOne(0)){ShowMain();ShowWidget();}};
        clock.Start();
        Shown+=async(s,e)=>await StartDesktop();
    }
    string ReadOpacity(){
        string file=Path.Combine(Root,"data","widget-opacity.txt");
        return File.Exists(file)?File.ReadAllText(file):"";
    }
    void UpdateOpacityLabels(ToolStripMenuItem trayItem){
        opacityButton.Text="透明 "+transparency+"%";
        foreach(var items in new ToolStripItemCollection[]{opacityMenu.Items,trayItem.DropDownItems})
            foreach(ToolStripMenuItem item in items)item.Checked=(int)item.Tag==transparency;
    }
    void ApplyOpacity(){
        double target=(100-transparency)/100.0;
        if(widget.Bounds.Contains(Cursor.Position))target=Math.Max(.96,target);
        if(Math.Abs(widget.Opacity-target)>.005)widget.Opacity=target;
    }
    void SetPin(){pin.Text=widget.TopMost?"改为桌面":"改为置顶";}
    void SaveBounds(){
        var r=widget.Bounds;
        try{File.WriteAllLines(Prefs,new string[]{r.X.ToString(),r.Y.ToString(),r.Width.ToString(),r.Height.ToString(),widget.TopMost.ToString(),"layer-v2"});}catch{}
    }
    void ShowMain(){Show();if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;Activate();}
    void ShowWidget(){if(!ready)return;widget.Show();if(widget.TopMost)widget.Activate();else DesktopLayer(true);}
    async Task Setup(WebView2 v,CoreWebView2Environment env,string path){
        await v.EnsureCoreWebView2Async(env);
        var c=v.CoreWebView2;
        c.Settings.IsStatusBarEnabled=false;
        c.Settings.IsPasswordAutosaveEnabled=false;
        c.Settings.IsGeneralAutofillEnabled=false;
        c.NavigationStarting+=(s,e)=>{if(!e.Uri.StartsWith(Origin,StringComparison.Ordinal))e.Cancel=true;};
        c.NewWindowRequested+=(s,e)=>{e.Handled=true;};
        c.WebMessageReceived+=(s,e)=>{
            if(!e.Source.StartsWith(Origin,StringComparison.Ordinal))return;
            string msg=e.TryGetWebMessageAsString();
            if(v==mainView){if(msg=="widget")ShowWidget();return;}
            ShowMain();
            mainView.CoreWebView2.PostWebMessageAsString(msg);
        };
        c.Navigate(Origin+path);
    }
    async Task StartDesktop(){
        try{
            var info=new ProcessStartInfo(Path.Combine(Root,@".venv\Scripts\python.exe"),"-m backend.desktop");
            info.WorkingDirectory=Root;info.UseShellExecute=false;info.CreateNoWindow=true;
            info.RedirectStandardInput=true;info.RedirectStandardOutput=true;info.RedirectStandardError=true;
            backend=Process.Start(info);
            backend.BeginErrorReadLine();
            var line=backend.StandardOutput.ReadLineAsync();
            if(await Task.WhenAny(line,Task.Delay(20000))!=line||line.Result!="READY")
                throw new Exception("无法启动本地工作台。请检查虚拟环境及端口 18761。");
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Root,"data","DesktopProfile"));
            await Setup(mainView,env,"");
            ready=true;
            ShowWidget();
            await Setup(mini,env,"widget.html");
            Activate();
        }catch(Exception ex){
            if(!quitting)MessageBox.Show(ex.Message,"Personal Workspace");
            quitting=true;Close();
        }
    }
    protected override void OnFormClosing(FormClosingEventArgs e){
        if(!quitting&&ready&&e.CloseReason==CloseReason.UserClosing){
            e.Cancel=true;Hide();
            tray.ShowBalloonTip(2000,"Personal Workspace","已收至托盘。双击恢复，右键退出。",ToolTipIcon.Info);
            return;
        }
        quitting=true;clock.Stop();SaveBounds();tray.Dispose();widget.Dispose();mainView.Dispose();
        if(backend!=null&&!backend.HasExited){backend.StandardInput.Close();backend.WaitForExit(2500);}
        base.OnFormClosing(e);
    }
}
