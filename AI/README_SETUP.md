# AI Service Setup Instructions

## Environment Variables

⚠️ **IMPORTANT SECURITY WARNING:**
- **NEVER commit your API key to version control**
- If your API key is leaked (e.g., committed to GitHub), Google will permanently disable it
- Always use a `.env` file (which is in `.gitignore`) to store your API key
- If you see "API key was reported as leaked" error, you MUST create a new key - the old one cannot be re-enabled

Create a `.env` file in the `AI/` directory (copy from `.env.example`):

```
GEMINI_API_KEY=your_actual_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
```

**Available Models** (as of 2025):
- `gemini-2.5-flash` (recommended - faster, free tier friendly)
- `gemini-2.5-pro` (better quality, slower)
- `gemini-2.0-flash` (alternative)
- `gemini-flash-latest` (always uses latest flash model)
- `gemini-pro-latest` (always uses latest pro model)

**Note**: 
- Older models like `gemini-1.5-flash` and `gemini-pro` are deprecated and no longer available
- The code will automatically try fallback models if the specified model is not available
- Run `python list_gemini_models.py` to see all available models for your API key

Replace `your_actual_gemini_api_key_here` with your actual Gemini API key.

**Note**: The code uses `python-dotenv` to automatically load the `.env` file when the Flask app starts, so you don't need to manually set environment variables in your terminal. The VS Code warning about terminal environment injection can be ignored - the `.env` file will be loaded automatically by the Python code.

If you want to enable VS Code terminal environment injection (optional), add this to your VS Code settings (`.vscode/settings.json`):
```json
{
  "python.terminal.useEnvFile": true
}
```

## Installation

Install the required Python packages:

```bash
pip install -r requirements.txt
```

## Running the Service

Start the Flask service:

```bash
python sentimental-analysis.py
```

The service will run on `http://localhost:5002` by default.

## Features

1. **Sentiment Analysis**: Analyzes message sentiment in real-time
2. **AI Conversation Tips**: Uses Gemini AI to generate contextual conversation tips based on conversation history and sentiment analysis

## API Endpoints

- `POST /api/sentiment/analyze` - Analyze single message sentiment
- `POST /api/sentiment/batch` - Analyze multiple messages
- `POST /api/ai/conversation-tips` - Get AI-generated conversation tips
- `POST /api/ai/quick-replies` - Get AI-generated quick reply suggestions
- `GET /api/health` - Health check endpoint

## Notes

- If Gemini API key is not set, the service will use fallback rule-based tips
- Sentiment analysis results are cached to reduce API calls
- The service gracefully handles errors and falls back to rule-based tips when needed

