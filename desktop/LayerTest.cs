using System;
using System.Reflection;
using System.Windows.Forms;
using System.Runtime.InteropServices;
class LayerTest {
 [DllImport("user32.dll")]static extern IntPtr GetWindow(IntPtr w,uint cmd);
 [STAThread] static void Main(){
 var t=Assembly.LoadFrom("PersonalWorkspace.exe").GetType("Workspace");
 using(var app=(Form)Activator.CreateInstance(t,true))
 using(var other=new Form()){
 var flags=BindingFlags.Instance|BindingFlags.NonPublic;
 var w=(Form)t.GetField("widget",flags).GetValue(app);
 other.ShowInTaskbar=false;
 other.Opacity=0;
 other.Show();
 w.Opacity=0;
 w.Show();
 t.GetMethod("DesktopLayer",flags).Invoke(app,new object[]{true});
 bool above=false;
 for(var next=GetWindow(w.Handle,3);next!=IntPtr.Zero;next=GetWindow(next,3))if(next==other.Handle){above=true;break;}
 Console.WriteLine("TopMost={0}, normal window above widget={1}",w.TopMost,above);
 if(w.TopMost||!above)Environment.ExitCode=1;
 ((NotifyIcon)t.GetField("tray",flags).GetValue(app)).Dispose();w.Dispose();
 }
 }
}
