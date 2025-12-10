# Fixing Python Import Errors in VS Code

## Quick Fix

The import errors you're seeing are because VS Code needs to be told to use the virtual environment.

### Option 1: Reload VS Code (Easiest)
1. Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on Mac)
2. Type "Developer: Reload Window"
3. VS Code will reload and should detect the venv automatically

### Option 2: Select Python Interpreter Manually
1. Press `Ctrl+Shift+P`
2. Type "Python: Select Interpreter"
3. Choose: `.\AI\venv\Scripts\python.exe` or `AI\venv\Scripts\python.exe`
4. VS Code will use this interpreter for all Python files

### Option 3: Check VS Code Status Bar
- Look at the bottom-right of VS Code
- You should see the Python version/interpreter path
- Click it to change the interpreter if needed

## Verification

After reloading, the import errors should disappear. You can verify by:
1. Opening `AI/sentimental-analysis.py`
2. The import statements should no longer show errors
3. Hovering over imports should show package information

## If Errors Persist

1. Make sure the `.vscode/settings.json` file exists in the root directory
2. Check that `AI/venv` folder exists and contains `Scripts/python.exe`
3. Try restarting VS Code completely
4. Check that the Python extension is installed in VS Code

## Note

These are IDE warnings only - the code will run correctly even if VS Code shows warnings, as long as the packages are installed in the venv (which they are).


