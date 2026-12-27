# Offline data regression. Start in a fresh Windows PowerShell 5.1 process.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
# Build with .\build.ps1 -Test before running this script.
[void][Reflection.Assembly]::LoadFrom((Join-Path $PSScriptRoot 'Smoke.exe'))

$script:checks = 0
function Assert-VoyageTest([bool]$Passed, [string]$Label) {
    if (!$Passed) { throw "回归检查失败　$Label" }
    $script:checks++
}

$v = [Soundings.Voyage]::new()
Assert-VoyageTest ($v.AddMatches("　、。！`n") -eq 0) '纯标点不计岛屿'
Assert-VoyageTest ($v.AddMatches("未知的 废墟，掘尸·遗迹`n吞星者／静谧神庙　近乎天堂！") -eq 3) '流言和岛名同图去重'
Assert-VoyageTest ($v.AddMatches('掘尸遗迹、静谧神庙、纯净乐园') -eq 0) '重复导入不累计'
Assert-VoyageTest ($v.Count(0) -eq 1 -and $v.Count(1) -eq 1 -and $v.Count(2) -eq 1) '宏大、首领、特殊分开统计'
Assert-VoyageTest ($v.AddMatches('茏葱海岛 笼葱海岛') -eq 1) '常见识别异体合并'
Assert-VoyageTest ($v.Advice() -match '普通岛') '普通岛补日志'
$v.Threshold = 3
foreach ($goal in 1, 2) {
    $v.Target = $goal
    Assert-VoyageTest ($v.Advice() -match '再找 1 种') "目标 $goal 仅统计宏大岛"
}
[void]$v.AddMatches('凛风悬崖')
Assert-VoyageTest ($v.Advice() -match '达到自定目标') '刚好达到阈值'
$v.Target = 3
Assert-VoyageTest ($v.Advice() -match '已发现首领') '任意首领'
foreach ($goal in 4..7) {
    $v = [Soundings.Voyage]::new()
    $v.Target = $goal
    $boss = [Soundings.Guide]::Islands[$goal + 6]
    [void]$v.AddMatches([Soundings.Guide]::Islands[10 + (($goal + 1) % 4)][0])
    Assert-VoyageTest ($v.Advice().Contains('还没见到 ' + $boss[0])) "其他首领不满足目标 $goal"
    [void]$v.AddMatches($boss[0])
    Assert-VoyageTest ($v.Advice().Contains('已见 ' + $boss[1])) "首领目标 $goal"
}

$recipes = [Soundings.Guide]::Recipes
foreach ($row in $recipes) {
    Assert-VoyageTest ([Soundings.Guide]::Prefix($row, $row[2]) -eq $row[2].Split(' ').Length) $row[0]
}
$divine = $recipes.Where({ $_[0] -eq '神圣石 ×10' })[0]
Assert-VoyageTest ([Soundings.Guide]::Prefix($divine, '') -eq 0) '空配方'
Assert-VoyageTest ([Soundings.Guide]::Prefix($divine, '死亡符文、灵魂 → 力量') -eq 3) '按孔位顺序匹配前缀'
Assert-VoyageTest ([Soundings.Guide]::Prefix($divine, '灵魂 死亡') -eq -1) '顺序颠倒不匹配'
$chaos = $recipes.Where({ $_[0] -eq '完美混沌石' })[0]
Assert-VoyageTest ([Soundings.Guide]::Prefix($chaos, '自适应 天界 誓约 力量 丰收') -eq 5) '尚缺重复孔'
Assert-VoyageTest ([Soundings.Guide]::Prefix($chaos, '自适应 天界 誓约 力量 丰收 天界') -eq 6) '两个天界都要计入'
Assert-VoyageTest ([Soundings.Guide]::Prefix($chaos, '自适应 天界 誓约 力量 丰收 天界 天界') -eq -1) '多一孔不匹配'

[decimal]$amount = 123
Assert-VoyageTest ([Soundings.Guide]::Money(' ', [ref]$amount) -and $amount -eq 0) '空金额按零计'
Assert-VoyageTest ([Soundings.Guide]::Money(' 99999999.999 ', [ref]$amount) -and $amount -eq 99999999.999d) '接受八位整数和三位小数'
foreach ($bad in '-1', '0.1234', '1,000', '100000000', '1e3', '20D') {
    Assert-VoyageTest (![Soundings.Guide]::Money($bad, [ref]$amount)) "拒绝金额 $bad"
}
$entry = [Soundings.Entry]::new()
$entry.Spent = [decimal[]]@(0.3d, 0, 15)
$entry.Got = [decimal[]]@(0.1d, 9, 15)
Assert-VoyageTest ($entry.Net(0) -eq -0.2d -and $entry.Net(1) -eq 9 -and $entry.Net(2) -eq 0) '各币种独立净额'

foreach ($main in 1..5) {
    $kind = [Soundings.Guide]::DamageTypes[$main]
    Assert-VoyageTest ([Soundings.Guide]::CheckMods("怪物免 疫·${kind}伤害", $main) -match '主伤类型') "命中主伤 $kind"
}
Assert-VoyageTest ([Soundings.Guide]::CheckMods('怪物不受元素伤害', 4) -match '主伤类型') '元素限制覆盖闪电'
foreach ($main in 0, 1, 5) {
    Assert-VoyageTest ([Soundings.Guide]::CheckMods('免疫元素伤害', $main) -match '发现免疫') "未确认或非元素主伤 $main"
}
Assert-VoyageTest ([Soundings.Guide]::CheckMods('无法偷取生命', 1) -match '续航') '续航风险'
Assert-VoyageTest ([Soundings.Guide]::CheckMods('怪物移速提高', 1) -match '仍需逐条确认') '未命中不能承诺安全'
Write-Output "航海数据回归　$script:checks 项通过"
