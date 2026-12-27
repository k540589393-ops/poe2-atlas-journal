using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Xml.Serialization;

namespace Soundings {
 internal static class LootCheck {
  [STAThread] public static void Main(){
   if(Application.Current==null)new Application();
   new Desk(true).TestLoot();
  }
 }
 internal sealed partial class Desk {
  static IEnumerable<T> LootFind<T>(DependencyObject root) where T:DependencyObject {
   if(root is T)yield return (T)root;
   foreach(var next in LogicalTreeHelper.GetChildren(root).OfType<DependencyObject>())
    foreach(var x in LootFind<T>(next))yield return x;
  }
  internal void TestLoot(){
   if(!testing)throw new InvalidOperationException("Testing mode required");
   var previous=v;var previousDraft=draft;int previousPage=page;
   var backup=loot.ToArray();loot.Clear();
   v=new Voyage{Target=1};draft=Enumerable.Repeat("",8).ToArray();
   int tests=0;
   Action<bool,string> check=(ok,label)=>{if(!ok)throw new Exception("Loot: "+label);tests++;};
   Func<string,Button> button=label=>LootFind<Button>(body).Single(b=>b.Content as string==label);
   Action<string> click=label=>{
    var b=button(label);if(!b.IsEnabled)throw new Exception("Disabled "+label);
    b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
   };
   Func<string,TextBox> field=name=>LootFind<TextBox>(body).Single(t=>t.Name=="Loot"+name);
   try{
    int n;string name;int size;
    var now=DateTime.UtcNow;var store=v.Market;
    foreach(var row in Guide.AllRecipes)
     check(LootStore.Split(row[0],1,out name,out size)&&size>0,"recipe "+row[0]);
    check(LootStore.Split("神圣石 ×10",10,out name,out size)&&size==10,"two quantity sources");
    check(!LootStore.Split("神圣石 ×10",2,out name,out size),"conflicting quantity");
    check(LootHint(null,"神圣石 ×10").Contains("10 D"),"currency count");
    check(LootHint(store,"完美崇高石 ×3").Contains("未填"),"unknown stays unknown");
    check(store.Import("旧产物 12 E",now.AddHours(-24),out n)==null&&!store.Find("旧产物").Fresh(now),"stale");
    check(store.Import("新产物 12 E",now.AddMinutes(1),out n)==null&&!store.Find("新产物").Fresh(now),"future");
    foreach(string invalid in new[]{"失效 -1 E","新产物 0.0009 D","坏价 10","坏价 0 E","坏价 2 USD","国際,1,US","国际服 10 E",
     "神圣石 20 E","混沌石 3 C","同名 1 E\n同名 2 D","完美崇高石 ×3 2 E","abc 999999999 D","歧义 1,250 E"}){
     check(store.Import("不应写入 3 E\n"+invalid,now,out n)!=null&&n==0&&store.Find("不应写入")==null,"atomic "+invalid);
    }
    SetTab(2);
    OfferLoot("完美崇高石 ×3",3);OfferLoot("完美崇高石",3);
    OfferLoot("雷霆溶剂",1);OfferLoot("旧产物",1);OfferLoot("神圣石 ×10",1);
    check(page==2&&loot.Count==4&&v.Log.Count==0,"repeat OCR without page change");
    SetTab(5);
    field("Paste").Text="产物\t单价\t币种\n完美崇高石\t1.125\t崇高石\n雷霆溶剂，2，E\n秘术溶剂（等级20） 8C";
    click("录入国服单价");
    check(LootHint(store,"完美崇高石 ×3").Contains("3.375 E"),"decimal stack");
    check(LootHint(store,"秘术溶剂（等级20）").Contains("8 C"),"named variant");
    var boxes=LootFind<CheckBox>(body).ToArray();
    check(boxes.Length==4&&!boxes[3].IsEnabled,"stale excluded");
    var titles=LootFind<TextBlock>(body).Select(t=>t.Text).ToList();
    check(titles.IndexOf("完美崇高石 ×3")<titles.IndexOf("雷霆溶剂 ×1")&&titles.Any(t=>t.Contains("同币最高")&&t.Contains("3.375 E")),"sorted within unit");
    field("Product").Text="自定义奖励";field("Quantity").Text="4";field("Price").Text="2.5";
    LootFind<ComboBox>(body).Single(b=>b.Name=="LootCurrency").SelectedIndex=2;
    click("加入候选");check(store.Find("自定义奖励").Unit==2&&loot.Count==5,"custom item");
    var writer=new StringWriter();var serializer=new XmlSerializer(typeof(Voyage));
    serializer.Serialize(writer,v);
    var restored=(Voyage)serializer.Deserialize(new StringReader(writer.ToString()));
    check(restored.Market.Find("完美崇高石").Fresh(DateTime.UtcNow)&&restored.Log.Count==0,"quote XML roundtrip only");
    foreach(var b in LootFind<CheckBox>(body).Where(x=>x.IsEnabled).ToArray())b.IsChecked=true;
    draft[0]="7";draft[3]="0.001";draft[4]="99999999";draft[6]="30";draft[7]="原备注";
    click("核对实收");
    check(field("Actual0").Text==""&&field("Actual1").Text==""&&field("Actual2").Text=="","not estimates");
    click("确认加入账本草稿");check(page==5&&draft[3]=="0.001","blank fails");
    field("Actual0").Text="9";field("Actual1").Text="4";field("Actual2").Text="8.5";
    click("确认加入账本草稿");check(page==5&&draft[3]=="0.001"&&draft[5]=="","overflow atomic");
    draft[4]="1";
    var once=button("确认加入账本草稿");
    click("确认加入账本草稿");once.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
    check(page==3&&draft.SequenceEqual(new[]{"7","","","9.001","5","8.5","30","原备注"})&&v.Log.Count==0,"add only actual exactly once");
    SetTab(5);OfferLoot("神圣石",10);
    check(loot.Count==5&&!button("核对实收").IsEnabled,"cannot repeat before saving");
    SetTab(3);click("记录本趟");
    check(v.Log.Count==1&&v.Log[0].Got.SequenceEqual(new[]{9.001m,5m,8.5m}),"ledger confirmation");
    SetTab(2);OfferLoot("神圣石",10);check(loot.Count==2&&loot.Count(x=>x.Posted)==0,"next trip");
    SetTab(5);LootFind<CheckBox>(body).First(x=>x.IsEnabled).IsChecked=true;
    click("清未选");check(loot.Count==1&&loot[0].Selected,"remove unselected only");
    click("核对实收");field("Actual0").Text="7";
    var cancel=button("确认加入账本草稿");click("取消");cancel.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
    check(page==5&&draft[3]==""&&v.Log.Count==1,"cancel invalidates confirmation");
    Console.WriteLine("Loot: "+tests+" passed");
   }finally{
    v=previous;draft=previousDraft;loot.Clear();loot.AddRange(backup);SetTab(previousPage);
   }
  }
 }
}
