' Inicia a ponte do Claude sem abrir janela. Chamado pela pasta Inicializar do Windows (veja README).
' Pra parar: Gerenciador de Tarefas > node.exe (a ponte) > Finalizar tarefa.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = pasta
sh.Run """C:\Program Files\nodejs\node.exe"" """ & pasta & "\ponte.js""", 0, False
