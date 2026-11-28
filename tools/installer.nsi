; Myhrome installer for Windows 10/11 x64: per-user install (no admin), Start menu and desktop shortcuts,
; uninstaller, and registration as a browser so it can be picked in Settings > Default apps.
; makensis -DSRC=<packaged folder> -DOUT=<setup.exe> -DICON=<ico> -DVERSION=<x.y.z> tools/installer.nsi
Unicode true
!include "MUI2.nsh"
Name "Myhrome"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Myhrome"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Myhrome.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Uruchom Myhrome"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Polish"

!define APPKEY "Software\Clients\StartMenuInternet\Myhrome"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Myhrome"

Section "Myhrome"
  nsExec::Exec 'taskkill /IM Myhrome.exe /F'
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  CreateShortcut "$SMPROGRAMS\Myhrome.lnk" "$INSTDIR\Myhrome.exe"
  CreateShortcut "$DESKTOP\Myhrome.lnk" "$INSTDIR\Myhrome.exe"
  WriteUninstaller "$INSTDIR\Odinstaluj.exe"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "Myhrome"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Myhrome"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\Myhrome.exe,0"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Odinstaluj.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ; browser registration (the user picks the default in Settings, Windows does not allow apps to force it)
  WriteRegStr HKCU "Software\Classes\MyhromeHTML" "" "Dokument Myhrome"
  WriteRegStr HKCU "Software\Classes\MyhromeHTML\DefaultIcon" "" "$INSTDIR\Myhrome.exe,0"
  WriteRegStr HKCU "Software\Classes\MyhromeHTML\shell\open\command" "" '"$INSTDIR\Myhrome.exe" "%1"'
  WriteRegStr HKCU "${APPKEY}" "" "Myhrome"
  WriteRegStr HKCU "${APPKEY}\DefaultIcon" "" "$INSTDIR\Myhrome.exe,0"
  WriteRegStr HKCU "${APPKEY}\shell\open\command" "" '"$INSTDIR\Myhrome.exe"'
  WriteRegStr HKCU "${APPKEY}\Capabilities" "ApplicationName" "Myhrome"
  WriteRegStr HKCU "${APPKEY}\Capabilities" "ApplicationDescription" "Przeglądarka bez reklam i wyskakujących okien"
  WriteRegStr HKCU "${APPKEY}\Capabilities" "ApplicationIcon" "$INSTDIR\Myhrome.exe,0"
  WriteRegStr HKCU "${APPKEY}\Capabilities\URLAssociations" "http" "MyhromeHTML"
  WriteRegStr HKCU "${APPKEY}\Capabilities\URLAssociations" "https" "MyhromeHTML"
  WriteRegStr HKCU "${APPKEY}\Capabilities\FileAssociations" ".htm" "MyhromeHTML"
  WriteRegStr HKCU "${APPKEY}\Capabilities\FileAssociations" ".html" "MyhromeHTML"
  WriteRegStr HKCU "Software\RegisteredApplications" "Myhrome" "${APPKEY}\Capabilities"
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Myhrome.exe /F'
  Delete "$SMPROGRAMS\Myhrome.lnk"
  Delete "$DESKTOP\Myhrome.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
  DeleteRegKey HKCU "Software\Classes\MyhromeHTML"
  DeleteRegKey HKCU "${APPKEY}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Myhrome"
SectionEnd
