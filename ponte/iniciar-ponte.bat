@echo off
rem Inicia a ponte entre o n8n e o Claude Code. Deixe esta janela aberta (ou minimizada) enquanto o bot roda.
cd /d "%~dp0"
node ponte.js
pause
