#!/usr/bin/env python
"""
Script to verify all required packages are installed
Run this to check if VS Code import errors are just IDE warnings or actual missing packages
"""

import sys

required_packages = {
    'flask': 'Flask',
    'flask_cors': 'Flask-CORS',
    'transformers': 'Transformers',
    'torch': 'PyTorch',
    'numpy': 'NumPy',
    'dotenv': 'python-dotenv',
    'google.generativeai': 'google-generativeai'
}

print("Checking required packages...")
print("=" * 50)

all_installed = True
missing_packages = []

for module_name, package_name in required_packages.items():
    try:
        if module_name == 'dotenv':
            from dotenv import load_dotenv
        elif module_name == 'google.generativeai':
            import google.generativeai as genai
        elif module_name == 'flask_cors':
            from flask_cors import CORS
        else:
            __import__(module_name)
        print(f"✓ {package_name:25} - Installed")
    except ImportError as e:
        print(f"✗ {package_name:25} - MISSING")
        missing_packages.append(package_name)
        all_installed = False

print("=" * 50)

if all_installed:
    print("\n✓ All packages are installed!")
    print("\nIf VS Code still shows import errors:")
    print("1. Press Ctrl+Shift+P")
    print("2. Type 'Python: Select Interpreter'")
    print("3. Choose: C:\\Users\\T.Feng\\anaconda3\\python.exe")
    print("4. Reload VS Code window (Ctrl+Shift+P -> 'Developer: Reload Window')")
else:
    print(f"\n✗ Missing packages: {', '.join(missing_packages)}")
    print("\nInstall missing packages with:")
    print("pip install " + " ".join(missing_packages))

print(f"\nPython version: {sys.version}")
print(f"Python path: {sys.executable}")

