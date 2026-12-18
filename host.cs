using System;
using System.Diagnostics;
using System.IO;
class Host {
 static void Main(string[] args){
 string dir=AppDomain.CurrentDomain.BaseDirectory;
 string line="dock.cjs";
 foreach(string arg in args) line+=" \""+arg.Replace("\"","\\\"")+"\"";
 var info=new ProcessStartInfo(@"C:\Program Files\nodejs\node.exe",line){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=dir};
 using(var child=Process.Start(info)) child.WaitForExit();
 }
}
