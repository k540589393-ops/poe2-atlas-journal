param([string]$LocalPage)
# Manual maintenance only. The installed helper never downloads a database.
$ErrorActionPreference='Stop'
$t=if($LocalPage){[IO.File]::ReadAllText((Resolve-Path -LiteralPath $LocalPage))}else{(Invoke-WebRequest -UseBasicParsing -Uri 'https://poe2db.tw/cn/Runeshape_Combinations' -TimeoutSec 20).Content}
$parts=$t.Split('<div class="d-flex border-top rounded">',[StringSplitOptions]::None)
$rows=foreach($p in $parts){$m=[regex]::Match($p,'(?s)<div class="d-flex justify-content-between"><div><span>(.*?)</span> <span class="default small">Lv(.*?)</span>');if(!$m.Success){continue};$n=([Net.WebUtility]::HtmlDecode(($m.Groups[1].Value -replace '<[^>]+>','')).Trim() -replace '\s+x(\d+)',' ×$1');$slots=@([regex]::Matches(($p -split '</div></div></div></div>')[0],'data-bs-title="(?:Level (\d+) - (\d+))? (?:([^"]+)符文|(Bait) Rune)"')|ForEach-Object{$_.Groups[3].Value+$_.Groups[4].Value}); [PSCustomObject]@{name=$n;level=$m.Groups[2].Value;count=$slots.Length;seq=$slots -join ' '}}
if($rows.Length -ne 648 -or (Compare-Object $rows[0..323] $rows[324..647] -Property name,level,seq)){throw 'Unexpected database revision'}
$lines=foreach ($r in $rows[0..323]){
 if($r.name -match '[|\r\n<>]' -or $r.seq -notmatch '^(?:[一-龥]{2,4}|Bait)(?: (?:[一-龥]{2,4}|Bait)){1,9}$' -or $r.level -notmatch '^\d+(\+|-\d+)$'){throw 'Check source'}
 $name=$r.name.Replace('5x 随机通货','随机通货 ×5').Replace(' (Level 20)','（等级20）')
 if($name -eq '神圣石'){$name='神圣石 ×1'}
 $name+'|'+$r.level.Replace('-','–')+'|'+$r.seq
}
[IO.File]::WriteAllLines((Join-Path $PSScriptRoot 'Runes.txt'),$lines,[Text.UTF8Encoding]::new($false))
"Validated $($lines.Count) combinations"
