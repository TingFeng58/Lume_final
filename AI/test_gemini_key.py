#!/usr/bin/env python3
"""
Test script to verify Gemini API key works
"""
import os
from dotenv import load_dotenv
import google.generativeai as genai

# Load environment variables
load_dotenv()

GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-1.5-flash')

print("=" * 60)
print("Gemini API Key Test")
print("=" * 60)
print(f"\nAPI Key: {GEMINI_API_KEY[:20] + '...' if GEMINI_API_KEY and len(GEMINI_API_KEY) > 20 else 'NOT SET'}")
print(f"Model: {GEMINI_MODEL}")
print()

if not GEMINI_API_KEY or GEMINI_API_KEY == 'your_gemini_api_key_here':
    print("❌ ERROR: GEMINI_API_KEY is not set or is still using placeholder value")
    print("\nPlease set your API key in the .env file:")
    print("GEMINI_API_KEY=your_actual_api_key_here")
    exit(1)

# Try to configure Gemini
try:
    genai.configure(api_key=GEMINI_API_KEY)
    print("✓ API key format is valid")
except Exception as e:
    print(f"❌ ERROR: Failed to configure Gemini API: {e}")
    exit(1)

# Test models in order of preference (newer models first)
test_models = [
    GEMINI_MODEL,
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'gemini-2.0-flash',
    'gemini-flash-latest',
    'gemini-pro-latest',
    'gemini-1.5-flash',  # Legacy (may not work)
    'gemini-1.5-pro',    # Legacy (may not work)
    'gemini-pro'         # Legacy (may not work)
]

print(f"\nTesting models...")
print("-" * 60)

working_model = None
for model_name in test_models:
    if working_model:
        break  # Already found a working model
    
    try:
        print(f"Testing {model_name}...", end=" ")
        model = genai.GenerativeModel(model_name)
        response = model.generate_content("Say hello in one word")
        
        if response and hasattr(response, 'text') and response.text:
            print(f"✓ SUCCESS")
            print(f"  Response: {response.text.strip()}")
            working_model = model_name
            break
        else:
            print(f"✗ Empty response")
    except Exception as e:
        error_msg = str(e)
        print(f"✗ Error: {error_msg}")
        if '404' in error_msg or 'not found' in error_msg.lower():
            print(f"  → Model not available for this API key")
        elif '403' in error_msg or 'permission' in error_msg.lower() or 'quota' in error_msg.lower():
            print(f"  → Permission/quota issue")
        elif '401' in error_msg or 'invalid' in error_msg.lower() or 'unauthorized' in error_msg.lower():
            print(f"  → Invalid API key")
        elif 'API key' in error_msg:
            print(f"  → API key issue detected")

print("-" * 60)

if working_model:
    print(f"\n✅ SUCCESS: API key works with model '{working_model}'")
    print(f"\nRecommendation: Update your .env file to use:")
    print(f"GEMINI_MODEL={working_model}")
    exit(0)
else:
    print(f"\n❌ FAILED: None of the tested models worked with this API key")
    print(f"\nPossible issues:")
    print("1. API key is invalid or expired")
    print("2. API key doesn't have access to Gemini models")
    print("3. API quota exceeded")
    print("4. Network/connectivity issues")
    print("\nPlease check:")
    print("- Your API key is correct and active")
    print("- You have access to Gemini API in Google Cloud Console")
    print("- Your API key has the necessary permissions")
    exit(1)

