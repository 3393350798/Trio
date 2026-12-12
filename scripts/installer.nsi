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
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Trio.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Var Stage
Var UpdatePid
Var Portable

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
    MessageBox MB_ICONSTOP "无法更新。请完全退出 Trio 后手动安装。"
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
    MessageBox MB_ICONSTOP "无法完成安装。请退出所有 Trio 实例，检查磁盘空间和目录权限后重试。"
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
  Delete "$SMPROGRAMS\Trio 三重奏.lnk"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  Delete "$INSTDIR\Uninstall-Trio.exe"
  RMDir "$INSTDIR"
SectionEnd
