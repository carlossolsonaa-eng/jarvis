<#
  JARVIS · Inicio automático con Windows 11
  Crea un acceso directo en la carpeta Inicio del usuario que abre JARVIS en una
  ventana de aplicación (Vivaldi, Edge o Chrome) al iniciar sesión.
  - No instala servicios, servidores ni procesos en segundo plano.
  - Para quitarlo: ejecuta este script con -Desinstalar, o borra JARVIS.lnk en shell:startup.

  Uso:
    powershell -ExecutionPolicy Bypass -File .\instalar-inicio-windows.ps1 -Url "https://TU_USUARIO.github.io/jarvis/"
    (opcional) -Navegador vivaldi | edge | chrome   (por defecto: el primero que encuentre en ese orden)
    powershell -ExecutionPolicy Bypass -File .\instalar-inicio-windows.ps1 -Desinstalar
#>
param(
  [string]$Url,
  [ValidateSet('', 'vivaldi', 'edge', 'chrome')][string]$Navegador = '',
  [switch]$Desinstalar
)

$startup = [Environment]::GetFolderPath('Startup')
$lnk = Join-Path $startup 'JARVIS.lnk'

if ($Desinstalar) {
  if (Test-Path $lnk) { Remove-Item $lnk -Confirm:$false; Write-Host 'Inicio automático de JARVIS eliminado.' }
  else { Write-Host 'No había ningún acceso directo de JARVIS en la carpeta Inicio.' }
  exit 0
}

if (-not $Url -or $Url -notmatch '^https://') {
  Write-Error 'Indica la URL pública (https://...) de tu JARVIS con -Url'
  exit 1
}

$all = [ordered]@{
  vivaldi = @("$env:LOCALAPPDATA\Vivaldi\Application\vivaldi.exe", "$env:ProgramFiles\Vivaldi\Application\vivaldi.exe")
  edge    = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")
  chrome  = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")
}
$keys = if ($Navegador) { @($Navegador) } else { @($all.Keys) }
$browser = $keys | ForEach-Object { $all[$_] } | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { Write-Error 'No se encontró Vivaldi, Edge ni Chrome.'; exit 1 }

$shell = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($lnk)
$s.TargetPath = $browser
$s.Arguments = "--app=$Url --start-maximized"
$s.IconLocation = "$browser,0"
$s.Description = 'JARVIS · Centro de control personal'
$s.Save()
Write-Host "Listo. JARVIS se abrirá al iniciar sesión en Windows: $lnk"
