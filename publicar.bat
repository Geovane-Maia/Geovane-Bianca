@echo off
chcp 65001 >nul
title Publicar no GitHub
cd /d "%~dp0"

set REPO=Geovane-Bianca
set OWNER=Geovane-Maia

echo ============================================
echo  Publicando em github.com/%OWNER%/%REPO%
echo ============================================
echo.

git rev-parse --is-inside-work-tree >nul 2>nul
if errorlevel 1 (
  echo Esta pasta nao e um repositorio git.
  pause
  exit /b 1
)

git remote get-url origin >nul 2>nul
if errorlevel 1 git remote add origin https://github.com/%OWNER%/%REPO%.git

echo Preparando alteracoes...
git add -A
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Atualiza album de memorias" >nul
  echo Commit criado.
) else (
  echo Nenhuma alteracao nova para enviar.
)

echo.
echo Enviando para o GitHub...
git push -u origin main
if not errorlevel 1 goto :ok

echo.
echo O envio pediu autenticacao. Vamos entrar na sua conta (so uma vez).
where gh >nul 2>nul
if errorlevel 1 (
  echo GitHub CLI nao encontrado. Instale com:
  echo   winget install --id GitHub.cli -e
  pause
  exit /b 1
)
gh auth login --hostname github.com --git-protocol https --web
if errorlevel 1 (
  echo Login nao concluido. Tente novamente.
  pause
  exit /b 1
)
gh auth setup-git
git push -u origin main
if errorlevel 1 (
  echo Nao foi possivel enviar. Verifique a conexao e tente de novo.
  pause
  exit /b 1
)

:ok
echo.
echo ============================================
echo  Enviado! O GitHub Pages atualiza sozinho.
echo  Site: https://geovane-maia.github.io/%REPO%/
echo  Acompanhe em: github.com/%OWNER%/%REPO%/actions
echo ============================================
pause
