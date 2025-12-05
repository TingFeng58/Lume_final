#!/usr/bin/env python3
"""
List available Gemini models for the API key
"""
import os
from dotenv import load_dotenv
import google.generativeai as genai

# Load environment variables
load_dotenv()

GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')

print("=" * 60)
print("Listing Available Gemini Models")
print("=" * 60)
print()

if not GEMINI_API_KEY or GEMINI_API_KEY == 'your_gemini_api_key_here':
    print("❌ ERROR: GEMINI_API_KEY is not set")
    exit(1)

try:
    genai.configure(api_key=GEMINI_API_KEY)
    print("✓ API key configured successfully\n")
except Exception as e:
    print(f"❌ ERROR: Failed to configure API: {e}")
    exit(1)

# List available models
try:
    print("Fetching available models...")
    models = genai.list_models()
    
    # Convert to list to iterate multiple times
    models_list = list(models)
    print(f"\nFound {len(models_list)} available models:\n")
    print("-" * 60)
    
    available_models = []
    gemini_models = []
    
    for model in models_list:
        model_name = model.name
        # Extract just the model identifier (e.g., "gemini-pro" from "models/gemini-pro")
        if '/' in model_name:
            model_id = model_name.split('/')[-1]
        else:
            model_id = model_name
        
        # Check if model supports generateContent
        supports_generate = False
        if hasattr(model, 'supported_generation_methods'):
            supports_generate = 'generateContent' in model.supported_generation_methods
        
        # Track Gemini models separately
        if 'gemini' in model_id.lower():
            gemini_models.append({
                'id': model_id,
                'name': model_name,
                'supports_generate': supports_generate
            })
        
        if supports_generate:
            available_models.append(model_id)
    
    # Show Gemini models first
    if gemini_models:
        print("Gemini models found:")
        for model_info in gemini_models:
            status = "✓ Supports generateContent" if model_info['supports_generate'] else "✗ Does NOT support generateContent"
            print(f"  - {model_info['id']}: {status}")
        print()
    
    # Show all available models that support generateContent
    if available_models:
        print(f"All models that support generateContent ({len(available_models)}):")
        for model in available_models[:10]:  # Show first 10
            print(f"  - {model}")
        if len(available_models) > 10:
            print(f"  ... and {len(available_models) - 10} more")
        print()
    else:
        print("⚠️  No models found that support generateContent")
        print()
    
    print("-" * 60)
    
    if available_models:
        print(f"\n✅ Models that support generateContent:")
        for model in available_models:
            print(f"  - {model}")
        print(f"\nRecommendation: Update your .env file to use one of these models:")
        print(f"GEMINI_MODEL={available_models[0]}")
    else:
        print(f"\n⚠️  No models found that support generateContent")
        print(f"This might indicate:")
        print(f"1. API key doesn't have access to Gemini models")
        print(f"2. Need to enable Gemini API in Google Cloud Console")
        print(f"3. API key restrictions preventing model access")
        
except Exception as e:
    print(f"❌ ERROR: Failed to list models: {e}")
    print(f"\nThis might indicate:")
    print(f"1. API key is invalid")
    print(f"2. Network connectivity issues")
    print(f"3. API quota exceeded")
    exit(1)

