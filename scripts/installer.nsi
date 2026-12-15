Unicode true
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "Win\COM.nsh"
!include "${OUT}\files.nsh"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Trio"
!define DESKTOP_LINK "$DESKTOP\Trio 三重奏.lnk"
!define MENU_LINK "$SMPROGRAMS\Trio 三重奏.lnk"
!define LEGACY_LINK "$SMPROGRAMS\Trio.lnk"
Name "Trio 三重奏 ${VERSION}"
Caption "Trio 三重奏 安装向导"
UninstallCaption "Trio 三重奏 卸载向导"
BrandingText "Trio ${VERSION}  ·  Windows ${ARCH}"
OutFile "${OUT}\Trio-v${VERSION}-windows-${ARCH}-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Trio"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Trio"
VIAddVersionKey "LegalCopyright" "Trio contributors · AGPL-3.0-only"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Trio 三重奏 Windows ${ARCH}"
VIAddVersionKey "FileVersion" "${VERSION}"
!define MUI_ICON "${OUT}\trio.ico"
!define MUI_UNICON "${OUT}\trio.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "${OUT}\header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${OUT}\wizard.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "欢迎安装 Trio 三重奏"
!define MUI_WELCOMEPAGE_TEXT "Trio 是一款多模型协作的 AI 编程桌面应用。$\r$\n$\r$\n本向导将为当前 Windows 用户安装 Trio ${VERSION}。你可以选择安装位置和需要的快捷方式。$\r$\n$\r$\n如果正在使用 Trio，请先保存工作，然后从系统托盘退出。"
!insertmacro MUI_PAGE_WELCOME
!define MUI_LICENSEPAGE_TEXT_TOP "Trio 使用 GNU AGPL 第 3 版许可，允许商业使用。请阅读下方条款。"
!insertmacro MUI_PAGE_LICENSE "${OUT}\Trio\LICENSE-Trio.txt"
!define MUI_PAGE_CUSTOMFUNCTION_PRE ShowInstallDirectory
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE ValidateInstallDirectory
!define MUI_DIRECTORYPAGE_TEXT_TOP "请选择可写的独立文件夹。升级时建议保留原目录。"
!insertmacro MUI_PAGE_DIRECTORY
Page custom ShowInstallOptions
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Trio.exe"
!define MUI_FINISHPAGE_RUN_TEXT "立即启动 Trio 三重奏(&R)"
!define MUI_FINISHPAGE_TITLE "Trio 三重奏 已安装"
!define MUI_FINISHPAGE_TEXT "安装已完成。单击“完成”退出安装向导。"
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "将移除 Trio 的程序文件和快捷方式。项目文件和个人配置会保留。请先从系统托盘退出 Trio。"
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Var Stage
Var UpdatePid
Var Portable
Var RegisteredDir
Var DesktopBox
Var MenuBox
Var DesktopChoice
Var MenuChoice
Var LinkPath
Var LinkStatus

!macro ShortcutReader Prefix
Function ${Prefix}ReadShortcut
  StrCpy $LinkStatus 0
  IfFileExists "$LinkPath" 0 done
  StrCpy $LinkStatus -1
  StrCmp $RegisteredDir "" done
  !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ""
  StrCmp $0 0 done
  ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1)'
  StrCmp $1 0 releaseLink
  ${IPersistFile::Load} $1 '("$LinkPath",0).r2'
  ${IUnknown::Release} $1 ""
  StrCmp $2 0 0 releaseLink
  ${IShellLink::GetPath} $0 '(.r3,${NSIS_MAX_STRLEN},0,4).r2'
  StrCmp $2 0 0 releaseLink
  StrCmp $3 "$RegisteredDir\Trio.exe" 0 releaseLink
  ${IShellLink::GetArguments} $0 '(.r4,${NSIS_MAX_STRLEN}).r2'
  StrCmp $2 0 0 releaseLink
  StrCmp $4 "" 0 releaseLink
  ${IShellLink::GetDescription} $0 '(.r4,${NSIS_MAX_STRLEN}).r2'
  StrCmp $2 0 0 releaseLink
  ${If} $LinkPath == "${LEGACY_LINK}"
  ${AndIf} $4 == "Trio"
    StrCpy $LinkStatus 1
  ${ElseIf} $LinkPath == "${MENU_LINK}"
  ${AndIf} $4 == ""
    StrCpy $LinkStatus 1
  ${ElseIf} $LinkPath != "${LEGACY_LINK}"
  ${AndIf} $4 == "Trio 三重奏"
    StrCpy $LinkStatus 1
  ${EndIf}
  releaseLink:
  ${IUnknown::Release} $0 ""
  done:
FunctionEnd
!macroend
!insertmacro ShortcutReader ""
!insertmacro ShortcutReader "un."

Function RememberOptions
  Pop $0
  ${NSD_GetState} $DesktopBox $DesktopChoice
  ${NSD_GetState} $MenuBox $MenuChoice
FunctionEnd

Function ShowInstallOptions
  ${If} $UpdatePid != ""
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "准备安装" "确认安装位置，选择要创建的快捷方式。"
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Quit
  ${EndIf}
  ${NSD_CreateGroupBox} 0 0 100% 46u "安装位置（仅当前用户）"
  Pop $0
  ${NSD_CreateLabel} 10u 16u 94% 26u "$INSTDIR"
  Pop $0
  ${NSD_CreateGroupBox} 0 54u 100% 60u "快捷方式"
  Pop $0
  ${NSD_CreateCheckbox} 10u 69u 94% 14u "创建桌面快捷方式(&D)"
  Pop $DesktopBox
  ${NSD_CreateCheckbox} 10u 88u 94% 14u "在开始菜单中创建快捷方式(&S)"
  Pop $MenuBox
  ${NSD_SetState} $DesktopBox $DesktopChoice
  ${NSD_SetState} $MenuBox $MenuChoice
  ${NSD_OnClick} $DesktopBox RememberOptions
  ${NSD_OnClick} $MenuBox RememberOptions
  StrCpy $LinkPath "${DESKTOP_LINK}"
  Call ReadShortcut
  ${If} $LinkStatus == -1
    ${NSD_Uncheck} $DesktopBox
    EnableWindow $DesktopBox 0
    ${NSD_SetText} $DesktopBox "桌面已有同名文件，将保留原文件"
  ${EndIf}
  StrCpy $LinkPath "${MENU_LINK}"
  Call ReadShortcut
  ${If} $LinkStatus == -1
    ${NSD_Uncheck} $MenuBox
    EnableWindow $MenuBox 0
    ${NSD_SetText} $MenuBox "开始菜单已有同名文件，将保留原文件"
  ${EndIf}
  ${NSD_CreateLabel} 0 124u 100% 16u "单击“安装”开始，或单击“上一步”更改安装位置。"
  Pop $0
  nsDialogs::Show
FunctionEnd

!macro ApplyShortcut Link Choice
  StrCpy $LinkPath "${Link}"
  Call ReadShortcut
  ${If} $LinkStatus != -1
    ClearErrors
    ${If} ${Choice} == 1
      CreateShortcut "$LinkPath" "$INSTDIR\Trio.exe" "" "$INSTDIR\Trio.exe" 0 SW_SHOWNORMAL "" "Trio 三重奏"
    ${ElseIf} $LinkStatus == 1
      Delete "$LinkPath"
    ${EndIf}
    IfErrors 0 +2
    MessageBox MB_ICONEXCLAMATION|MB_OK "Trio 已安装，但无法更改快捷方式：$\r$\n$LinkPath" /SD IDOK
  ${EndIf}
!macroend

Function ApplyShortcuts
  ${If} $UpdatePid == ""
    !insertmacro ApplyShortcut "${DESKTOP_LINK}" $DesktopChoice
    !insertmacro ApplyShortcut "${MENU_LINK}" $MenuChoice
    ${If} $MenuChoice == 1
      IfFileExists "${MENU_LINK}" +2 0
      Return
    ${EndIf}
  ${ElseIf} $MenuChoice != 1
    Return
  ${EndIf}
  StrCpy $LinkPath "${LEGACY_LINK}"
  Call ReadShortcut
  ${If} $LinkStatus == 1
    Delete "$LinkPath"
  ${EndIf}
FunctionEnd

Function ShowInstallDirectory
  ${If} $UpdatePid != ""
    Abort
  ${EndIf}
FunctionEnd

Function ValidateInstallDirectory
  ${GetRoot} "$INSTDIR" $0
  ${If} $0 == ""
  ${OrIf} $INSTDIR == $0
  ${OrIf} $INSTDIR == "$0\"
    Goto invalidDir
  ${EndIf}
  ${DirState} "$INSTDIR" $1
  ${If} $1 == 1
    IfFileExists "$INSTDIR\Trio.exe" 0 invalidDir
    IfFileExists "$INSTDIR\resources\app\package.json" 0 invalidDir
  ${EndIf}
  ClearErrors
  Return
  invalidDir:
    MessageBox MB_ICONSTOP|MB_OK "请选择空文件夹、新文件夹或原有的 Trio 目录。" /SD IDOK
    IfSilent 0 +2
    SetErrorLevel 1
    Abort
FunctionEnd

Function .onInit
  SetShellVarContext current
  ReadRegStr $RegisteredDir HKCU "${UNINSTALL_KEY}" "InstallLocation"
  StrCpy $LinkPath "${DESKTOP_LINK}"
  Call ReadShortcut
  StrCpy $DesktopChoice $LinkStatus
  StrCpy $LinkPath "${MENU_LINK}"
  Call ReadShortcut
  StrCpy $MenuChoice $LinkStatus
  ${GetParameters} $0
  ${GetOptions} $0 "/UPDATE=" $UpdatePid
  ${If} $UpdatePid != ""
    ReadEnvStr $INSTDIR "TRIO_UPDATE_DIR"
    IfFileExists "$INSTDIR\Trio.exe" 0 invalid
    IfFileExists "$INSTDIR\resources\app\package.json" 0 invalid
    IfFileExists "$INSTDIR\Uninstall-Trio.exe" +2 0
    StrCpy $Portable 1
    System::Call 'kernel32::OpenProcess(i 0x100000, i 0, i $UpdatePid) p.r1'
    ${If} $1 != 0
      System::Call 'kernel32::WaitForSingleObject(p r1, i 60000) i.r2'
      System::Call 'kernel32::CloseHandle(p r1)'
      StrCmp $2 0 0 invalid
    ${EndIf}
  ${ElseIf} $MenuChoice == 0
    StrCpy $LinkPath "${LEGACY_LINK}"
    Call ReadShortcut
    ${If} $RegisteredDir == ""
    ${OrIf} $LinkStatus == 1
      StrCpy $MenuChoice 1
    ${EndIf}
  ${EndIf}
  Return
  invalid:
    MessageBox MB_ICONSTOP "无法更新。请完全退出 Trio 后手动安装。" /SD IDOK
    SetErrorLevel 1
    Quit
FunctionEnd

!macro ReplaceOne FilePath
  ${If} ${FileExists} "$INSTDIR\${FilePath}"
    ClearErrors
    Rename "$INSTDIR\${FilePath}" "$Stage\old\${FilePath}"
    IfErrors rollback
  ${EndIf}
  ClearErrors
  Rename "$Stage\new\${FilePath}" "$INSTDIR\${FilePath}"
  IfErrors rollback
!macroend

!macro RestoreOne FilePath
  ${IfNot} ${FileExists} "$Stage\new\${FilePath}"
    Delete "$INSTDIR\${FilePath}"
  ${EndIf}
  ${If} ${FileExists} "$Stage\old\${FilePath}"
    Rename "$Stage\old\${FilePath}" "$INSTDIR\${FilePath}"
  ${EndIf}
!macroend

Section "Trio"
  SetShellVarContext current
  Call ValidateInstallDirectory
  CreateDirectory "$INSTDIR"
  ClearErrors
  GetTempFileName $Stage "$INSTDIR"
  IfErrors failed
  Delete "$Stage"
  CreateDirectory "$Stage\old"
  SetOutPath "$Stage\new"
  IfErrors failed
  File /r "${OUT}\Trio\*.*"
  IfErrors failed
  SetOutPath "$INSTDIR"
  !insertmacro ReplaceFiles
  ${If} $Portable != 1
    WriteUninstaller "$INSTDIR\Uninstall-Trio.exe"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "Trio 三重奏"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\Trio.exe"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '$\"$INSTDIR\Uninstall-Trio.exe$\"'
    WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
    WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
    Call ApplyShortcuts
  ${EndIf}
  RMDir /r "$Stage"
  ${If} $UpdatePid != ""
    Exec '"$INSTDIR\Trio.exe"'
  ${EndIf}
  Goto done
  rollback:
    ClearErrors
    !insertmacro RestoreFiles
    IfErrors failed
    RMDir /r "$Stage"
  failed:
    MessageBox MB_ICONSTOP "无法完成安装。请退出所有 Trio 实例，检查磁盘空间和目录权限后重试。" /SD IDOK
    SetErrorLevel 1
    Quit
  done:
SectionEnd

!macro RemoveShortcut Link
  StrCpy $LinkPath "${Link}"
  Call un.ReadShortcut
  ${If} $LinkStatus == 1
    Delete "$LinkPath"
  ${EndIf}
!macroend

Section "Uninstall"
  SetShellVarContext current
  Delete "$INSTDIR\Trio.exe"
  IfFileExists "$INSTDIR\Trio.exe" 0 +3
  MessageBox MB_ICONSTOP "请先完全退出 Trio。"
  Abort
  !insertmacro RemoveFiles
  ReadRegStr $RegisteredDir HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${If} $RegisteredDir == $INSTDIR
    !insertmacro RemoveShortcut "${DESKTOP_LINK}"
    !insertmacro RemoveShortcut "${MENU_LINK}"
    !insertmacro RemoveShortcut "${LEGACY_LINK}"
    DeleteRegKey HKCU "${UNINSTALL_KEY}"
  ${EndIf}
  Delete "$INSTDIR\Uninstall-Trio.exe"
  RMDir "$INSTDIR"
SectionEnd
