# VS Code Python Setup Guide

## Fixing Import Errors in VS Code

If you're seeing import errors in VS Code (like "Import 'flask' could not be resolved"), follow these steps:

### Option 1: Select Python Interpreter (Recommended)

1. Open VS Code
2. Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on Mac)
3. Type "Python: Select Interpreter"
4. Choose the Anaconda Python interpreter: `C:\Users\T.Feng\anaconda3\python.exe`
5. VS Code should now recognize all installed packages

### Option 2: Verify Packages are Installed

Run this command in the terminal to verify packages are installed:

```bash
cd AI
python -c "import flask; import flask_cors; import transformers; import torch; import dotenv; import google.generativeai; print('All packages installed!')"
```

### Option 3: Reload VS Code Window

After selecting the interpreter:
1. Press `Ctrl+Shift+P`
2. Type "Developer: Reload Window"
3. VS Code will reload and should recognize the packages

### Option 4: Manual Configuration

If the above doesn't work, you can manually set the Python path in VS Code settings:

1. Open `.vscode/settings.json` in the root directory
2. Update `python.defaultInterpreterPath` to your Anaconda Python path
3. Reload VS Code

### Note

These are just VS Code/Pylance warnings - the code will still run correctly if the packages are installed in your Python environment. The warnings don't affect functionality, only IDE assistance.

