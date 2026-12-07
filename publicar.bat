@echo off
chcp 65001 >nul
title Publicar no GitHub
cd /d "%~dp0"

set REPO=%~1
if "%REPO%"=="" set REPO=Geovane-Bianca

echo ============================================
echo  Publicando em github.com/Geovane-Maia/%REPO%
echo ============================================
echo.

where gh >nul 2>nul
if errorlevel 1 (
  echo GitHub CLI nao encontrado. Tentando instalar...
  winget install --id GitHub.cli -e --silent --accept-package-agreements --accept-source-agreements
  echo Feche esta janela e rode o publicar.bat novamente.
  pause
  exit /b 1
)

gh auth status >nul 2>nul
if errorlevel 1 (
  echo Voce precisa entrar na conta do GitHub (so uma vez).
  echo Uma janela do navegador vai abrir para autorizar.
  echo.
  gh auth login --hostname github.com --git-protocol https --web
  if errorlevel 1 (
    echo Falha no login. Rode novamente quando puder.
    pause
    exit /b 1
  )
)

git add -A
git commit -m "Atualiza album de memorias" >nul 2>nul

gh repo view "%REPO%" >nul 2>nul
if errorlevel 1 (
  echo Criando repositorio e enviando arquivos...
  gh repo create "%REPO%" --public --source=. --remote=origin --push
) else (
  echo Enviando alteracoes...
  git remote get-url origin >nul 2>nul || git remote add origin https://github.com/Geovane-Maia/%REPO%.git
  git push -u origin main
)

echo.
echo ============================================
echo  Pronto! Site: https://geovane-maia.github.io/%REPO%/
echo  Ative o Pages em:
echo  https://github.com/Geovane-Maia/%REPO%/settings/pages
echo  Source: GitHub Actions
echo ============================================
pause
