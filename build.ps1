# Builds data.js for index.html from the atlas CSV files. Run: .\build.ps1
# Keep this file ASCII-only: Windows PowerShell 5.1 misreads UTF-8 without BOM.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$inv = [Globalization.CultureInfo]::InvariantCulture

$grades = @{}
Import-Csv "$root\data\atlas4_squares.csv" -Encoding UTF8 | ForEach-Object {
  $grades[$_.square_id] = @([double]::Parse($_.breeding_evidence_sum, $inv), [int]$_.research_grade_category)
}

$pos = @{}; $squares = New-Object Collections.ArrayList
$societies = New-Object Collections.ArrayList
foreach ($s in Import-Csv "$root\data\squares.csv" -Encoding UTF8) {
  $si = $societies.IndexOf($s.society_name)
  if ($si -lt 0) { $si = $societies.Add($s.society_name) }
  $g = $grades[$s.square_id]; if (-not $g) { $g = @(0, 0) }
  $pos[$s.square_id] = $squares.Count
  [void]$squares.Add(@([int]$s.n, [int]$s.e, $s.name, $s.municipality, $si, $g[0], $g[1]))
}

# One string per taxon, one character per square: '.' = no row, otherwise a letter for the index.
$indices = @(10,20,30,40,50,60,61,62,63,64,65,66,70,71,72,73,74,75,80,81,82)
$letter = @{}; for ($i = 0; $i -lt $indices.Count; $i++) { $letter["$($indices[$i])"] = [char](97 + $i) }
$cells = @{}; $rows = 0
foreach ($line in [IO.File]::ReadAllLines("$root\atlas4_breeding.csv")) {
  if (-not $line.StartsWith('4,')) { continue }
  $f = $line.Split(',')
  $row = $cells[$f[2]]
  if ($null -eq $row) { $row = ('.' * $squares.Count).ToCharArray(); $cells[$f[2]] = $row }
  if (-not $pos.ContainsKey($f[1]) -or -not $letter.ContainsKey($f[3])) { throw "Unknown square or index: $line" }
  $row[$pos[$f[1]]] = $letter[$f[3]]
  $rows++
}

$taxa = New-Object Collections.ArrayList; $sensitive = New-Object Collections.ArrayList
$used = 0
foreach ($t in Import-Csv "$root\data\taxa.csv" -Encoding UTF8) {
  if ($cells.ContainsKey($t.taxon_id)) {
    $used++
    [void]$taxa.Add([ordered]@{ id = $t.taxon_id; fi = $t.name_fi; sci = $t.scientific_name; sv = $t.name_sv; en = $t.name_en
      species = ($t.taxon_rank -eq 'species'); d = (-join $cells[$t.taxon_id]) })
  } elseif ($t.sensitive -eq '1') { [void]$sensitive.Add(@($t.name_fi, $t.scientific_name, $t.name_sv, $t.name_en)) }
}
if ($used -ne $cells.Count) { throw "Taxa without a name: $($cells.Count - $used)" }

# Border: YKJ metres -> km in the map's own coordinates (x = E - 3000, y = 7780 - N).
$geo = [IO.File]::ReadAllText("$root\data\fin_ykj.geojson") | ConvertFrom-Json
$path = New-Object Text.StringBuilder
foreach ($feat in $geo.features) {
  $polys = $feat.geometry.coordinates
  if ($feat.geometry.type -eq 'Polygon') { $polys = , $polys }
  foreach ($poly in $polys) { foreach ($ring in $poly) {
    $c = 'M'
    foreach ($p in $ring) {
      [void]$path.Append($c + ($p[0] / 1000 - 3000).ToString('0.#', $inv) + ' ' + (7780 - $p[1] / 1000).ToString('0.#', $inv)); $c = 'L'
    }
    [void]$path.Append('Z')
  } }
}

$out = [ordered]@{ indices = $indices; societies = $societies; squares = $squares; taxa = $taxa; sensitive = $sensitive; border = $path.ToString() }
$json = $out | ConvertTo-Json -Depth 5 -Compress
[IO.File]::WriteAllText("$root\data.js", "window.ATLAS=$json;", (New-Object Text.UTF8Encoding $false))
"data.js: $rows rows, $($taxa.Count) taxa, $($squares.Count) squares, $($sensitive.Count) sensitive taxa, $([math]::Round($json.Length/1MB,2)) MB"
