import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { NotificationSettings } from './types.ts';

export type MediaKind = 'image' | 'video' | 'file';

export interface QqSendRequest {
  settings: NotificationSettings;
  message?: string;
  filePaths?: string[];
  title?: string;
  overrideTargetName?: string;
  mockCapture?: (payload: Record<string, unknown>) => void;
}

export interface QqSendResult {
  ok: boolean;
  channel: NotificationSettings['channel'];
  target: string;
  sentText: boolean;
  sentFiles: string[];
  reason?: string;
  details?: string;
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']);
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.avi', '.mkv', '.webm']);

export function classifyMediaKind(filePath: string): MediaKind {
  const ext = path.extname(filePath || '').toLowerCase();
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (VIDEO_EXTS.has(ext)) return 'video';
  return 'file';
}

// Async mutex ensuring desktop clipboard & window-focus automation never race
let sendQueueTail: Promise<unknown> = Promise.resolve();

function withSendMutex<T>(fn: () => Promise<T>): Promise<T> {
  const next = sendQueueTail.then(fn, fn);
  sendQueueTail = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function escapePsSingleQuoted(val: string): string {
  return val.replace(/'/g, "''");
}

export function buildQqUiaPrelude(includeDesktopInput = false): string {
  const desktopInput = includeDesktopInput ? `
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
` : '';

  return String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
[StructLayout(LayoutKind.Sequential)]
public struct QqRect {
  public int Left, Top, Right, Bottom;
}

public static class QqWin32 {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out QqRect lpRect);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out QqRect pvAttribute, int cbAttribute);
  public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr childAfter, string className, string title);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr parent, EnumWindowsProc callback, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hwnd, StringBuilder className, int maxCount);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr hwnd, uint msg, UIntPtr wParam, IntPtr lParam, uint flags, uint timeout, out UIntPtr result);
  [DllImport("oleacc.dll")] public static extern int AccessibleObjectFromWindow(IntPtr hwnd, uint objectId, ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object accessible);
${desktopInput}
  private static void WakeWindow(IntPtr hwnd) {
    try {
      UIntPtr result;
      // WM_GETOBJECT, OBJID_CLIENT, SMTO_ABORTIFHUNG. Skip the COM call if the window is hung.
      if (SendMessageTimeout(hwnd, 0x003D, UIntPtr.Zero, new IntPtr(-4), 0x0002, 1000, out result) == IntPtr.Zero) return;
      Guid iid = new Guid("618736E0-3C3D-11CF-810C-00AA00389B71"); // IAccessible
      object accessible;
      AccessibleObjectFromWindow(hwnd, 0xFFFFFFFCu, ref iid, out accessible);
      if (accessible != null) {
        Type type = accessible.GetType();
        try { type.InvokeMember("accChildCount", BindingFlags.GetProperty, null, accessible, null); } catch {}
        try { type.InvokeMember("accName", BindingFlags.GetProperty, null, accessible, new object[] { 0 }); } catch {}
        Marshal.ReleaseComObject(accessible);
      }
    } catch {}
  }

  public static void WakeChromiumAccessibility(IntPtr topHwnd) {
    try {
      if (topHwnd == IntPtr.Zero) return;
      WakeWindow(topHwnd);
      IntPtr renderer = FindWindowEx(topHwnd, IntPtr.Zero, "Chrome_RenderWidgetWin_0", null);
      if (renderer != IntPtr.Zero) WakeWindow(renderer);
      EnumChildWindows(topHwnd, delegate(IntPtr child, IntPtr ignored) {
        try {
          if (child != renderer) {
            var name = new StringBuilder(256);
            GetClassName(child, name, name.Capacity);
            string className = name.ToString();
            if (className.Contains("Chrome_RenderWidgetHostHWND") || className.Contains("Chrome_RenderWidgetWin")) WakeWindow(child);
          }
        } catch {}
        return true;
      }, IntPtr.Zero);
    } catch {}
  }
}
'@
[void][QqWin32]::SetProcessDPIAware()
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,WindowsBase

function Get-QqDpiScale {
  param([IntPtr]$Hwnd)
  try {
    $dpi = [QqWin32]::GetDpiForWindow($Hwnd)
    if ($dpi -ge 96) { return ($dpi / 96.0) }
  } catch {}
  return 1.0
}

function Get-QqWindowBounds {
  param([IntPtr]$Hwnd)
  if ($Hwnd -eq [IntPtr]::Zero) { return }
  $rect = New-Object QqRect
  $hasVisibleBounds = $false
  try {
    # DWMWA_EXTENDED_FRAME_BOUNDS excludes the invisible resize border.
    $result = [QqWin32]::DwmGetWindowAttribute($Hwnd, 9, [ref]$rect, [Runtime.InteropServices.Marshal]::SizeOf($rect))
    $hasVisibleBounds = $result -eq 0 -and $rect.Right -gt $rect.Left -and $rect.Bottom -gt $rect.Top
  } catch {}
  if (-not $hasVisibleBounds -and -not [QqWin32]::GetWindowRect($Hwnd, [ref]$rect)) { return }
  [pscustomobject]@{
    Left = $rect.Left
    Top = $rect.Top
    Right = $rect.Right
    Bottom = $rect.Bottom
    Width = $rect.Right - $rect.Left
    Height = $rect.Bottom - $rect.Top
  }
}

function Get-QqDescendants {
  param([System.Windows.Automation.AutomationElement]$WinEl)
  $condition = [System.Windows.Automation.Condition]::TrueCondition
  $els = $null
  for ($attempt = 0; $attempt -lt 4; $attempt++) {
    if ($attempt -gt 0) { Start-Sleep -Milliseconds 250 }
    if ($null -eq $WinEl) { break }
    try {
      [QqWin32]::WakeChromiumAccessibility([IntPtr]$WinEl.Current.NativeWindowHandle)
      try { $null = $WinEl.Current.Name } catch {}
      foreach ($child in $WinEl.FindAll([System.Windows.Automation.TreeScope]::Children, $condition)) {
        try {
          $type = $child.Current.ControlType
          if ($type -eq [System.Windows.Automation.ControlType]::Document -or $type -eq [System.Windows.Automation.ControlType]::Pane) {
            $null = $child.Current.Name
          }
        } catch {}
      }
      $els = $WinEl.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)
    } catch { break }
    if ($null -ne $els -and $els.Count -gt 20) { break }
  }
  return ,$els
}

function Test-NameMatchesTarget {
  param([string]$Name, [string]$Target)
  if ([string]::IsNullOrWhiteSpace($Name) -or [string]::IsNullOrWhiteSpace($Target)) { return $false }
  if ($Name.IndexOf($Target, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { return $true }
  if ($Target -eq '我的手机') {
    if ($Name -match '我的\s*(?:(?:Android|iPhone|iPad|Harmony|鸿蒙)?\s*手机|iPhone|iPad)') { return $true }
  }
  return $false
}

function Get-QqRightHeaderState {
  param($Bounds, [double]$DpiScale, [string]$Target, $Descendants,
        [System.Windows.Automation.AutomationElement]$WinEl)
  if (-not $PSBoundParameters.ContainsKey('Descendants')) {
    $Descendants = Get-QqDescendants -WinEl $WinEl
  }
  $isPhoneTarget = $Target -eq '我的手机'
  $chromeNames = @('QQ', '最小化', '最大化', '还原', '关闭', '置顶', '更多', '聊天记录',
                   '语音通话', '视频通话', '发起群聊', '分享屏幕', '导入手机相册', '搜索', '窗口置顶', '设置')
  $hasOtherTitle = $false
  foreach ($el in $Descendants) {
    try {
      $current = $el.Current
      if ($current.IsOffscreen -or $current.ControlType -eq [System.Windows.Automation.ControlType]::Edit) { continue }
      $r = $current.BoundingRectangle
      if ($r.IsEmpty -or $r.Width -le 0 -or $r.Height -le 0) { continue }
      if ($r.Left -lt ($Bounds.Left + 270 * $DpiScale) -or $r.Top -lt $Bounds.Top -or
          $r.Top -gt ($Bounds.Top + 100 * $DpiScale)) { continue }
      $name = ([string]$current.Name).Trim()
      if ((Test-NameMatchesTarget -Name $name -Target $Target) -or ($isPhoneTarget -and $name -like '*导入手机相册*')) {
        return 'match'
      }
      if ($current.ControlType -eq [System.Windows.Automation.ControlType]::Text -and $name -ne '' -and
          $chromeNames -notcontains $name -and $name -notlike '*导入手机相册*' -and
          $r.Left -le ($Bounds.Left + 620 * $DpiScale) -and $r.Top -ge ($Bounds.Top + 32 * $DpiScale)) {
        $hasOtherTitle = $true
      }
    } catch {}
  }
  if ($hasOtherTitle) { return 'mismatch' }
  return 'unknown'
}

function Test-QqChatHeader {
  param($Descendants, $WinRect, [double]$DpiScale, [string]$TargetName)
  return (Get-QqRightHeaderState -Descendants $Descendants -Bounds $WinRect -DpiScale $DpiScale -Target $TargetName) -eq 'match'
}
`.trim();
}

export function buildQqDesktopPsScript(params: {
  targetName: string;
  sendKey: 'enter' | 'ctrl_enter';
  message?: string;
  filePaths: string[];
}): string {
  const targetB64 = Buffer.from(params.targetName, 'utf-8').toString('base64');
  const messageB64 = params.message ? Buffer.from(params.message, 'utf-8').toString('base64') : '';
  const filesArrayExpr = params.filePaths
    .map((f) => `'${escapePsSingleQuoted(path.resolve(f))}'`)
    .join(', ');

  return String.raw`
${buildQqUiaPrelude(true)}
Add-Type -AssemblyName System.Windows.Forms

function Focus-QqWindow {
  param([IntPtr]$Hwnd)
  [QqWin32]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
  [QqWin32]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  if ([QqWin32]::IsIconic($Hwnd)) {
    [void][QqWin32]::ShowWindowAsync($Hwnd, 9) # SW_RESTORE
  } else {
    [void][QqWin32]::ShowWindowAsync($Hwnd, 5) # SW_SHOW preserves maximized windows.
  }
  Start-Sleep -Milliseconds 120
  [void][QqWin32]::SetForegroundWindow($Hwnd)
  Start-Sleep -Milliseconds 300
}

function Assert-QqForeground {
  if ([QqWin32]::GetForegroundWindow() -ne $hwnd) {
    Write-Output 'QQ_TARGET_NOT_VERIFIED'
    exit 3
  }
}

function Invoke-PhysicalClick {
  param([int]$X, [int]$Y)
  if ($null -eq $bounds -or $X -lt $bounds.Left -or $X -ge $bounds.Right -or
      $Y -lt $bounds.Top -or $Y -ge $bounds.Bottom) {
    Write-Output 'QQ_TARGET_NOT_VERIFIED'
    exit 3
  }
  Assert-QqForeground
  [void][QqWin32]::SetCursorPos($X, $Y)
  Start-Sleep -Milliseconds 60
  Assert-QqForeground
  [QqWin32]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 30
  [QqWin32]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
}

function Invoke-QqPhoneTwoClickNav {
  $bounds = Get-QqWindowBounds -Hwnd $hwnd
  if ($null -eq $bounds) {
    Write-Output 'QQ_TARGET_NOT_VERIFIED'
    exit 3
  }

  $phoneX = $bounds.Left + [int]([Math]::Round($phoneIconDx * $dpiScale))
  $phoneY = $bounds.Bottom - [int]([Math]::Round($phoneIconDy * $dpiScale))
  foreach ($el in (Get-QqDescendants -WinEl $targetWin)) {
    try {
      $current = $el.Current
      if ($current.IsOffscreen -or $current.Name -notmatch '手机|设备|传文件|My\s*Phone') { continue }
      $r = $current.BoundingRectangle
      if ($r.IsEmpty -or $r.Width -le 0 -or $r.Height -le 0) { continue }
      $centerY = $r.Top + $r.Height / 2
      if ($r.Left -ge $bounds.Left -and $r.Right -le ($bounds.Left + 64 * $dpiScale) -and
          $centerY -gt ($bounds.Bottom - 105 * $dpiScale) -and $centerY -lt ($bounds.Bottom - 44 * $dpiScale)) {
        $phoneX = [int]($r.Left + $r.Width / 2)
        $phoneY = [int]$centerY
        break
      }
    } catch {}
  }
  Invoke-PhysicalClick -X $phoneX -Y $phoneY
  Start-Sleep -Milliseconds 420

  $popupX = $bounds.Left + [int]([Math]::Round($popupItemDx * $dpiScale))
  $popupY = $bounds.Bottom - [int]([Math]::Round($popupItemDy * $dpiScale))
  foreach ($el in (Get-QqDescendants -WinEl $targetWin)) {
    try {
      $current = $el.Current
      if ($current.IsOffscreen -or $current.ControlType -eq [System.Windows.Automation.ControlType]::Edit) { continue }
      if (-not (Test-NameMatchesTarget -Name $current.Name -Target $target)) { continue }
      $r = $current.BoundingRectangle
      if ($r.IsEmpty -or $r.Width -le 0 -or $r.Height -le 0) { continue }
      if ($r.Left -ge ($bounds.Left + 44 * $dpiScale) -and $r.Left -le ($bounds.Left + 340 * $dpiScale) -and
          $r.Top -ge ($bounds.Bottom - 200 * $dpiScale) -and $r.Bottom -le $bounds.Bottom) {
        $popupX = [int]($r.Left + $r.Width / 2)
        $popupY = [int]($r.Top + $r.Height / 2)
        break
      }
    } catch {}
  }
  Invoke-PhysicalClick -X $popupX -Y $popupY
  Start-Sleep -Milliseconds 450
}

function Invoke-QqVisibleSessionNav {
  foreach ($el in (Get-QqDescendants -WinEl $targetWin)) {
    try {
      $current = $el.Current
      if ($current.IsOffscreen -or $current.ControlType -eq [System.Windows.Automation.ControlType]::Edit) { continue }
      if (-not (Test-NameMatchesTarget -Name $current.Name -Target $target)) { continue }
      $r = $current.BoundingRectangle
      if ($r.IsEmpty -or $r.Width -le 0 -or $r.Height -le 0) { continue }
      if ($r.Left -ge ($bounds.Left + 48 * $dpiScale) -and $r.Left -lt ($bounds.Left + 340 * $dpiScale) -and
          $r.Top -gt ($bounds.Top + 65 * $dpiScale)) {
        $x = [int]($r.Left + [Math]::Min(55 * $dpiScale, $r.Width / 2))
        $y = [int]($r.Top + $r.Height / 2)
        Invoke-PhysicalClick -X $x -Y $y
        Start-Sleep -Milliseconds 450
        return
      }
    } catch {}
  }
}

function Invoke-QqClickSendButton {
  $sendX = $bounds.Right - [int]([Math]::Round($sendBtnDxFromRight * $dpiScale))
  $sendY = $bounds.Bottom - [int]([Math]::Round($sendBtnDyFromBottom * $dpiScale))
  foreach ($el in (Get-QqDescendants -WinEl $targetWin)) {
    try {
      $current = $el.Current
      if ($current.IsOffscreen -or $current.ControlType -ne [System.Windows.Automation.ControlType]::Button -or
          $current.Name -ne '发送') { continue }
      $r = $current.BoundingRectangle
      if ($r.IsEmpty -or $r.Width -le 0 -or $r.Height -le 0) { continue }
      if ($r.Left -ge ($bounds.Right - 180 * $dpiScale) -and $r.Top -ge ($bounds.Bottom - 80 * $dpiScale)) {
        $sendX = [int]($r.Left + $r.Width * 0.35)
        $sendY = [int]($r.Top + $r.Height * 0.5)
        break
      }
    } catch {}
  }
  Invoke-PhysicalClick -X $sendX -Y $sendY
}

# Window-relative logical pixels, calibrated from the visible NTQQ frame.
$phoneIconDx = 31
$phoneIconDy = 70
$popupItemDx = 133
$popupItemDy = 84
$inputDy = 110
$sendBtnDxFromRight = 94
$sendBtnDyFromBottom = 33

$target = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${targetB64}'))
$isPhoneTarget = $target -eq '我的手机'
$msgB64 = '${messageB64}'
$message = if ($msgB64.Length -gt 0) { [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($msgB64)) } else { '' }
$files = @(${filesArrayExpr})

$qqProcesses = @(Get-Process -Name QQ,QQNT -ErrorAction SilentlyContinue)
$qqPids = @($qqProcesses | Select-Object -ExpandProperty Id)
if ($qqPids.Count -eq 0) {
  Write-Output 'QQ_NOT_RUNNING'
  exit 2
}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$topWins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
$targetWin = $null
$mainWin = $null
$largestWin = $null
$bestArea = 0
$isDirectTarget = $false

foreach ($w in $topWins) {
  try {
    $current = $w.Current
    if ($qqPids -notcontains $current.ProcessId -or $current.IsOffscreen -or $current.NativeWindowHandle -eq 0) { continue }
    $wName = $current.Name
    if ($wName -ne 'QQ' -and (Test-NameMatchesTarget -Name $wName -Target $target)) {
      $targetWin = $w
      $isDirectTarget = $true
      break
    }
    if ($wName -eq 'QQ' -and $null -eq $mainWin) { $mainWin = $w }
    $r = $current.BoundingRectangle
    if (-not $r.IsEmpty -and $r.Width * $r.Height -gt $bestArea) {
      $bestArea = $r.Width * $r.Height
      $largestWin = $w
    }
  } catch {}
}

if ($null -eq $targetWin) { $targetWin = $mainWin }
if ($null -eq $targetWin) { $targetWin = $largestWin }
$hwnd = [IntPtr]::Zero
if ($null -ne $targetWin) {
  try { $hwnd = [IntPtr]$targetWin.Current.NativeWindowHandle } catch {}
}
if ($hwnd -eq [IntPtr]::Zero) {
  $targetWin = $null
  $isDirectTarget = $false
  $fallbackProc = $qqProcesses | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
  if ($null -ne $fallbackProc) { $hwnd = $fallbackProc.MainWindowHandle }
}
if ($hwnd -eq [IntPtr]::Zero) {
  Write-Output 'QQ_TARGET_NOT_VERIFIED'
  exit 3
}

Focus-QqWindow -Hwnd $hwnd
$bounds = Get-QqWindowBounds -Hwnd $hwnd
$dpiScale = Get-QqDpiScale -Hwnd $hwnd
if ([QqWin32]::IsIconic($hwnd) -or $null -eq $bounds -or $bounds.Width -lt 400 -or $bounds.Height -lt 300) {
  Write-Output 'QQ_TARGET_NOT_VERIFIED'
  exit 3
}
Assert-QqForeground

if ($null -eq $targetWin) {
  try {
    $targetWin = [System.Windows.Automation.AutomationElement]::FromHandle($hwnd)
    $fbName = $targetWin.Current.Name
    $isDirectTarget = $fbName -ne 'QQ' -and (Test-NameMatchesTarget -Name $fbName -Target $target)
  } catch {}
}

if (-not $isDirectTarget) {
  $headerParams = @{ WinEl = $targetWin; Bounds = $bounds; DpiScale = $dpiScale; Target = $target }
  $headerState = Get-QqRightHeaderState @headerParams
  if ($headerState -ne 'match') {
    if ($isPhoneTarget) {
      Invoke-QqPhoneTwoClickNav
      $headerParams.Bounds = Get-QqWindowBounds -Hwnd $hwnd
      $headerState = Get-QqRightHeaderState @headerParams
      # An empty accessibility tree is 'unknown'; retry only a confirmed different title.
      if ($headerState -eq 'mismatch') {
        Invoke-QqPhoneTwoClickNav
        $headerParams.Bounds = Get-QqWindowBounds -Hwnd $hwnd
        $headerState = Get-QqRightHeaderState @headerParams
        if ($headerState -eq 'mismatch') {
          Write-Output 'QQ_TARGET_NOT_VERIFIED'
          exit 3
        }
      }
    } else {
      Invoke-QqVisibleSessionNav
      if ((Get-QqRightHeaderState @headerParams) -ne 'match') {
        Write-Output 'QQ_TARGET_NOT_VERIFIED'
        exit 3
      }
    }
  }
}

$bounds = Get-QqWindowBounds -Hwnd $hwnd
Assert-QqForeground
if ($null -eq $bounds) {
  Write-Output 'QQ_TARGET_NOT_VERIFIED'
  exit 3
}
$inputX = if ($isDirectTarget) {
  $bounds.Left + [int]([Math]::Round($bounds.Width * 0.5))
} else {
  $bounds.Left + [int]([Math]::Round([Math]::Max(380 * $dpiScale, $bounds.Width * 0.58)))
}
$inputY = $bounds.Bottom - [int]([Math]::Round($inputDy * $dpiScale))
$minLeft = if ($isDirectTarget) { $bounds.Left } else { $bounds.Left + 270 * $dpiScale }
foreach ($el in (Get-QqDescendants -WinEl $targetWin)) {
  try {
    $current = $el.Current
    if ($current.IsOffscreen) { continue }
    $ct = $current.ControlType
    if ($ct -ne [System.Windows.Automation.ControlType]::Edit -and $ct -ne [System.Windows.Automation.ControlType]::Document) { continue }
    $r = $current.BoundingRectangle
    if ($r.IsEmpty -or $r.Width -le 0 -or $r.Height -le 0) { continue }
    if ($r.Left -gt $minLeft -and $r.Top -gt ($bounds.Bottom - 240 * $dpiScale) -and
        $r.Bottom -lt ($bounds.Bottom - 35 * $dpiScale)) {
      $inputX = [int]($r.Left + $r.Width / 2)
      $inputY = [int]($r.Top + $r.Height / 2)
      break
    }
  } catch {}
}

$savedClipboardText = $null
try {
  if ([System.Windows.Forms.Clipboard]::ContainsText()) {
    $savedClipboardText = Get-Clipboard -Raw -ErrorAction SilentlyContinue
  }
} catch {}
$clipboardTouched = $false

try {
  Invoke-PhysicalClick -X $inputX -Y $inputY
  Start-Sleep -Milliseconds 180
  Assert-QqForeground

  if ($message.Length -gt 0) {
    $clipboardTouched = $true
    Set-Clipboard -Value $message
    Start-Sleep -Milliseconds 150
    Assert-QqForeground
    [System.Windows.Forms.SendKeys]::SendWait('^v')
    Start-Sleep -Milliseconds 180
    Invoke-QqClickSendButton
    Start-Sleep -Milliseconds 250
  }

  foreach ($f in $files) {
    if (-not (Test-Path -LiteralPath $f)) {
      throw "File not found: $f"
    }
    $clipboardTouched = $true
    Set-Clipboard -LiteralPath $f
    Start-Sleep -Milliseconds 350
    Invoke-PhysicalClick -X $inputX -Y $inputY
    Start-Sleep -Milliseconds 120
    Assert-QqForeground
    [System.Windows.Forms.SendKeys]::SendWait('^v')
    Start-Sleep -Milliseconds 650
    Invoke-QqClickSendButton
    Start-Sleep -Milliseconds 350
  }

  Write-Output 'QQ_SEND_OK'
} finally {
  if ($clipboardTouched -and -not [string]::IsNullOrEmpty($savedClipboardText)) {
    Start-Sleep -Milliseconds 250
    try { Set-Clipboard -Value $savedClipboardText } catch {}
  }
}
`.trim();
}

async function sendViaQqDesktop(
  settings: NotificationSettings,
  targetName: string,
  message: string | undefined,
  filePaths: string[],
): Promise<QqSendResult> {
  if (process.platform !== 'win32') {
    return {
      ok: false,
      channel: 'qq_desktop',
      target: targetName,
      sentText: false,
      sentFiles: [],
      reason: 'qq_desktop 仅支持 Windows 桌面版 QQ，请切换为 qq_onebot 或 webhook 通道',
    };
  }

  const script = buildQqDesktopPsScript({
    targetName,
    sendKey: settings.qqSendKey || 'enter',
    message,
    filePaths,
  });
  // The full script and attachments can exceed the Windows command-line length limit.
  const bootstrap = `
$ErrorActionPreference = 'Stop'
$source = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd()))
& ([ScriptBlock]::Create($source))
exit $LASTEXITCODE
`;
  const encoded = Buffer.from(bootstrap, 'utf16le').toString('base64');

  const execRes = await new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true },
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      stderr += '\nQQ desktop automation timed out';
    }, 45_000);
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout: stdout.trim(), stderr: stderr.trim() });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: 1, stdout: '', stderr: String(err) });
    });
    child.stdin.on('error', (err) => {
      stderr += String(err);
    });
    child.stdin.end(Buffer.from(script, 'utf8').toString('base64'));
  });

  if (execRes.code === 2 || execRes.stdout.includes('QQ_NOT_RUNNING')) {
    return {
      ok: false,
      channel: 'qq_desktop',
      target: targetName,
      sentText: false,
      sentFiles: [],
      reason: '桌面版 QQ 未运行',
    };
  }

  if (execRes.code === 3 || execRes.stdout.includes('QQ_TARGET_NOT_VERIFIED')) {
    return {
      ok: false,
      channel: 'qq_desktop',
      target: targetName,
      sentText: false,
      sentFiles: [],
      reason:
        '未能定位切换到「' +
        targetName +
        '」会话（已安全拦截发送以防误发至当前其他聊天窗口；建议在 QQ 中将「我的手机」置顶或双击弹出独立小窗）',
    };
  }

  if (execRes.code !== 0) {
    return {
      ok: false,
      channel: 'qq_desktop',
      target: targetName,
      sentText: false,
      sentFiles: [],
      reason: execRes.stderr || `PowerShell exit code ${execRes.code}`,
    };
  }

  return {
    ok: true,
    channel: 'qq_desktop',
    target: targetName,
    sentText: Boolean(message),
    sentFiles: filePaths,
    details: execRes.stdout || 'QQ_SEND_OK',
  };
}

async function sendViaOneBot(
  settings: NotificationSettings,
  targetQq: string,
  message: string | undefined,
  filePaths: string[],
): Promise<QqSendResult> {
  const baseUrl = (settings.onebotHttpUrl || 'http://127.0.0.1:3000').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return {
      ok: false,
      channel: 'qq_onebot',
      target: targetQq,
      sentText: false,
      sentFiles: [],
      reason: '未配置 OneBot HTTP 地址 (onebotHttpUrl)',
    };
  }
  if (!targetQq.trim()) {
    return {
      ok: false,
      channel: 'qq_onebot',
      target: targetQq,
      sentText: false,
      sentFiles: [],
      reason: '未配置 OneBot 目标 QQ 号 (onebotTargetQq)',
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.onebotAccessToken?.trim()) {
    headers.Authorization = `Bearer ${settings.onebotAccessToken.trim()}`;
  }

  const userId: number | string = /^\d+$/.test(targetQq.trim())
    ? Number(targetQq.trim())
    : targetQq.trim();

  const segments: Array<{ type: string; data: Record<string, string> }> = [];
  if (message) {
    segments.push({ type: 'text', data: { text: message } });
  }

  const generalFiles: string[] = [];
  const mediaFiles: string[] = [];
  for (const fp of filePaths) {
    const abs = path.resolve(fp);
    const kind = classifyMediaKind(abs);
    if (kind === 'image') {
      segments.push({ type: 'image', data: { file: pathToFileURL(abs).href } });
      mediaFiles.push(abs);
    } else if (kind === 'video') {
      segments.push({ type: 'video', data: { file: pathToFileURL(abs).href } });
      mediaFiles.push(abs);
    } else {
      generalFiles.push(abs);
    }
  }

  const sentFiles: string[] = [];

  if (segments.length > 0) {
    const resp = await fetch(`${baseUrl}/send_private_msg`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        user_id: userId,
        message: segments,
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return {
        ok: false,
        channel: 'qq_onebot',
        target: targetQq,
        sentText: false,
        sentFiles: [],
        reason: `OneBot /send_private_msg HTTP ${resp.status}: ${txt.slice(0, 300)}`,
      };
    }
    const receipt = await resp.json().catch(() => null) as { status?: string; retcode?: number; wording?: string; message?: string } | null;
    if (receipt?.status === 'failed' || (typeof receipt?.retcode === 'number' && receipt.retcode !== 0)) {
      return {
        ok: false, channel: 'qq_onebot', target: targetQq, sentText: false, sentFiles: [],
        reason: receipt.wording || receipt.message || `OneBot /send_private_msg 返回错误 (${receipt.retcode ?? receipt.status})`,
      };
    }
    sentFiles.push(...mediaFiles);
  }

  for (const gf of generalFiles) {
    const resp = await fetch(`${baseUrl}/upload_private_file`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        user_id: userId,
        file: gf,
        name: path.basename(gf),
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return {
        ok: false,
        channel: 'qq_onebot',
        target: targetQq,
        sentText: Boolean(message),
        sentFiles,
        reason: `OneBot /upload_private_file HTTP ${resp.status}: ${txt.slice(0, 300)}`,
      };
    }
    sentFiles.push(gf);
  }

  return {
    ok: true,
    channel: 'qq_onebot',
    target: targetQq,
    sentText: Boolean(message),
    sentFiles,
  };
}

async function sendViaWebhook(
  settings: NotificationSettings,
  title: string | undefined,
  message: string | undefined,
  filePaths: string[],
): Promise<QqSendResult> {
  const url = (settings.webhookUrl || '').trim();
  if (!url) {
    return {
      ok: false,
      channel: 'webhook',
      target: '',
      sentText: false,
      sentFiles: [],
      reason: '未配置 Webhook URL',
    };
  }

  const effectiveTitle = title || 'Trio通知';
  const fileSuffix =
    filePaths.length > 0
      ? `\n附件列表:\n${filePaths.map((f) => `- ${path.resolve(f)}`).join('\n')}`
      : '';
  const combinedText = `${effectiveTitle ? `[${effectiveTitle}] ` : ''}${message || ''}${fileSuffix}`.trim();

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: effectiveTitle,
      text: combinedText,
      files: filePaths.map((f) => path.resolve(f)),
      msg_type: 'text',
      content: { text: combinedText },
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    return {
      ok: false,
      channel: 'webhook',
      target: url,
      sentText: false,
      sentFiles: [],
      reason: `Webhook HTTP ${resp.status}: ${txt.slice(0, 300)}`,
    };
  }

  return {
    ok: true,
    channel: 'webhook',
    target: url,
    sentText: Boolean(combinedText),
    sentFiles: filePaths.map((f) => path.resolve(f)),
  };
}

export async function sendToPhoneOrChannel(req: QqSendRequest): Promise<QqSendResult> {
  return withSendMutex(async () => {
    const settings = req.settings;
    const channel = settings.channel || 'qq_desktop';
    const message = req.message?.trim() || undefined;
    const rawFiles = (req.filePaths || []).filter((p) => Boolean(p && p.trim()));

    if (!message && rawFiles.length === 0) {
      return {
        ok: false,
        channel,
        target: req.overrideTargetName || settings.qqTargetName || '我的手机',
        sentText: false,
        sentFiles: [],
        reason: '消息正文与附件列表不能同时为空',
      };
    }

    const resolvedFiles: string[] = [];
    for (const fp of rawFiles) {
      const abs = path.resolve(fp);
      if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
        return {
          ok: false,
          channel,
          target: req.overrideTargetName || settings.qqTargetName || '我的手机',
          sentText: false,
          sentFiles: [],
          reason: `待发送文件不存在: ${fp}`,
        };
      }
      resolvedFiles.push(abs);
    }

    const target =
      channel === 'qq_onebot'
        ? req.overrideTargetName?.trim() || settings.onebotTargetQq || ''
        : channel === 'webhook'
          ? settings.webhookUrl || ''
          : req.overrideTargetName?.trim() || settings.qqTargetName || '我的手机';

    if (req.mockCapture) {
      req.mockCapture({
        channel,
        target,
        title: req.title,
        message,
        filePaths: resolvedFiles,
        mediaKinds: resolvedFiles.map((f) => ({ path: f, kind: classifyMediaKind(f) })),
      });
      return {
        ok: true,
        channel,
        target,
        sentText: Boolean(message),
        sentFiles: resolvedFiles,
        details: 'mock_captured',
      };
    }

    try {
      if (channel === 'qq_onebot') {
        return await sendViaOneBot(settings, target, message, resolvedFiles);
      }
      if (channel === 'webhook') {
        return await sendViaWebhook(settings, req.title, message, resolvedFiles);
      }
      return await sendViaQqDesktop(settings, target, message, resolvedFiles);
    } catch (err: unknown) {
      return {
        ok: false,
        channel,
        target,
        sentText: false,
        sentFiles: [],
        reason: err instanceof Error ? err.message : String(err),
      };
    }
  });
}

export function formatRemoteCommandReply(message: string): string {
  const prefix = '【Trio】';
  const formatted = message.replace(/^(\s*)([/#])/gm, '$1· $2').trim();
  if (!formatted) return prefix;
  return formatted.startsWith(prefix) ? formatted : `${prefix}\n${formatted}`;
}

export async function sendRemoteCommandReply(settings: NotificationSettings, message: string): Promise<QqSendResult> {
  const formatted = formatRemoteCommandReply(message);
  const result = await sendToPhoneOrChannel({ settings, title: 'Trio远程指令', message: formatted });
  if (!result.ok) console.warn('[QQ remote] Reply delivery:', result.reason);
  return result;
}
