using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;

namespace Soundings {
 // Only player-entered prices are serialized. Pending OCR candidates,
 // selections, paste buffers and unconfirmed receipts are session-only.
 public sealed class LootQuote {
  public string Name;
  public int Unit;
  public decimal Price;
  public DateTime RecordedUtc;
  internal bool Fresh(DateTime now){
   return Native(Name)>=0||(RecordedUtc.Kind!=DateTimeKind.Unspecified&&RecordedUtc.ToUniversalTime()<=now&&
    now-RecordedUtc.ToUniversalTime()<TimeSpan.FromHours(24));
  }
  internal static int Native(string name){return Array.IndexOf(new[]{"神圣石","崇高石","混沌石"},name);}
  internal string Age(DateTime now){
   if(Native(Name)>=0)return "原币数量";
   return RecordedUtc.ToLocalTime().ToString("yyyy-MM-dd HH:mm",CultureInfo.InvariantCulture)+(Fresh(now)?" 录入":" 请复核");
  }
 }
 public sealed class LootStore {
  public List<LootQuote> Prices=new List<LootQuote>();
  internal static readonly string[] Codes={"D","E","C"};
  static readonly Regex CountSuffix=new Regex(@"\s*[×xX*]\s*(\d+)\s*$");
  static readonly Regex PriceLine=new Regex(@"^(.+?)[\s,|=：:]+(\d{1,8}(?:\.\d{1,3})?)[\s,|]*(D|E|C|DIV|EX|CHAOS|神圣石?|崇高石?|混沌石?)$",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);
  internal static string F(decimal n){return n.ToString("0.###",CultureInfo.InvariantCulture);}
  static string Form(string s){
   try{return (s??"").Normalize(NormalizationForm.FormKC).Trim();}
   catch(ArgumentException){return "";}
  }
  static bool NameOk(string s){
   return s!=null&&Regex.IsMatch(s,@"^[\p{L}\p{Nd}][\p{L}\p{Nd} ·'’()\-]{0,49}$")&&
    !Regex.IsMatch(s,@"国际服|台服|美服|日服|外服|全球服|poe[. ]?ninja|poe2scout",RegexOptions.IgnoreCase);
  }
  internal static bool Split(string raw,int count,out string name,out int qty){
   name=Form(raw);qty=count;
   var m=CountSuffix.Match(name);
   if(m.Success){
    int labelCount;
    if(!int.TryParse(m.Groups[1].Value,out labelCount)||(count!=1&&count!=labelCount))return false;
    qty=labelCount;name=name.Substring(0,m.Index).Trim();
   }
   return qty>=1&&qty<=99999&&NameOk(name)&&!CountSuffix.IsMatch(name);
  }
  internal LootQuote Find(string name){
   int k=LootQuote.Native(name);
   if(k>=0)return new LootQuote{Name=name,Price=1m,Unit=k};
   if(Prices==null)return null;
   return Prices.FirstOrDefault(p=>p!=null&&p.Name==name&&p.Unit>=0&&p.Unit<3&&p.Price>0&&
    p.Price<=99999999.999m&&decimal.Round(p.Price,3)==p.Price);
  }
  // Atomic import. The currency must appear on every line. A second price
  // for one product is ambiguous, even if given in another unit.
  internal string Import(string text,DateTime now,out int imported){
   imported=0;
   if(text==null||text.Length>48000)return "请粘贴不超过 48000 字的国服价表。";
   var pending=new Dictionary<string,LootQuote>(StringComparer.Ordinal);
   int line=0;
   foreach(var raw in Regex.Split(text,@"\r\n?|\n")){
    line++;
    if(String.IsNullOrWhiteSpace(raw))continue;
    string s=Form(raw),error="第 "+line+" 行";
    if(line==1&&Regex.IsMatch(s,@"^(?:产物|名称|物品)[\s,|]+单价[\s,|]+(?:通货|币种)$"))continue;
    if(s.Length>90)return error+"过长。";
    // Do not reinterpret a thousands/decimal separator as a new product
    // ending in a digit ("名称 1,250 E" must not become "名称 1" at 250 E).
    if(Regex.IsMatch(s,@"\s\d+,\d"))return error+"数字请用小数点，不要用千分位。";
    var m=PriceLine.Match(s);
    string name=m.Groups[1].Value.Trim();
    decimal price;
    if(!m.Success||!NameOk(name)||CountSuffix.IsMatch(name)||LootQuote.Native(name)>=0||
       !Guide.Money(m.Groups[2].Value,out price)||price<=0)
     return error+"请按「名称 单价 币种」填写，原币无需报价。";
    if(pending.ContainsKey(name))return error+"与之前的产物重名，请仅保留一个单价。";
    string code=m.Groups[3].Value.ToUpperInvariant();
    int unit=Regex.IsMatch(code,"^(D|DIV|神圣石?)$")?0:Regex.IsMatch(code,"^(E|EX|崇高石?)$")?1:2;
    pending.Add(name,new LootQuote{Name=name,Price=price,Unit=unit,RecordedUtc=now});
   }
   if(pending.Count==0)return "没有可录入的国服价格。";
   var next=(Prices??new List<LootQuote>()).Where(x=>x!=null&&NameOk(x.Name)&&!pending.ContainsKey(x.Name)).ToList();
   if(next.Count+pending.Count>1000)return "价表最多保留 1000 项，请先移除不用的单价。";
   next.AddRange(pending.Values);Prices=next;imported=pending.Count;return null;
  }
 }
 internal sealed class LootLine {
  internal string Name;
  internal int Qty;
  internal bool Selected,Posted;
 }
 internal sealed partial class Desk {
  readonly List<LootLine> loot=new List<LootLine>();
  static string LootMoney(decimal n,int unit){return LootStore.F(n)+" "+LootStore.Codes[unit];}
  internal static string LootHint(LootStore store,string reward){
   string name;int n;
   if(!LootStore.Split(reward,1,out name,out n))return "";
   var q=(store??new LootStore()).Find(name);
   if(q==null)return "未填国服单价";
   var now=DateTime.UtcNow;
   if(LootQuote.Native(name)>=0)return "原币 "+LootMoney(n,q.Unit);
   return (q.Fresh(now)?"估值 ":"旧价 ")+LootStore.F(q.Price)+" × "+n+" = "+LootMoney(q.Price*n,q.Unit)+" · "+q.Age(now);
  }
  void ReleaseLoot(){
   // Book() clears the draft after an entry is recorded. A new scan may
   // arrive on a different tab before the valuation page is opened again.
   if(draft.Skip(3).Take(3).All(String.IsNullOrWhiteSpace))loot.RemoveAll(x=>x.Posted);
  }
  string AddLoot(string label,int count){
   ReleaseLoot();
   string name;int qty;
   if(!LootStore.Split(label,count,out name,out qty))return "请核实产物名和数量，标签与输入数量不能冲突。";
   var known=loot.FirstOrDefault(x=>x.Name==name&&x.Qty==qty);
   if(known!=null)return known.Posted?"本项已转入账本草稿，未重复添加。":"本项已在候选中，未重复添加。";
   if(loot.Count>=100)return "候选已满，请先移除不用的奖励。";
   loot.Add(new LootLine{Name=name,Qty=qty});return null;
  }
  void OfferLoot(string label,int count){
   string msg=AddLoot(label,count);
   if(msg==null&&page==5)SetTab(5);
   Say(msg??("已加入估价候选　·　共 "+loot.Count(x=>!x.Posted)+" 项，尚未入账。"));
  }
  // One explicit settlement per selected row. Never use a quote as the
  // amount received. Validate the entire operation before touching draft.
  string ApplyLoot(List<LootLine> lines,string[] actual,DateTime now){
   if(readonlyMode)return "存档为只读，无法加入账本。";
   if(lines.Count==0||lines.Any(x=>x.Posted||!x.Selected||!loot.Contains(x))||
    loot.Count(x=>x.Selected)!=lines.Count)return "候选已变化，请重新勾选。";
   var changes=new string[3];
   var units=new HashSet<int>();
   foreach(var x in lines){
    var q=v.Market.Find(x.Name);
    if(q==null||!q.Fresh(now))return "有单价已过期，请核价后重试。";
    units.Add(q.Unit);
   }
   foreach(int k in units){
    decimal old,received;
    if(!Guide.Money(actual[k],out received)||received<=0)
     return "请填实际收到的"+Units[k]+"，未成交的项目请先取消勾选。";
    if(!Guide.Money(draft[k+3],out old)||old+received>99999999.999m)
     return "请检查账本中"+Units[k]+"的草稿金额，合计最多 8 位整数、3 位小数。";
    changes[k]=LootStore.F(old+received);
   }
   foreach(int k in units)draft[k+3]=changes[k];
   foreach(var x in lines){x.Posted=true;x.Selected=false;}
   return null;
  }
  void LootPage(){
   if(v.Market==null)v.Market=new LootStore();
   var store=v.Market;
   if(store.Prices==null)store.Prices=new List<LootQuote>();
   ReleaseLoot();
   var list=new StackPanel();var review=new StackPanel();var quotes=new StackPanel();
   var total=T("",18,"#FFDEA6",true);
   var note=T("",12,"#C5DCD7");
   var settle=Btn("核对实收",null,Teal,White);
   settle.Width=99;
   Put(Paper(Stack(T("所选奖励估值   /   国服手填单价",13,"#B9D8D3"),Gap(total,4),Gap(note,4)),Navy));
   Put(Row(T("候选奖励",16,Navy,true),Small("清未选",()=>{
    int removed=loot.RemoveAll(x=>!x.Posted&&!x.Selected);
    if(removed>0)SetTab(5);
    Say("已清除 "+removed+" 项未选奖励，已选和已转入草稿的项目保留。");
   },66),Small("航次账本",()=>SetTab(3),80),settle));
   Put(review,0);Put(list,2);

   var product=Box("","奖励名称，不含数量");product.Name="LootProduct";product.MaxLength=50;
   var qty=Box("1","实际数量");qty.Name="LootQuantity";qty.MaxLength=5;qty.Width=64;
   var price=Box("","每件单价，留空不改旧价");price.Name="LootPrice";price.Width=88;price.MaxLength=12;
   var unit=Pick(Units,1,i=>{});unit.Name="LootCurrency";unit.Width=89;
   var catalogue=new ComboBox{Height=34,Name="LootCatalogue",MaxDropDownHeight=260};
   var paste=Box("","每行一件，仅填国服报价");paste.Name="LootPaste";paste.MaxLength=48000;
   paste.AcceptsReturn=true;paste.AcceptsTab=true;paste.Height=93;paste.VerticalContentAlignment=VerticalAlignment.Top;
   paste.VerticalScrollBarVisibility=ScrollBarVisibility.Auto;paste.HorizontalScrollBarVisibility=ScrollBarVisibility.Auto;
   var details=new Expander{Header="批量粘贴国服单价表",Foreground=B(Teal),FontWeight=FontWeights.SemiBold};
   var savedPrices=new Expander{Foreground=B(Teal),Content=quotes};
   Action<string,int> edit=(s,n)=>{
    product.Text=s;qty.Text=n.ToString();price.Text="";
    var q=store.Find(s);if(q!=null)unit.SelectedIndex=q.Unit;
    product.BringIntoView();price.Focus();
   };
   catalogue.SelectionChanged+=(s,e)=>{
    if(catalogue.SelectedIndex<=0)return;
    string key;int count;
    if(LootStore.Split((string)catalogue.SelectedItem,1,out key,out count))edit(key,count);
   };
   var actions=Row(Btn("仅更新单价",null),Btn("加入候选",null,Teal,White));
   var titles=Row(T("产物名称或自定义",12,Grey),T("数量",12,Grey),T("每件单价",12,Grey),T("通货",12,Grey));
   for(int i=1;i<4;i++){
    ((FrameworkElement)titles.Children[i]).Width=new[]{0,64,88,89}[i];
    titles.ColumnDefinitions[i].Width=GridLength.Auto;
   }
   Put(Paper(Stack(T("添加奖励或核价",15,Teal,true),Gap(catalogue),Gap(titles),Gap(Row(product,qty,price,unit),3),
    Gap(T("单价留空沿用已有记录。神圣石、崇高石、混沌石直接按原币数量计入估值。",12,Grey),5),Gap(actions))));
   var import=Btn("录入国服单价",null);
   details.Content=Stack(Gap(T("每行「产物名称  单价  币种」，支持表格粘贴。币种填 D、E、C 或通货全名。单价最多三位小数，不含 × 数量。",13)),
    Gap(paste),Gap(T("只更新同名产物。整批校验后才写入，时间为本机录入时间。",12,Grey),4),Gap(import));
   Put(Paper(Stack(details,Gap(savedPrices))));
   Put(T("未接入实时报价。请按当前国服区服与赛季手动核价，满 24 小时的旧价不参与比较。单价本机保存，候选和草稿退出后清空。",12,Grey));

   Action draw=null;
   Action totals=()=>{
    var now=DateTime.UtcNow;
    var selected=loot.Where(x=>x.Selected&&!x.Posted).ToList();
    var amounts=new decimal[3];
    bool stale=false;
    foreach(var x in selected){
     var q=store.Find(x.Name);
     if(q==null||!q.Fresh(now)){stale=true;continue;}
     amounts[q.Unit]+=q.Price*x.Qty;
    }
    settle.IsEnabled=selected.Count>0&&!readonlyMode&&!stale;
    total.Text=stale?"单价过期，请重新核价":selected.Count==0?"勾选奖励，分币种合计":
     String.Join("     ",Enumerable.Range(0,3).Where(k=>amounts[k]>0).Select(k=>LootMoney(amounts[k],k)));
    note.Text="已选 "+selected.Count+" 项  ·  不折算汇率  ·  未成交请勿入账";
   };
   draw=()=>{
    Clear(review);Clear(list);Clear(quotes);
    var now=DateTime.UtcNow;
    catalogue.ItemsSource=new[]{"从配方选择，或直接输入新产物"}.Concat(Guide.Recipes.Concat(Guide.AllRecipes)
     .Select(r=>r[0])).Concat(store.Prices.Where(q=>q!=null&&q.Name!=null).Select(q=>q.Name)).Distinct().ToArray();
    catalogue.SelectedIndex=0;
    var rows=loot.Select(x=>new{X=x,Q=store.Find(x.Name)}).Select(z=>new{z.X,z.Q,
     Key=z.X.Posted?4:z.Q!=null&&z.Q.Fresh(now)?z.Q.Unit:3,
     Value=z.Q==null?0:z.X.Qty*z.Q.Price}).OrderBy(z=>z.Key).ThenByDescending(z=>z.Value).ToList();
    if(rows.Count==0)list.Children.Add(Gap(T("从符文配方点选多项，或在下方添加产物。按同一币种的总价由高到低排列。",13,Grey),6));
    foreach(var z in rows){
     var x=z.X;var q=z.Q;
     bool ok=z.Key<3;
     if(!ok)x.Selected=false;
     var pick=new CheckBox{IsChecked=x.Selected,Width=24,IsEnabled=ok&&!readonlyMode,VerticalAlignment=VerticalAlignment.Center};
     pick.Checked+= (s,e)=>{x.Selected=true;Clear(review);totals();};
     pick.Unchecked+=(s,e)=>{x.Selected=false;Clear(review);totals();};
     var title=T(x.Name+" ×"+x.Qty,14,Ink,true);
     var hint=T(x.Posted?"已转入草稿，请在账本核对":q==null?"缺少单价":(LootQuote.Native(x.Name)<0?"单价 "+LootMoney(q.Price,q.Unit)+" · ":"")+q.Age(now),12,ok||x.Posted?Grey:Orange);
     bool best=ok&&rows.Count(t=>t.Key==z.Key)>1&&rows.First(t=>t.Key==z.Key).Value==z.Value;
     var value=T(ok?(best?"同币最高  ":"")+LootMoney(z.Value,z.Key):"",14,best?Gold:Teal,true);
     value.Width=124;value.TextAlignment=TextAlignment.Right;
     var change=Small(q==null?"填价":"核价",()=>edit(x.Name,x.Qty),50);
     change.IsEnabled=!x.Posted&&LootQuote.Native(x.Name)<0;
     var remove=Small("移除",()=>{loot.Remove(x);draw();},46,White,Orange);remove.IsEnabled=!x.Posted;
     list.Children.Add(Gap(Paper(Row(pick,Stack(title,hint),value,change,remove),White,9),6));
    }
    var prices=store.Prices.Where(x=>x!=null&&x.Name!=null&&store.Find(x.Name)==x).OrderByDescending(q=>q.RecordedUtc).ToList();
    savedPrices.Header="已存单价  ·  "+prices.Count+" 项";
    foreach(var q in prices){
     var remove=Small("移除",()=>{if(!readonlyMode){store.Prices.Remove(q);Save();draw();}},48,White,Orange);
     remove.IsEnabled=!readonlyMode;
     quotes.Children.Add(Gap(Row(Stack(T(q.Name+"   "+LootMoney(q.Price,q.Unit),13,Ink,true),T(q.Age(now),12,q.Fresh(now)?Grey:Orange)),
      Small("核价",()=>edit(q.Name,1),55),remove),7));
    }
    totals();
   };
   Action<bool> apply=add=>{
    int n,count;string name;
    if(!int.TryParse(qty.Text,NumberStyles.None,CultureInfo.InvariantCulture,out n)||!LootStore.Split(product.Text,n,out name,out count)){
     Say("请检查产物名和数量，数量为 1 至 99999。");return;
    }
    if(!String.IsNullOrWhiteSpace(price.Text)||!add){
     decimal p;int imported;
     if(readonlyMode){Say("只读存档无法保存单价。");return;}
     if(!Guide.Money(price.Text,out p)||p<=0){Say("请填写正数单价，最多 3 位小数。");return;}
     string err=store.Import(name+"\t"+LootStore.F(p)+"\t"+LootStore.Codes[unit.SelectedIndex],DateTime.UtcNow,out imported);
     if(err!=null){Say(err);return;}
     Save();
    }
    string message=add?AddLoot(name,count):null;
    price.Text="";draw();viewport.ScrollToTop();
    Say(message??(add?"已加入候选，仅估价。":"已更新单价，旧的实收确认已清除。"));
   };
   ((Button)actions.Children[0]).Click+=(s,e)=>apply(false);
   ((Button)actions.Children[1]).Click+=(s,e)=>apply(true);
   import.IsEnabled=!readonlyMode;
   import.Click+=(s,e)=>{
    int imported;string error=store.Import(paste.Text,DateTime.UtcNow,out imported);
    if(error!=null){Say(error+" 本次未写入。");return;}
    paste.Clear();Save();draw();details.IsExpanded=false;viewport.ScrollToTop();Say("已录入 "+imported+" 项国服单价。");
   };
   settle.Click+=(s,e)=>{
    Clear(review);totals();
    if(!settle.IsEnabled)return;
    var selection=loot.Where(x=>x.Selected&&!x.Posted).ToList();
    var data=Stack(T("实际到手金额",15,Teal,true),Gap(T("只填已成交或已拾取的金额。按币种累加到回收草稿，再由你在账本记录本趟。",13),4));
    var actual=new TextBox[3];
    foreach(int k in selection.Select(x=>store.Find(x.Name).Unit).Distinct().OrderBy(k=>k)){
     actual[k]=Box("","本次实际回收，不能填估值");actual[k].Name="LootActual"+k;actual[k].MaxLength=12;
     data.Children.Add(Gap(Row(T(Units[k],13,Ink,true),actual[k],T("已有 "+(draft[k+3]==""?"0":draft[k+3]),12,Grey))));
    }
    var yes=Btn("确认加入账本草稿",null,Teal,White);
    yes.Click+=(sender,args)=>{
     if(!yes.IsEnabled||!review.IsAncestorOf(yes))return;
     string error=ApplyLoot(selection,actual.Select(t=>t==null?null:t.Text).ToArray(),DateTime.UtcNow);
     if(error!=null){Say(error);return;}
     yes.IsEnabled=false;Clear(review);SetTab(3);Say("已累加本次实收，请核对后点「记录本趟」。");
    };
    data.Children.Add(Gap(Row(Btn("取消",()=>Clear(review)),yes)));
    review.Children.Add(Gap(Paper(data,Light)));
    actual.First(x=>x!=null).Focus();
   };
   draw();
  }
 }
}
