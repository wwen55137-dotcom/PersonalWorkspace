using System;
using System.Reflection;
using System.Windows.Forms;
class OpacityTest {
 [STAThread] static void Main(){
 var t=Assembly.LoadFrom("PersonalWorkspace.exe").GetType("Workspace");
 using(var app=(Form)Activator.CreateInstance(t,true)){
 var flags=BindingFlags.Instance|BindingFlags.NonPublic;
 var w=(Form)t.GetField("widget",flags).GetValue(app);
 var menu=(ContextMenuStrip)t.GetField("opacityMenu",flags).GetValue(app);
 Console.WriteLine("Widget opacity={0}, main opacity={1}, options={2}",w.Opacity,app.Opacity,menu.Items.Count);
 if(Math.Abs(w.Opacity-.70)>.005||app.Opacity!=1||menu.Items.Count!=6) Environment.ExitCode=1;
 ((NotifyIcon)t.GetField("tray",flags).GetValue(app)).Dispose();w.Dispose();
 }
 }
}
