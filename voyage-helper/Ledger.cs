using System;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Windows;
using System.Windows.Controls;

namespace Soundings {
 internal sealed partial class Desk {
  string[] draft=Enumerable.Repeat("",8).ToArray();
  static readonly string[] Units={"神圣石","崇高石","混沌石"};
  static string Currency(decimal amount){return amount.ToString("+0.###;-0.###;0",CultureInfo.InvariantCulture);}
  void Book(){
   var entries=new StackPanel();var total=new StackPanel();
   var fields=new TextBox[8];
   for(int i=0;i<8;i++){
    int k=i;
    fields[k]=Box(draft[k],i<6?"非负数，最多三位小数":i==6?"1 至 1440 分钟，留空不计时":"可选，最多 80 字");
    fields[k].MaxLength=i==7?80:i==6?4:12;
    fields[k].TextChanged+=(s,e)=>draft[k]=fields[k].Text;
   }
   Action draw=null;
   var add=Btn("记录本趟",null,Teal,White);
   var export=Small("导出 CSV",null,94);
   string label=Guide.Targets[v.Target];
   Put(total);
   Put(VisitPanel(fields));
   var heading=Row(T("本趟  /  "+label,15,Teal,true),Small("改目标",()=>SetTab(0),64,White,Grey));
   var unit=T("通货",13,Grey);unit.Width=86;
   var input=Stack(heading,Gap(Row(unit,T("投入",13,Grey),T("回收",13,Grey)),7));
   for(int k=0;k<3;k++){
    var name=T(Units[k],14,Ink,true);name.Width=86;
    input.Children.Add(Gap(Row(name,fields[k],fields[k+3]),6));
   }
   fields[6].Width=80;
   var minutes=T("耗时 / 分钟",13,Grey);minutes.Width=86;
   var memo=T("备注",13,Grey);memo.Width=32;
   input.Children.Add(Gap(Row(minutes,fields[6],memo,fields[7]),10));
   input.Children.Add(Gap(T("只填实际投入和回收，留空按零处理。未出售的掉落可写在备注里。",12,Grey)));
   input.Children.Add(Gap(add));
   Put(Paper(input));Put(Row(T("最近记录",15,Navy,true),export));Put(entries,1);
   draw=()=>{
    Clear(total);Clear(entries);
    var timed=v.Log.Where(e=>e.Minutes>0).ToList();int time=timed.Sum(e=>e.Minutes);
    var meters=new StackPanel();
    meters.Children.Add(T("累计净收益     /     "+v.Log.Count+" 趟     ·     已计时 "+time+" 分钟",13,"#B9D8D3"));
    var amounts=new TextBlock[3];
    for(int k=0;k<3;k++)amounts[k]=T(Currency(v.Log.Sum(e=>e.Net(k)))+" "+Units[k],17,"#FFDEA6",true);
    meters.Children.Add(Gap(Row(amounts),9));
    string rate=time==0?"三种通货分开记账，不预设兑换比例。":"每小时  ·  "+String.Join("    ",Enumerable.Range(0,3).Select(k=>Currency(timed.Sum(e=>e.Net(k))*60/time)+" "+Units[k]))+"  （仅计时航次）";
    meters.Children.Add(Gap(T(rate,12,"#C5DCD7")));
    total.Children.Add(Paper(meters,Navy,15));
    export.IsEnabled=v.Log.Count>0;
    if(v.Log.Count==0)entries.Children.Add(Gap(T("记下第一趟的投入和回收，就能看到分币种净额。",13,Grey)));
    foreach(var row in v.Log.AsEnumerable().Reverse().Take(30)){
     Entry cur=row;
     var remove=Small("删除",()=>{
      if(MessageBox.Show(w,"删除这趟记录？","航次账本",MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No)==MessageBoxResult.Yes){
       v.Log.Remove(cur);Save();draw();
      }
     },50,White,Orange);
     string text=row.When.ToString("MM-dd  HH:mm")+"    "+row.Label+"    "+(row.Minutes>0?row.Minutes+" 分钟":"未计时");
     var block=Stack(Row(T(text,13,Grey),remove),T(String.Join("     ",Enumerable.Range(0,3).Select(k=>Currency(row.Net(k))+" "+Units[k])),14,Teal,true));
     if(!String.IsNullOrWhiteSpace(row.Memo))block.Children.Add(Gap(T(row.Memo,13,Grey),4));
     block.ToolTip=String.Join("\n",Enumerable.Range(0,3).Select(k=>Units[k]+"   投入 "+row.Spent[k]+"    回收 "+row.Got[k]));
     entries.Children.Add(Gap(Paper(block,White,9),7));
    }
    if(v.Log.Count>30)entries.Children.Add(Gap(T("只显示最近 30 趟，累计和导出包括全部记录。",12,Grey)));
   };
   add.Click+=(s,e)=>{
    if(readonlyMode){Say("原存档损坏，本次无法记账。");return;}
    decimal[] values=new decimal[6];
    for(int i=0;i<6;i++)if(!Guide.Money(fields[i].Text,out values[i])){Say("请填非负金额，最多 8 位整数和 3 位小数。");fields[i].Focus();return;}
    int m=0;
    if(draft[6]!=""&&(!int.TryParse(draft[6],out m)||m<1||m>1440)){Say("耗时按分钟填 1 到 1440，或留空。");return;}
    if(values.All(x=>x==0)&&String.IsNullOrWhiteSpace(draft[7])&&m==0){Say("至少填一项投入、回收、耗时或备注。");return;}
    v.Log.Add(new Entry{Label=label,Minutes=m,When=DateTime.Now,Memo=draft[7],Spent=values.Take(3).ToArray(),Got=values.Skip(3).ToArray()});
    foreach(var x in fields)x.Text="";
    draw();Say("已记录 "+label+"。");Save();
   };
   export.Click+=(s,e)=>{
    var dlg=new Microsoft.Win32.SaveFileDialog{Filter="CSV 表格|*.csv",FileName="航海账本-"+DateTime.Now.ToString("yyyyMMdd-HHmm")+".csv"};
    if(dlg.ShowDialog(w)!=true)return;
    try{
     var csv=new StringBuilder("日期,目标,分钟,投入神圣,投入崇高,投入混沌,回收神圣,回收崇高,回收混沌,净神圣,净崇高,净混沌,备注\r\n");
     foreach(var x in v.Log){
      string note=(x.Memo??"").TrimStart();
      if(note.Length>0&&"=+-@".Contains(note[0]))note="'"+note;
      csv.AppendLine(x.When.ToString("yyyy-MM-dd HH:mm")+","+x.Label+","+x.Minutes+","+
       String.Join(",",x.Spent.Concat(x.Got).Concat(Enumerable.Range(0,3).Select(k=>x.Net(k))).Select(n=>n.ToString(CultureInfo.InvariantCulture)))+
       ",\""+note.Replace("\"","\"\"")+"\"");
     }
     File.WriteAllText(dlg.FileName,csv.ToString(),new UTF8Encoding(true));Say("账本已导出。");
    }catch{Say("无法导出，请确认文件未被占用。");}
   };
   draw();
  }
 }
}
