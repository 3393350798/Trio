Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "${OUT}\files.nsh"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Trio"
Name "Trio 三重奏 ${VERSION}"
OutFile "${OUT}\Trio-v${VERSION}-windows-x64-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Trio"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Trio"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Trio 三重奏 Windows x64"
VIAddVersionKey "FileVersion" "${VERSION}"
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_PRE ShowInstallDirectory
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE ValidateInstallDirectory
!define MUI_DIRECTORYPAGE_TEXT_TOP "请选择可写的独立文件夹。升级时建议保留原目录。"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Trio.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Var Stage
Var UpdatePid
Var Portable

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
    CreateShortcut "$SMPROGRAMS\Trio 三重奏.lnk" "$INSTDIR\Trio.exe"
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

Section "Uninstall"
  SetShellVarContext current
  Delete "$INSTDIR\Trio.exe"
  IfFileExists "$INSTDIR\Trio.exe" 0 +3
  MessageBox MB_ICONSTOP "请先完全退出 Trio。"
  Abort
  !insertmacro RemoveFiles
  ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${If} $0 == $INSTDIR
    Delete "$SMPROGRAMS\Trio 三重奏.lnk"
    DeleteRegKey HKCU "${UNINSTALL_KEY}"
  ${EndIf}
  Delete "$INSTDIR\Uninstall-Trio.exe"
  RMDir "$INSTDIR"
SectionEnd
