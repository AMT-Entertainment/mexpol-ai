Unicode True
!include "MUI2.nsh"
Name "Mexpol AI"
OutFile "../dist/Mexpol-AI-Windows-x64-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Mexpol AI"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Mexpol AI.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "Polish"
Section
 SetOutPath "$INSTDIR"
 File /r "../dist/work/windows/*"
 CreateShortcut "$SMPROGRAMS\Mexpol AI.lnk" "$INSTDIR\Mexpol AI.exe"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MexpolAI" "DisplayName" "Mexpol AI"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MexpolAI" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
 Delete "$SMPROGRAMS\Mexpol AI.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MexpolAI"
 !include "../dist/work/uninstall.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
