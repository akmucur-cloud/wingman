$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$utf8 = New-Object Text.UTF8Encoding $false
$dataDir = if ($env:WINGMAN_HOME) { $env:WINGMAN_HOME } else { Join-Path $env:USERPROFILE '.wingman' }
$settingsFile = Join-Path $dataDir 'settings.json'
$texts = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'lang.json'), $utf8) | ConvertFrom-Json
$languages = [ordered]@{ en = 'English'; ru = 'Русский'; tr = 'Türkçe'; zh = '中文' }
$script:state = $null
$script:task = $null
$script:proc = $null
$script:jobKey = ''
$script:provKey = ''
$script:nextRun = [DateTime]::MinValue
$script:full = $true
$script:mcpWorks = $null
$green = [Drawing.Color]::FromArgb(22, 130, 60)
$red = [Drawing.Color]::FromArgb(190, 40, 40)
$amber = [Drawing.Color]::FromArgb(170, 100, 0)
$blue = [Drawing.Color]::FromArgb(30, 90, 180)

function Get-Settings {
    $h = @{}
    if (Test-Path -LiteralPath $settingsFile) { ([IO.File]::ReadAllText($settingsFile, $utf8) | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $h[$_.Name] = $_.Value } }
    $h
}
function Set-Setting($name, $value) {
    $h = Get-Settings; $h[$name] = $value
    [void][IO.Directory]::CreateDirectory($dataDir)
    [IO.File]::WriteAllText($settingsFile, ($h | ConvertTo-Json -Depth 5), $utf8)
}
$script:lang = try { (Get-Settings).lang } catch { $null }
if ($script:lang -notin $languages.Keys) { $script:lang = [Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName }
if ($script:lang -notin $languages.Keys) { $script:lang = 'en' }
function Get-Text([string]$key) {
    $v = $texts.($script:lang).$key
    if ($null -eq $v) { return $key.Substring($key.IndexOf('.') + 1) }
    if ($args.Count) { $v -f $args } else { $v }
}
$nodeExe = Join-Path (Split-Path $PSScriptRoot) 'node\node.exe'
if (-not (Test-Path -LiteralPath $nodeExe)) { $nodeExe = 'node' }
function New-NodeProcess([string]$arguments) {
    $i = New-Object Diagnostics.ProcessStartInfo $nodeExe, ('"{0}" {1}' -f (Join-Path $PSScriptRoot 'status.mjs'), $arguments)
    $i.UseShellExecute = $false; $i.CreateNoWindow = $true; $i.RedirectStandardOutput = $true
    $i.StandardOutputEncoding = [Text.Encoding]::UTF8
    [Diagnostics.Process]::Start($i)
}
function New-ListControl($widths) {
    $l = New-Object Windows.Forms.ListView
    $l.View = 'Details'; $l.FullRowSelect = $true; $l.HideSelection = $false; $l.MultiSelect = $false; $l.Dock = 'Fill'; $l.ShowItemToolTips = $true
    $l.GetType().GetProperty('DoubleBuffered', [Reflection.BindingFlags]'Instance,NonPublic').SetValue($l, $true, $null)
    foreach ($w in $widths) { [void]$l.Columns.Add('', $w) }
    $l
}
function New-Group($control) {
    $g = New-Object Windows.Forms.GroupBox
    $g.Dock = 'Fill'; $g.Padding = New-Object Windows.Forms.Padding 8
    $g.Controls.Add($control); $g
}
function New-Button { $b = New-Object Windows.Forms.Button; $b.AutoSize = $true; $b }
function New-Dialog {
    $f = New-Object Windows.Forms.Form
    $f.Icon = $form.Icon; $f.StartPosition = 'CenterParent'; $f.Font = $form.Font; $f.FormBorderStyle = 'FixedDialog'
    $f.MaximizeBox = $false; $f.MinimizeBox = $false; $f.ShowInTaskbar = $false; $f.AutoSize = $true; $f.AutoSizeMode = 'GrowAndShrink'
    $f
}

$form = New-Object Windows.Forms.Form
$iconFile = Join-Path $PSScriptRoot 'logo.ico'
$form.Icon = New-Object Drawing.Icon $iconFile
$form.Text = 'Wingman'; $form.StartPosition = 'CenterScreen'
$form.Font = New-Object Drawing.Font 'Segoe UI', 9
$form.ClientSize = New-Object Drawing.Size 940, 720; $form.MinimumSize = New-Object Drawing.Size 860, 560
$table = New-Object Windows.Forms.TableLayoutPanel
$table.Dock = 'Fill'; $table.Padding = New-Object Windows.Forms.Padding 12; $table.ColumnCount = 1; $table.RowCount = 5
foreach ($r in @(@('AutoSize', 0), @('Percent', 42), @('Percent', 26), @('Percent', 32), @('AutoSize', 0))) { [void]$table.RowStyles.Add((New-Object Windows.Forms.RowStyle $r[0], $r[1])) }
[void]$table.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle 'Percent', 100))
$head = New-Object Windows.Forms.Label
$head.AutoSize = $true; $head.Font = New-Object Drawing.Font 'Segoe UI Semibold', 16
$info = New-Object Windows.Forms.Label
$info.AutoSize = $true; $info.Margin = New-Object Windows.Forms.Padding 3, 4, 3, 10
$logo = New-Object Windows.Forms.PictureBox
$logo.Size = New-Object Drawing.Size 64, 64; $logo.SizeMode = 'Zoom'; $logo.Image = (New-Object Drawing.Icon $iconFile, 64, 64).ToBitmap(); $logo.Margin = New-Object Windows.Forms.Padding 3, 6, 10, 3
$top = New-Object Windows.Forms.TableLayoutPanel
$top.AutoSize = $true; $top.Dock = 'Fill'; $top.ColumnCount = 2; $top.Margin = New-Object Windows.Forms.Padding 0
$top.Controls.Add($logo, 0, 0); $top.SetRowSpan($logo, 2); $top.Controls.Add($head, 1, 0); $top.Controls.Add($info, 1, 1)
$provList = New-ListControl @(45, 125, 170, 240, 290)
$jobList = New-ListControl @(125, 100, 125, 520)
$detail = New-Object Windows.Forms.TextBox
$detail.Multiline = $true; $detail.ReadOnly = $true; $detail.ScrollBars = 'Vertical'; $detail.Dock = 'Fill'; $detail.BackColor = [Drawing.SystemColors]::Window
$provGroup = New-Group $provList; $jobGroup = New-Group $jobList; $detailGroup = New-Group $detail
$bar = New-Object Windows.Forms.FlowLayoutPanel
$bar.AutoSize = $true; $bar.WrapContents = $false; $bar.Anchor = 'Left'; $bar.Margin = New-Object Windows.Forms.Padding 0
$refresh = New-Button; $foldersButton = New-Button; $keysButton = New-Button; $open = New-Button
$foldersButton.Enabled = $false; $keysButton.Enabled = $false; $open.Enabled = $false
$langBox = New-Object Windows.Forms.ComboBox
$langBox.DropDownStyle = 'DropDownList'; $langBox.Width = 95; $langBox.Margin = New-Object Windows.Forms.Padding 3, 5, 3, 3; $langBox.AccessibleName = 'Language'
[void]$langBox.Items.AddRange(@($languages.Values)); $langBox.SelectedItem = $languages[$script:lang]
$bar.Controls.AddRange(@($refresh, $foldersButton, $keysButton, $open, $langBox))
$brand = New-Object Windows.Forms.PictureBox
$brand.Image = [Drawing.Image]::FromStream((New-Object IO.MemoryStream (,[IO.File]::ReadAllBytes((Join-Path $PSScriptRoot 'akmucurdev.png'))))); $brand.SizeMode = 'AutoSize'; $brand.Anchor = 'Right'; $brand.AccessibleName = 'akmucurdev'
$bottom = New-Object Windows.Forms.TableLayoutPanel
$bottom.AutoSize = $true; $bottom.Dock = 'Fill'; $bottom.ColumnCount = 2; $bottom.Margin = New-Object Windows.Forms.Padding 0
[void]$bottom.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle 'Percent', 100)); [void]$bottom.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle 'AutoSize'))
$bottom.Controls.Add($bar, 0, 0); $bottom.Controls.Add($brand, 1, 0)
foreach ($c in $top, $provGroup, $jobGroup, $detailGroup, $bottom) { $table.Controls.Add($c) }
$form.Controls.Add($table)

function Format-Time($iso, $format) { ([DateTime]$iso).ToLocalTime().ToString($format) }

function Set-Texts {
    $provGroup.Text = Get-Text 'models'; $jobGroup.Text = Get-Text 'jobs'; $detailGroup.Text = Get-Text 'job'
    $n = 0; foreach ($k in 'order', 'provider', 'state', 'model', 'lastResult') { $provList.Columns[$n++].Text = Get-Text $k }
    $n = 0; foreach ($k in 'time', 'state', 'model', 'request') { $jobList.Columns[$n++].Text = Get-Text $k }
    $refresh.Text = Get-Text 'refresh'; $foldersButton.Text = Get-Text 'foldersButton'; $keysButton.Text = Get-Text 'keysButton'; $open.Text = Get-Text 'openButton'
    if ($script:state) { $script:jobKey = ''; $script:provKey = ''; Update-View $script:state } else { $head.Text = Get-Text 'headChecking' }
    if (-not $jobList.SelectedItems.Count) { $detail.Text = Get-Text 'pickJob' }
}

function Update-View($s) {
    $script:state = $s; $keysButton.Enabled = $true; $foldersButton.Enabled = $true
    if ($null -ne $s.mcpWorks) { $script:mcpWorks = $s.mcpWorks }
    $running = @($s.jobs | Where-Object { $_.status -in 'running', 'queued' })
    $ready = @($s.providers | Where-Object { $_.state -eq 'ready' })
    if (-not $s.hook) { $head.Text = Get-Text 'headNoHook'; $head.ForeColor = $red }
    elseif ($running.Count) { $head.Text = Get-Text 'headRunning' $running[0].provider; $head.ForeColor = $blue }
    elseif (-not @($s.roots).Count) { $head.Text = Get-Text 'headNoRoots'; $head.ForeColor = $amber }
    elseif (-not $ready.Count) { $head.Text = Get-Text 'headNoModel'; $head.ForeColor = $red }
    else { $head.Text = Get-Text 'headActive'; $head.ForeColor = $green }
    if ($script:wiz) { Update-Wizard }
    $mcp = Get-Text $(if (-not $s.mcp) { 'mcpNone' } elseif ($script:mcpWorks) { 'mcpWorks' } elseif ($null -eq $script:mcpWorks) { 'mcpKnown' } else { 'mcpSilent' })
    $notify = Get-Text $(if ($s.notify) { 'mcpKnown' } else { 'mcpNone' })
    $last = Get-Text 'never'
    if ($s.lastHook) {
        $parts = $s.lastHook -split ' ', 3
        $what = if ($parts[1] -in 'started', 'exists') { Get-Text "hook.$($parts[1])" } else { $parts[1..2] -join ' ' }
        $last = "$(Format-Time $parts[0] 'dd.MM.yyyy HH:mm') - $what"
    }
    $roots = if (@($s.roots).Count) { $s.roots -join ', ' } else { Get-Text 'none' }
    $back = if (-not $s.autoContinue) { Get-Text 'backOff' } elseif ($s.resetsAt) { (Get-Text 'backAt') -f (Format-Time $s.resetsAt 'dd.MM.yyyy HH:mm') } else { Get-Text 'backOn' }
    $info.Text = "$(Get-Text 'mcp'): $mcp   |   $(Get-Text 'notify'): $notify   |   $(Get-Text 'readyModels'): $($ready.Count)/$(@($s.providers).Count)`r`n$(Get-Text 'lastHook'): $last`r`n$(Get-Text 'back'): $back`r`n$(Get-Text 'roots'): $roots"

    $key = $s.providers | ConvertTo-Json -Compress
    if ($key -ne $script:provKey) {
        $script:provKey = $key
        $provList.BeginUpdate(); $provList.Items.Clear(); $n = 0
        foreach ($p in $s.providers) {
            $n++
            $state = if ($p.until) { Get-Text 'state.cooldown' (Format-Time $p.until 'HH:mm') } else { Get-Text "state.$($p.state)" }
            $result = if ($p.last -eq 'ok') { Get-Text 'ok' } else { $p.last }
            $model = if ($p.model) { $p.model } else { Get-Text 'default' }
            $i = [Windows.Forms.ListViewItem]::new([string[]]@("$n", $p.name, $state, $model, $result))
            $i.ToolTipText = $result; $i.UseItemStyleForSubItems = $false
            $i.SubItems[2].ForeColor = if ($p.state -eq 'ready') { $green } elseif ($p.state -eq 'cooldown') { $amber } else { $red }
            if ($p.last -and $p.last -ne 'ok') { $i.SubItems[4].ForeColor = $red }
            [void]$provList.Items.Add($i)
        }
        $provList.EndUpdate()
    }

    $key = 'x' + (($s.jobs | ForEach-Object { "$($_.id)$($_.status)$($_.provider)$($_.created)" }) -join '|')
    if ($key -ne $script:jobKey) {
        $script:jobKey = $key
        $selected = if ($jobList.SelectedItems.Count) { $jobList.SelectedItems[0].Tag }
        $jobList.BeginUpdate(); $jobList.Items.Clear()
        foreach ($j in $s.jobs) {
            $i = [Windows.Forms.ListViewItem]::new([string[]]@((Format-Time $j.created 'dd.MM.yyyy HH:mm'), (Get-Text "job.$($j.status)"), $j.provider, $j.prompt))
            $i.Tag = $j.id; $i.ToolTipText = $j.prompt
            [void]$jobList.Items.Add($i)
            if ($j.id -eq $selected) { $i.Selected = $true }
        }
        $jobList.EndUpdate()
    }
}

function Show-Job($id, [switch]$live) {
    $p = New-NodeProcess "job $id$(if ($live) { ' live' })"
    $j = $p.StandardOutput.ReadToEnd() | ConvertFrom-Json
    if ($null -eq $j.changes) { $j.changes = $script:lastChanges } else { $script:lastChanges = $j.changes }
    $lines = @("$(Get-Text 'folder'): $($j.cwd)", $(if ($j.inPlace) { Get-Text 'live.project' } else { "$(Get-Text 'copy'): $($j.work)" }), $(if ($j.backup) { "$(Get-Text 'backup'): $($j.backup)" }), $(if ($j.conversationCmd) { "Antigravity: $($j.conversationCmd)" }), '', (Get-Text 'changed')) | Where-Object { $null -ne $_ }
    if (@($j.changes).Count) { foreach ($c in $j.changes) { $lines += "  $($c.file) ($(Get-Text "change.$($c.change)"))$(if ($c.conflict) { " - $(Get-Text 'conflict')" })$(if ($c.inPlace -and -not $j.inPlace) { " - $(Get-Text 'live.project')" })" } }
    else { $lines += "  $(Get-Text 'none')"; if ($j.status -eq 'done') { $lines += "  $(Get-Text 'noChange')" } }
    if ($j.session) { $lines += '', "$(Get-Text 'back'): $(Get-Text $(if ($j.notified) { 'backDone' } else { 'backWait' }))" }
    $lines += '', (Get-Text 'tried')
    foreach ($a in $j.attempts) { $lines += "  $($a.provider): $(if ($a.ok) { Get-Text 'ok' } elseif ($a.error -eq 'cooldown') { Get-Text 'cooldown' } else { $a.error -replace '\s+', ' ' })" }
    if ($j.error) { $lines += '', "$(Get-Text 'error'): $($j.error)" }
    if ($j.status -in 'running', 'queued' -and $j.liveLog) { $lines += '', (Get-Text 'live.stream'), ($j.liveLog -replace "`r?`n", "`r`n") }
    elseif ($j.output) { $lines += '', (Get-Text 'answer'), ($j.output -replace "`r?`n", "`r`n") }
    elseif ($j.liveLog) { $lines += '', (Get-Text 'live.stream'), ($j.liveLog -replace "`r?`n", "`r`n") }
    $text = $lines -join "`r`n"
    if ($detail.Text -ne $text) {
        $detail.Text = $text
        if ($live -and $j.status -in 'running', 'queued') { $detail.SelectionStart = $text.Length; $detail.ScrollToCaret() }
    }
    $script:selectedJobRunning = ($j.status -in 'running', 'queued')
    $open.Tag = $j.work; $open.Enabled = Test-Path -LiteralPath $j.work
}

function New-KeyForm {
    $f = New-Dialog; $f.Text = Get-Text 'keysTitle'
    $t = New-Object Windows.Forms.TableLayoutPanel
    $t.AutoSize = $true; $t.ColumnCount = 5; $t.Padding = New-Object Windows.Forms.Padding 12
    $note = New-Object Windows.Forms.Label
    $note.AutoSize = $true; $note.MaximumSize = New-Object Drawing.Size 720, 0; $note.Margin = New-Object Windows.Forms.Padding 3, 0, 3, 10
    $note.Text = Get-Text 'keysNote'
    $t.Controls.Add($note, 0, 0); $t.SetColumnSpan($note, 5)
    $rows = @{}; $n = 1
    foreach ($k in $script:state.keys) {
        $name = New-Object Windows.Forms.Label; $name.AutoSize = $true; $name.Anchor = 'Left'
        $name.Text = if ($k.secret) { $k.providers -join ', ' } else { "$($k.providers[0]) - Account ID" }
        $box = New-Object Windows.Forms.TextBox; $box.Width = 260; $box.UseSystemPasswordChar = $k.secret; $box.Anchor = 'Left'; $box.AccessibleName = $k.env
        $link = New-Object Windows.Forms.LinkLabel; $link.AutoSize = $true; $link.Anchor = 'Left'; $link.Tag = $k.url
        $link.Text = if ($k.secret -and $k.url) { Get-Text 'getKey' } else { '' }
        $link.Add_LinkClicked({ Start-Process $this.Tag })
        $delete = New-Button; $delete.Text = Get-Text 'delete'; $delete.Enabled = $k.set; $delete.Tag = $k.env
        $status = New-Object Windows.Forms.Label; $status.AutoSize = $true; $status.MinimumSize = New-Object Drawing.Size 190, 0; $status.Anchor = 'Left'
        $status.Text = if (-not $k.set) { Get-Text 'none' } elseif ($k.check) { "$(Get-Text 'stored'), $(Get-Text "check.$($k.check)")" } else { Get-Text 'stored' }
        $delete.Add_Click({
            if ([Windows.Forms.MessageBox]::Show((Get-Text 'deleteAsk' $this.Tag), (Get-Text 'keysTitle'), 'YesNo', 'Question') -ne 'Yes') { return }
            [Environment]::SetEnvironmentVariable($this.Tag, $null, 'User'); [Environment]::SetEnvironmentVariable($this.Tag, $null, 'Process')
            $r = $script:keyRows[$this.Tag]
            $this.Enabled = $false; $r.Status.Text = Get-Text 'deleted'; $r.Status.ForeColor = [Drawing.SystemColors]::ControlText; $r.Set = $false
        })
        $t.Controls.Add($name, 0, $n); $t.Controls.Add($box, 1, $n); $t.Controls.Add($link, 2, $n); $t.Controls.Add($delete, 3, $n); $t.Controls.Add($status, 4, $n)
        $rows[$k.env] = @{ Box = $box; Status = $status; Delete = $delete; Providers = $k.providers; Set = $k.set; Results = @() }
        $n++
    }
    $script:keyRows = $rows; $script:keyTests = @()
    $save = New-Button; $save.Text = Get-Text 'save'
    $close = New-Button; $close.Text = Get-Text 'close'; $close.DialogResult = 'Cancel'
    $buttons = New-Object Windows.Forms.FlowLayoutPanel; $buttons.AutoSize = $true; $buttons.Margin = New-Object Windows.Forms.Padding 0, 10, 0, 0
    $buttons.Controls.AddRange(@($save, $close)); $t.Controls.Add($buttons, 0, $n); $t.SetColumnSpan($buttons, 5)
    $f.Controls.Add($t); $f.AcceptButton = $save; $f.CancelButton = $close
    $script:keySave = $save
    $save.Add_Click({
        $test = @(); $rejected = $false
        foreach ($env in $script:keyRows.Keys) {
            $r = $script:keyRows[$env]; $value = $r.Box.Text.Trim()
            if (-not $value) { continue }
            if ($value -match '\s') { $r.Status.Text = Get-Text 'hasSpace'; $r.Status.ForeColor = $red; $rejected = $true; continue }
            [Environment]::SetEnvironmentVariable($env, $value, 'User'); [Environment]::SetEnvironmentVariable($env, $value, 'Process')
            $r.Box.Clear(); $r.Set = $true; $r.Delete.Enabled = $true; $test += $r.Providers
        }
        if (-not $test -and -not $rejected) { $test = @($script:keyRows.Values | Where-Object { $_.Set } | ForEach-Object { $_.Providers }) }
        $script:keyTests = @($test | Select-Object -Unique | ForEach-Object { @{ Name = $_; Proc = New-NodeProcess "test $_" } })
        foreach ($r in $script:keyRows.Values) { if ($r.Set -and ($r.Providers | Where-Object { $_ -in $test })) { $r.Results = @(); $r.Status.Text = Get-Text 'testing'; $r.Status.ForeColor = $blue } }
        if ($script:keyTests.Count) { $script:keySave.Enabled = $false; $script:keyTimer.Start() }
    })
    $script:keyTimer = New-Object Windows.Forms.Timer; $script:keyTimer.Interval = 200
    $script:keyTimer.Add_Tick({
        foreach ($x in @($script:keyTests | Where-Object { $_.Proc.HasExited })) {
            try { $res = $x.Proc.StandardOutput.ReadToEnd() | ConvertFrom-Json } catch { $res = $null }
            if (-not $res) { $res = [pscustomobject]@{ ok = $false; message = 'failed' } }
            $message = Get-Text "check.$($res.message)"
            foreach ($r in $script:keyRows.Values) { if ($r.Set -and $x.Name -in $r.Providers) {
                $r.Results += $res; $text = if ($r.Providers.Count -gt 1) { "$($x.Name): $message" } else { $message }
                $r.Status.Text = if ($r.Results.Count -gt 1) { "$($r.Status.Text)`r`n$text" } else { $text }
                $r.Status.ForeColor = if (@($r.Results | Where-Object { -not $_.ok }).Count) { $red } else { $green }
            } }
            $x.Proc.Dispose(); $script:keyTests = @($script:keyTests | Where-Object { $_.Name -ne $x.Name })
        }
        if (-not $script:keyTests.Count) { $script:keyTimer.Stop(); $script:keySave.Enabled = $true; $script:nextRun = [DateTime]::MinValue }
    })
    $f.Add_FormClosed({ $script:keyTimer.Stop(); $script:nextRun = [DateTime]::MinValue })
    $f
}

function Save-Folders { Set-Setting 'roots' ([string[]]@($script:folderList.Items)); $script:nextRun = [DateTime]::MinValue }
function New-FolderForm {
    $f = New-Dialog; $f.Text = Get-Text 'foldersTitle'
    $t = New-Object Windows.Forms.TableLayoutPanel
    $t.AutoSize = $true; $t.ColumnCount = 1; $t.Padding = New-Object Windows.Forms.Padding 12
    $note = New-Object Windows.Forms.Label
    $note.AutoSize = $true; $note.MaximumSize = New-Object Drawing.Size 600, 0; $note.Margin = New-Object Windows.Forms.Padding 3, 0, 3, 10
    $note.Text = Get-Text 'foldersNote'
    $script:folderList = New-Object Windows.Forms.ListBox
    $script:folderList.Size = New-Object Drawing.Size 600, 130; $script:folderList.HorizontalScrollbar = $true
    foreach ($r in $script:state.roots) { [void]$script:folderList.Items.Add($r) }
    $add = New-Button; $add.Text = Get-Text 'add'
    $remove = New-Button; $remove.Text = Get-Text 'remove'
    $close = New-Button; $close.Text = Get-Text 'close'; $close.DialogResult = 'Cancel'
    $add.Add_Click({
        $d = New-Object Windows.Forms.FolderBrowserDialog
        if ($d.ShowDialog() -eq 'OK' -and $d.SelectedPath -notin $script:folderList.Items) { [void]$script:folderList.Items.Add($d.SelectedPath); Save-Folders }
        $d.Dispose()
    })
    $remove.Add_Click({ if ($script:folderList.SelectedIndex -ge 0) { $script:folderList.Items.RemoveAt($script:folderList.SelectedIndex); Save-Folders } })
    $buttons = New-Object Windows.Forms.FlowLayoutPanel; $buttons.AutoSize = $true; $buttons.Margin = New-Object Windows.Forms.Padding 0, 10, 0, 0
    $buttons.Controls.AddRange(@($add, $remove, $close))
    foreach ($c in $note, $script:folderList, $buttons) { $t.Controls.Add($c) }
    $f.Controls.Add($t); $f.CancelButton = $close
    $f
}

$script:wiz = $null
$script:wizDone = $false
function New-WizardLabel($width = 540) { $l = New-Object Windows.Forms.Label; $l.AutoSize = $true; $l.MaximumSize = New-Object Drawing.Size $width, 0; $l.Margin = New-Object Windows.Forms.Padding 3, 0, 3, 12; $l }
function New-WizardPage($controls) {
    $p = New-Object Windows.Forms.FlowLayoutPanel; $p.FlowDirection = 'TopDown'; $p.WrapContents = $false; $p.Dock = 'Fill'; $p.Visible = $false
    foreach ($c in $controls) { $p.Controls.Add($c) }
    $p
}
function Show-WizardPage([int]$n) {
    $w = $script:wiz; $w.Page = $n
    for ($i = 0; $i -lt 4; $i++) { $w.Pages[$i].Visible = $i -eq $n }
    $script:nextRun = [DateTime]::MinValue
    Update-Wizard
}
function Update-Wizard {
    $w = $script:wiz; $s = $script:state; $n = $w.Page
    $ready = @($s.providers | Where-Object { $_.state -eq 'ready' }).Count
    $w.Form.Text = Get-Text 'wiz.title'
    $w.Step.Text = if ($n -lt 3) { Get-Text 'wiz.step' ($n + 1) } else { '' }
    $w.Title.ForeColor = [Drawing.SystemColors]::ControlText
    if ($n -lt 3) { $w.Title.Text = Get-Text ('wiz.langTitle', 'wiz.folderTitle', 'wiz.keyTitle')[$n] } else { $w.Title.Text = $head.Text; $w.Title.ForeColor = $head.ForeColor }
    $w.FolderText.Text = Get-Text 'wiz.folderText'; $w.Choose.Text = Get-Text 'wiz.choose'; $w.Privacy.Text = Get-Text 'wiz.privacy'
    $w.Folder.Text = if (@($s.roots).Count) { @($s.roots) -join "`r`n" } else { Get-Text 'none' }
    $w.KeyText.Text = Get-Text 'wiz.keyText'; $w.Key1.Text = Get-Text 'wiz.key1'; $w.OpenPage.Text = Get-Text 'wiz.openPage'; $w.Key2.Text = Get-Text 'wiz.key2'; $w.Key3.Text = Get-Text 'wiz.key3'; $w.Test.Text = Get-Text 'save'
    if (-not $w.Tested) { $w.Status.ForeColor = $green; $w.Status.Text = if ($w.Key.set) { Get-Text 'stored' } elseif ($ready) { Get-Text 'wiz.ready' $ready } else { '' } }
    $w.Done.Text = @($(if (-not $s.claude) { Get-Text 'wiz.noClaude' }); $(if (-not $ready) { Get-Text 'wiz.noModel' }); Get-Text 'wiz.doneText') -join "`r`n`r`n"
    $w.Back.Text = Get-Text 'wiz.back'; $w.Back.Enabled = $n -gt 0 -and -not $w.Proc
    $w.Next.Text = Get-Text $(if ($n -eq 3) { 'wiz.finish' } elseif ($n -eq 2 -and -not $ready) { 'wiz.skip' } else { 'wiz.next' })
    $w.Next.Enabled = -not $w.Proc -and ($n -ne 1 -or @($s.roots).Count)
}
function New-WizardForm {
    $f = New-Dialog; $f.AutoSize = $false; $f.ClientSize = New-Object Drawing.Size 620, 440
    $w = @{ Form = $f; Page = 0; Tested = $false; Proc = $null; Had = $false }
    $w.Key = @($script:state.keys | Where-Object { $_.recommended })[0]
    $w.Step = New-WizardLabel; $w.Step.Margin = New-Object Windows.Forms.Padding 3, 6, 3, 0; $w.Step.ForeColor = [Drawing.SystemColors]::GrayText
    $w.Title = New-WizardLabel 500; $w.Title.Font = $head.Font
    $pic = New-Object Windows.Forms.PictureBox; $pic.Size = $logo.Size; $pic.SizeMode = 'Zoom'; $pic.Image = $logo.Image; $pic.Margin = $logo.Margin
    $h = New-Object Windows.Forms.TableLayoutPanel; $h.ColumnCount = 2; $h.Dock = 'Fill'; $h.AutoSize = $true
    $h.Controls.Add($pic, 0, 0); $h.SetRowSpan($pic, 2); $h.Controls.Add($w.Step, 1, 0); $h.Controls.Add($w.Title, 1, 1)
    $radios = foreach ($k in $languages.Keys) {
        $r = New-Object Windows.Forms.RadioButton; $r.Text = $languages[$k]; $r.AutoSize = $true; $r.Font = New-Object Drawing.Font 'Segoe UI', 12; $r.Margin = New-Object Windows.Forms.Padding 6, 4, 3, 4
        $r.Checked = $k -eq $script:lang; $r.Add_CheckedChanged({ if ($this.Checked) { $langBox.SelectedItem = $this.Text; Update-Wizard } }); $r
    }
    $w.FolderText = New-WizardLabel; $w.Choose = New-Button; $w.Folder = New-WizardLabel; $w.Folder.Font = New-Object Drawing.Font 'Segoe UI Semibold', 10; $w.Folder.Margin = New-Object Windows.Forms.Padding 3, 10, 3, 14; $w.Privacy = New-WizardLabel; $w.Privacy.ForeColor = $amber
    $w.Choose.Add_Click({
        $d = New-Object Windows.Forms.FolderBrowserDialog
        if ($d.ShowDialog() -eq 'OK') { Set-Setting 'roots' ([string[]]@($d.SelectedPath)); $script:state.roots = @($d.SelectedPath); $script:nextRun = [DateTime]::MinValue; Update-Wizard }
        $d.Dispose()
    })
    $w.KeyText = New-WizardLabel; $w.Key1 = New-WizardLabel; $w.Key1.Margin = New-Object Windows.Forms.Padding 3, 0, 3, 3; $w.OpenPage = New-Button; $w.Key2 = New-WizardLabel; $w.Key2.Margin = New-Object Windows.Forms.Padding 3, 10, 3, 8; $w.Key3 = New-WizardLabel; $w.Key3.Margin = $w.Key1.Margin
    $w.Box = New-Object Windows.Forms.TextBox; $w.Box.Width = 340; $w.Box.UseSystemPasswordChar = $true; $w.Box.Margin = New-Object Windows.Forms.Padding 3, 5, 3, 3; $w.Box.AccessibleName = 'API key'
    $w.Test = New-Button; $w.Status = New-WizardLabel; $w.Status.Margin = New-Object Windows.Forms.Padding 3, 6, 3, 3
    $row = New-Object Windows.Forms.FlowLayoutPanel; $row.AutoSize = $true; $row.WrapContents = $false; $row.Margin = New-Object Windows.Forms.Padding 0; $row.Controls.AddRange(@($w.Box, $w.Test))
    $w.OpenPage.Add_Click({ Start-Process $script:wiz.Key.url })
    $w.Test.Add_Click({
        $w = $script:wiz; $value = $w.Box.Text.Trim(); $w.Tested = $true
        if (-not $value -and -not $w.Key.set) { return }
        if ($value -match '\s') { $w.Status.Text = Get-Text 'hasSpace'; $w.Status.ForeColor = $red; return }
        $w.Had = $w.Key.set
        if ($value) { [Environment]::SetEnvironmentVariable($w.Key.env, $value, 'User'); [Environment]::SetEnvironmentVariable($w.Key.env, $value, 'Process') }
        $w.Status.Text = Get-Text 'testing'; $w.Status.ForeColor = $blue; $w.Test.Enabled = $false
        $w.Proc = New-NodeProcess "test $($w.Key.recommended)"; $script:wizTimer.Start(); Update-Wizard
    })
    $script:wizTimer = New-Object Windows.Forms.Timer; $script:wizTimer.Interval = 200
    $script:wizTimer.Add_Tick({
        $w = $script:wiz; if (-not $w.Proc.HasExited) { return }
        $script:wizTimer.Stop()
        try { $res = $w.Proc.StandardOutput.ReadToEnd() | ConvertFrom-Json } catch { $res = $null }
        if (-not $res) { $res = [pscustomobject]@{ ok = $false; message = 'failed' } }
        $w.Proc.Dispose(); $w.Proc = $null; $w.Test.Enabled = $true
        if ($res.message -eq 'invalid' -and -not $w.Had) { [Environment]::SetEnvironmentVariable($w.Key.env, $null, 'User'); [Environment]::SetEnvironmentVariable($w.Key.env, $null, 'Process') } else { $w.Key.set = $true; $w.Box.Clear() }
        $w.Status.Text = Get-Text "check.$($res.message)"; $w.Status.ForeColor = if ($res.ok) { $green } else { $red }
        $script:nextRun = [DateTime]::MinValue; Update-Wizard
    })
    $w.Done = New-WizardLabel
    $w.Pages = @((New-WizardPage $radios), (New-WizardPage @($w.FolderText, $w.Choose, $w.Folder, $w.Privacy)), (New-WizardPage @($w.KeyText, $w.Key1, $w.OpenPage, $w.Key2, $w.Key3, $row, $w.Status)), (New-WizardPage @($w.Done)))
    $body = New-Object Windows.Forms.Panel; $body.Dock = 'Fill'; $body.Padding = New-Object Windows.Forms.Padding 76, 4, 0, 0; $body.Controls.AddRange($w.Pages)
    $w.Next = New-Button; $w.Back = New-Button
    $foot = New-Object Windows.Forms.FlowLayoutPanel; $foot.AutoSize = $true; $foot.Dock = 'Fill'; $foot.FlowDirection = 'RightToLeft'; $foot.Controls.AddRange(@($w.Next, $w.Back))
    $w.Next.Add_Click({
        if ($script:wiz.Page -lt 3) { Show-WizardPage ($script:wiz.Page + 1); return }
        Set-Setting 'setup' $true; $script:wiz.Form.Close()
    })
    $w.Back.Add_Click({ Show-WizardPage ($script:wiz.Page - 1) })
    $t = New-Object Windows.Forms.TableLayoutPanel; $t.Dock = 'Fill'; $t.Padding = New-Object Windows.Forms.Padding 14; $t.ColumnCount = 1; $t.RowCount = 3
    foreach ($r in @(@('AutoSize', 0), @('Percent', 100), @('AutoSize', 0))) { [void]$t.RowStyles.Add((New-Object Windows.Forms.RowStyle $r[0], $r[1])) }
    foreach ($c in $h, $body, $foot) { $t.Controls.Add($c) }
    $f.Controls.Add($t)
    $f.Add_FormClosed({ $script:wizTimer.Stop(); $script:wiz = $null })
    $script:wiz = $w
    Show-WizardPage 0
    $f
}
function Start-Wizard {
    $script:wizDone = $true
    try { $done = (Get-Settings).setup } catch { $done = $true }
    if ($done -or @($script:state.roots).Count) { return }
    $k = New-WizardForm; [void]$k.ShowDialog($form); $k.Dispose()
}

$keysButton.Add_Click({ $k = New-KeyForm; [void]$k.ShowDialog($form); $k.Dispose() })
$foldersButton.Add_Click({ $k = New-FolderForm; [void]$k.ShowDialog($form); $k.Dispose() })
$langBox.Add_SelectedIndexChanged({
    $script:lang = @($languages.Keys)[$langBox.SelectedIndex]
    Set-Texts
    if ($jobList.SelectedItems.Count) { try { Show-Job $jobList.SelectedItems[0].Tag } catch {} }
    try { Set-Setting 'lang' $script:lang } catch { $info.Text = "$_" }
})
$jobList.Add_SelectedIndexChanged({ if ($jobList.SelectedItems.Count) { try { Show-Job $jobList.SelectedItems[0].Tag } catch { $detail.Text = "$(Get-Text 'unreadable'): $_" } } })
$open.Add_Click({ Start-Process explorer.exe ('"{0}"' -f $open.Tag) })
$refresh.Add_Click({ $script:full = $true; $script:nextRun = [DateTime]::MinValue })
$timer = New-Object Windows.Forms.Timer
$timer.Interval = 250
$timer.Add_Tick({
    try {
        if ($script:task) {
            if (-not $script:task.IsCompleted) { return }
            $text = $script:task.Result; $script:task = $null; $script:proc.Dispose()
            $script:nextRun = [DateTime]::Now.AddSeconds(5)
            if (-not $text) { throw 'status.mjs' }
            Update-View ($text | ConvertFrom-Json)
            if ($script:selectedJobRunning -and $jobList.SelectedItems.Count) { try { Show-Job $jobList.SelectedItems[0].Tag -live } catch {} }
            if (-not $script:wizDone) { Start-Wizard }
        } elseif ([DateTime]::Now -ge $script:nextRun) {
            $script:proc = New-NodeProcess $(if ($script:full) { 'full' } else { 'quick' })
            $script:full = $false
            $script:task = $script:proc.StandardOutput.ReadToEndAsync()
        }
    } catch { $head.Text = Get-Text 'headError'; $head.ForeColor = $red; $info.Text = "$_"; $script:nextRun = [DateTime]::Now.AddSeconds(5) }
})
function Start-ProviderServices {
    try { [void](New-NodeProcess 'services') } catch {}
}
Set-Texts
$form.Add_Shown({ Start-ProviderServices; $timer.Start() })
$form.Add_FormClosed({ $timer.Stop() })
[Windows.Forms.Application]::Run($form)
