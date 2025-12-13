from flask import Flask, request, jsonify
from flask_cors import CORS
from transformers import pipeline
import torch
import numpy as np
from datetime import datetime
import os
from dotenv import load_dotenv
import google.generativeai as genai
from functools import lru_cache
import hashlib

# Load environment variables
load_dotenv()

app = Flask(__name__)
CORS(app)  # Enable CORS for Angular frontend

# Initialize Gemini AI
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
# Use gemini-2.5-flash as default (faster and free tier friendly) or gemini-2.5-pro for better quality
# Note: Older models like gemini-1.5-flash and gemini-pro are deprecated
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-2.5-flash')

# Global variables for Gemini
gemini_available = False
gemini_model = None

if GEMINI_API_KEY and GEMINI_API_KEY != 'AIzaSyDgs6_k2lZmIaysKOCOcr2BNFkEwma2dWg':
    try:
        genai.configure(api_key=GEMINI_API_KEY)
        # Try to initialize the model
        model_to_try = GEMINI_MODEL
        api_key_issue_detected = False
        
        try:
            gemini_model = genai.GenerativeModel(model_to_try)
            # Test the model with a simple call to verify it works
            test_response = gemini_model.generate_content("Hello")
            gemini_available = True
            print(f"✓ Gemini AI initialized successfully with model: {model_to_try}")
        except Exception as test_error:
            error_str = str(test_error)
            # Check if this is an API key issue (leaked, expired, invalid, etc.)
            # Check for 400 (expired/invalid) or 403 (leaked/forbidden) errors related to API keys
            is_api_key_error = (
                ('400' in error_str or '403' in error_str or '401' in error_str) and 
                ('API key' in error_str or 'expired' in error_str.lower() or 'leaked' in error_str.lower() or 'invalid' in error_str.lower() or 'unauthorized' in error_str.lower())
            )
            
            if is_api_key_error:
                api_key_issue_detected = True
                print(f"❌ ERROR: API key issue detected: {test_error}")
                
                if 'expired' in error_str.lower():
                    print("\n⚠️  Your Gemini API key has expired or is invalid.")
                    print("   Please update your .env file with a valid API key.")
                elif 'leaked' in error_str.lower():
                    print("\n⚠️  Your Gemini API key has been reported as leaked.")
                    print("   This means the key has been disabled by Google for security reasons.")
                    print("   You must create a NEW API key (the old one cannot be re-enabled).")
                else:
                    print("\n⚠️  Your Gemini API key is invalid or has an issue.")
                    print("   Please verify your API key is correct and active.")
                
                print("\n📝 To fix this:")
                print("   1. Go to https://makersuite.google.com/app/apikey")
                print("   2. Create or verify your API key")
                print("   3. Update your .env file in the AI/ directory with the key:")
                print("      GEMINI_API_KEY=your_api_key_here")
                print("   4. Restart the Flask application")
                print("\n   ⚠️  IMPORTANT: Never commit API keys to version control!")
                print("   The application will continue without AI features until a valid key is provided.")
            else:
                print(f"Warning: Model {model_to_try} test failed: {test_error}")
            
            # Only try fallback models if it's not an API key issue
            if not api_key_issue_detected:
                # Try fallback models (newer versions first)
                fallback_models = ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-flash-latest', 'gemini-pro-latest']
                gemini_model = None
                gemini_available = False
                for fallback_model in fallback_models:
                    if fallback_model == model_to_try:
                        continue  # Skip the one we already tried
                    try:
                        print(f"Trying fallback model: {fallback_model}")
                        test_model = genai.GenerativeModel(fallback_model)
                        test_response = test_model.generate_content("Hello")
                        gemini_model = test_model
                        gemini_available = True
                        print(f"✓ Gemini AI initialized with fallback model: {fallback_model}")
                        break
                    except Exception as fallback_error:
                        fallback_error_str = str(fallback_error)
                        # Check if fallback also has API key issue (400, 403, or 401)
                        is_fallback_api_key_error = (
                            ('400' in fallback_error_str or '403' in fallback_error_str or '401' in fallback_error_str) and 
                            ('API key' in fallback_error_str or 'expired' in fallback_error_str.lower() or 'leaked' in fallback_error_str.lower() or 'invalid' in fallback_error_str.lower() or 'unauthorized' in fallback_error_str.lower())
                        )
                        if is_fallback_api_key_error:
                            api_key_issue_detected = True
                            print(f"❌ Fallback model {fallback_model} also failed: {fallback_error}")
                            print("   All models will fail with the same API key issue. Stopping fallback attempts.")
                            break
                        print(f"Fallback model {fallback_model} also failed: {fallback_error}")
                        continue
                
                if not gemini_available and not api_key_issue_detected:
                    print("Warning: All Gemini models failed. AI features will use fallback.")
            else:
                gemini_model = None
                gemini_available = False
                
    except Exception as e:
        error_str = str(e)
        is_config_api_key_error = (
            ('400' in error_str or '403' in error_str or '401' in error_str) and 
            ('API key' in error_str or 'expired' in error_str.lower() or 'leaked' in error_str.lower() or 'invalid' in error_str.lower() or 'unauthorized' in error_str.lower())
        )
        if is_config_api_key_error:
            print(f"❌ ERROR: API key issue detected: {e}")
            print("\n⚠️  Your Gemini API key has an issue (expired, leaked, or invalid).")
            print("   Please create or verify your API key at https://makersuite.google.com/app/apikey")
            print("   and update your .env file. Never commit API keys to version control!")
        else:
            print(f"Warning: Failed to configure Gemini AI: {e}")
        gemini_available = False
        gemini_model = None
else:
    gemini_available = False
    gemini_model = None
    print("Warning: GEMINI_API_KEY not set. AI conversation tips will use fallback.")

class DatingSentimentAnalyzer:
    def __init__(self):
        # Initialize sentiment analysis pipeline
        # Using distilbert-base-uncased-finetuned-sst-2-english for sentiment analysis
        self.sentiment_pipeline = pipeline(
            "sentiment-analysis",
            model="distilbert-base-uncased-finetuned-sst-2-english",
            device=0 if torch.cuda.is_available() else -1  # Use GPU if available
        )
        
    def analyze_message(self, content, sender_username):
        """
        Analyze sentiment of a dating message and return score 1-100
        Higher scores indicate more positive/affectionate sentiment
        """
        if not content or len(content.strip()) == 0:
            return {
                'username': sender_username,
                'sentiment': 50,  # Neutral for empty messages
                'confidence': 0.5,
                'raw_prediction': 'NEUTRAL'
            }
        
        try:
            # Analyze sentiment
            result = self.sentiment_pipeline(content)[0]
            
            # Extract label and confidence
            label = result['label']
            confidence = result['score']
            
            # Map to 1-100 scale
            if label == 'POSITIVE':
                # For dating app, boost positive scores slightly
                # since we want to capture affection/interest
                sentiment_score = int(confidence * 100 * 1.1)  # Boost positive by 10%
                sentiment_score = min(100, max(1, sentiment_score))  # Clamp 1-100
            else:
                # For negative, map to lower end but not too harsh for dating
                sentiment_score = int((1 - confidence) * 25 + 25)  # 25-50 range for negative
                sentiment_score = max(1, sentiment_score)  # Minimum 1
            
            # Additional dating-specific adjustments
            sentiment_score = self._dating_context_adjustment(content, sentiment_score)
            
            return {
                'username': sender_username,
                'sentiment': sentiment_score,
                'confidence': confidence,
                'raw_prediction': label,
                'message': content[:50] + '...' if len(content) > 50 else content,
                'analyzed_at': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            # Fallback to basic analysis
            return {
                'username': sender_username,
                'sentiment': 50,
                'confidence': 0.5,
                'raw_prediction': 'ERROR',
                'message': content[:50] + '...' if len(content) > 50 else content,
                'error': str(e)
            }
    
    def _dating_context_adjustment(self, content, base_score):
        """
        Apply dating-specific adjustments to sentiment score
        """
        content_lower = content.lower()
        
        # Boost for common dating positive indicators
        positive_boosters = [
            'love', 'like', 'cute', 'beautiful', 'handsome', 'gorgeous', 
            'amazing', 'wonderful', 'perfect', 'dream', 'heart', 'kiss', 'hug',
            'date', 'meet', 'coffee', 'dinner', 'romantic', 'sweet', 'darling'
        ]
        
        negative_adjusters = ['busy', 'tired', 'late', 'sorry']
        
        # Check for positive boosters
        booster_count = sum(1 for word in positive_boosters if word in content_lower)
        if booster_count > 0:
            base_score = min(100, base_score + (booster_count * 5))
        
        # Check for emojis (simple detection)
        emoji_patterns = ['😊', '😘', '❤️', '💕', '😍', '🥰', '😘', '💋']
        emoji_count = sum(1 for emoji in emoji_patterns if emoji in content)
        if emoji_count > 0:
            base_score = min(100, base_score + (emoji_count * 10))
        
        return base_score

# Initialize analyzer
analyzer = DatingSentimentAnalyzer()

# Cache for sentiment analysis results (to reduce API calls)
sentiment_cache = {}

@app.route('/api/sentiment/analyze', methods=['POST'])
def analyze_sentiment():
    """
    Analyze sentiment of a single message with caching
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No JSON data provided'}), 400
        
        sender_username = data.get('senderUsername', 'unknown')
        content = data.get('content', '')
        
        if not sender_username or not content:
            return jsonify({'error': 'Missing senderUsername or content'}), 400
        
        # Check cache first (using content hash as key)
        content_hash = hashlib.md5(content.encode()).hexdigest()
        if content_hash in sentiment_cache:
            cached_result = sentiment_cache[content_hash].copy()
            cached_result['cached'] = True
            return jsonify(cached_result)
        
        # Analyze sentiment
        result = analyzer.analyze_message(content, sender_username)
        
        # Cache the result (limit cache size to 100 entries)
        if len(sentiment_cache) >= 100:
            # Remove oldest entry (simple FIFO)
            oldest_key = next(iter(sentiment_cache))
            del sentiment_cache[oldest_key]
        sentiment_cache[content_hash] = result
        
        return jsonify(result)
        
    except Exception as e:
        return jsonify({
            'error': 'Internal server error',
            'details': str(e)
        }), 500

@app.route('/api/sentiment/batch', methods=['POST'])
def analyze_batch_sentiment():
    """
    Analyze multiple messages at once (for your message thread)
    """
    try:
        data = request.get_json()
        
        if not data or 'messages' not in data:
            return jsonify({'error': 'Missing messages array'}), 400
        
        messages = data['messages']
        if not isinstance(messages, list):
            return jsonify({'error': 'Messages must be an array'}), 400
        
        results = []
        for msg_data in messages:
            sender_username = msg_data.get('senderUsername', 'unknown')
            content = msg_data.get('content', '')
            
            if sender_username and content:
                result = analyzer.analyze_message(content, sender_username)
                results.append(result)
        
        return jsonify({
            'results': results,
            'processed': len(results),
            'total': len(messages)
        })
        
    except Exception as e:
        return jsonify({
            'error': 'Internal server error',
            'details': str(e)
        }), 500

@app.route('/api/ai/conversation-tips', methods=['POST'])
def get_conversation_tips():
    """
    Generate AI-powered conversation tips using Gemini AI
    Integrates sentiment analysis results as reference
    """
    global gemini_available, gemini_model  # Declare global at the start of function
    
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No JSON data provided'}), 400
        
        messages = data.get('messages', [])
        current_message = data.get('currentMessage', '')
        sentiment_data = data.get('sentiment', None)  # Optional sentiment analysis result
        
        if not isinstance(messages, list):
            return jsonify({'error': 'Messages must be an array'}), 400
        
        # If Gemini is not available, use fallback rule-based tips
        if not gemini_available or not gemini_model:
            return jsonify({
                'tips': _generate_fallback_tips(messages, current_message, sentiment_data)
            })
        
        # Prepare conversation context for Gemini
        conversation_context = _prepare_conversation_context(messages, current_message, sentiment_data)
        
        # Craft prompt for Gemini
        prompt = _create_gemini_prompt(conversation_context, sentiment_data)
        
        try:
            # Generate tips using Gemini
            response = gemini_model.generate_content(prompt)
            
            # Check if response has text
            if not response or not hasattr(response, 'text') or not response.text:
                raise Exception("Empty response from Gemini")
            
            # Parse Gemini response
            tips_text = response.text.strip()
            
            # Extract tips (Gemini may return numbered list or paragraphs)
            tips = _parse_gemini_response(tips_text)
            
            # Ensure we have 3-5 tips
            if len(tips) < 3:
                # Fallback if Gemini doesn't provide enough tips
                fallback_tips = _generate_fallback_tips(messages, current_message, sentiment_data)
                tips.extend(fallback_tips[:5 - len(tips)])
            
            return jsonify({
                'tips': tips[:5],  # Limit to 5 tips
                'source': 'gemini'
            })
            
        except Exception as e:
            error_msg = str(e)
            print(f"Gemini API error: {error_msg}")
            
            # Check if it's a model not found error
            if '404' in error_msg or 'not found' in error_msg.lower() or 'not supported' in error_msg.lower():
                print(f"Model {GEMINI_MODEL} is not available. Disabling Gemini and using fallback.")
                gemini_available = False
                gemini_model = None
            
            # Fallback to rule-based tips
            return jsonify({
                'tips': _generate_fallback_tips(messages, current_message, sentiment_data),
                'source': 'fallback',
                'error': error_msg
            })
        
    except Exception as e:
        return jsonify({
            'error': 'Internal server error',
            'details': str(e),
            'tips': _generate_fallback_tips([], '', None)  # Emergency fallback
        }), 500


def _prepare_conversation_context(messages, current_message, sentiment_data):
    """Prepare conversation context for AI analysis"""
    context = {
        'message_count': len(messages),
        'recent_messages': messages[-10:] if len(messages) > 10 else messages,  # Last 10 messages
        'current_draft': current_message,
        'sentiment': sentiment_data
    }
    return context


def _create_gemini_prompt(context, sentiment_data):
    """Create a prompt for Gemini to generate conversation tips"""
    
    # Build conversation history string
    conversation_history = ""
    for i, msg in enumerate(context['recent_messages']):
        sender = msg.get('senderUsername', 'User')
        content = msg.get('content', '')
        conversation_history += f"{sender}: {content}\n"
    
    # Sentiment context
    sentiment_context = ""
    if sentiment_data:
        sentiment_score = sentiment_data.get('sentiment', 50)
        sentiment_label = sentiment_data.get('raw_prediction', 'NEUTRAL')
        
        if sentiment_score >= 70:
            sentiment_context = f"The current message has a POSITIVE sentiment (score: {sentiment_score}). "
        elif sentiment_score <= 39:
            sentiment_context = f"The current message has a NEGATIVE sentiment (score: {sentiment_score}). Consider ways to improve the tone. "
        else:
            sentiment_context = f"The current message has a NEUTRAL sentiment (score: {sentiment_score}). "
    
    prompt = f"""You are a helpful dating conversation coach. Analyze this conversation and provide 3-5 actionable conversation tips.

Conversation History:
{conversation_history}

Current Draft Message: "{context['current_draft']}"

{sentiment_context}

Based on the conversation context and sentiment analysis, provide 3-5 specific, actionable tips to help improve this dating conversation. Focus on:
1. Keeping the conversation engaging and natural
2. Showing genuine interest
3. Finding common ground
4. Suggesting next steps when appropriate
5. Maintaining a positive tone

Format your response as a numbered list (1. Tip one, 2. Tip two, etc.). Keep each tip concise (one sentence)."""

    return prompt


def _parse_gemini_response(response_text):
    """Parse Gemini's response into a list of tips"""
    tips = []
    
    # Split by numbered list patterns
    lines = response_text.split('\n')
    
    for line in lines:
        line = line.strip()
        if not line:
            continue
        
        # Remove numbering (1., 2., etc.) or bullets (-, *, etc.)
        import re
        line = re.sub(r'^\d+[\.\)]\s*', '', line)  # Remove "1. " or "1) "
        line = re.sub(r'^[-*•]\s*', '', line)  # Remove "- " or "* " or "• "
        
        if line and len(line) > 10:  # Only add substantial tips
            tips.append(line)
    
    # If no numbered list found, try splitting by periods or newlines
    if len(tips) < 3:
        # Try splitting by sentence boundaries
        sentences = re.split(r'[.!?]\s+', response_text)
        for sentence in sentences:
            sentence = sentence.strip()
            if sentence and len(sentence) > 15:
                tips.append(sentence)
    
    return tips[:5]  # Return max 5 tips


def _generate_fallback_tips(messages, current_message, sentiment_data):
    """Generate rule-based conversation tips as fallback"""
    message_count = len(messages)
    tips = []
    
    # Determine conversation stage
    if message_count < 5:
        tips.extend([
            "Start with a friendly greeting! 👋",
            "Ask about their day to show interest",
            "Share something positive about your day"
        ])
    elif message_count < 15:
        tips.extend([
            "Ask follow-up questions to keep the conversation flowing",
            "Share a personal story or experience",
            "Find common interests to discuss"
        ])
    elif message_count < 30:
        tips.extend([
            "Suggest meeting up for coffee or a casual activity",
            "Share your weekend plans and ask about theirs",
            "Show genuine interest in their hobbies and passions"
        ])
    elif message_count < 50:
        tips.extend([
            "Plan a specific date or activity together",
            "Share deeper thoughts and feelings",
            "Ask about their future goals and dreams"
        ])
    else:
        tips.extend([
            "Express your feelings openly and honestly",
            "Plan future activities together",
            "Discuss relationship expectations and goals"
        ])
    
    # Add sentiment-based tips if available
    if sentiment_data:
        sentiment_score = sentiment_data.get('sentiment', 50)
        if sentiment_score <= 39:
            tips.insert(0, "Consider using more positive language to improve the tone")
        elif sentiment_score >= 70:
            tips.insert(0, "Great positive energy! Keep it up! 😊")
    
    return tips[:5]


@app.route('/api/ai/quick-replies', methods=['POST'])
def get_quick_replies():
    """
    Generate AI-powered quick reply suggestions using Gemini AI
    Similar to ChatGPT's quick reply feature
    """
    global gemini_available, gemini_model  # Declare global at the start of function
    
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No JSON data provided'}), 400
        
        messages = data.get('messages', [])
        last_message = data.get('lastMessage', None)  # Last message from other user
        current_message = data.get('currentMessage', '')
        
        if not isinstance(messages, list):
            return jsonify({'error': 'Messages must be an array'}), 400
        
        # If Gemini is not available, use fallback quick replies
        if not gemini_available or not gemini_model:
            return jsonify({
                'suggestions': _generate_fallback_quick_replies(messages, last_message, current_message),
                'source': 'fallback'
            })
        
        # Prepare conversation context for Gemini
        conversation_context = _prepare_quick_reply_context(messages, last_message, current_message)
        
        # Craft prompt for Gemini
        prompt = _create_quick_reply_prompt(conversation_context)
        
        try:
            # Generate quick replies using Gemini
            response = gemini_model.generate_content(prompt)
            
            # Check if response has text
            if not response or not hasattr(response, 'text') or not response.text:
                raise Exception("Empty response from Gemini")
            
            # Parse Gemini response
            replies_text = response.text.strip()
            
            # Extract quick replies
            suggestions = _parse_quick_reply_response(replies_text)
            
            # Ensure we have 3-5 suggestions
            if len(suggestions) < 3:
                # Fallback if Gemini doesn't provide enough suggestions
                fallback_suggestions = _generate_fallback_quick_replies(messages, last_message, current_message)
                suggestions.extend(fallback_suggestions[:5 - len(suggestions)])
            
            return jsonify({
                'suggestions': suggestions[:5],  # Limit to 5 suggestions
                'source': 'gemini'
            })
            
        except Exception as e:
            error_msg = str(e)
            print(f"Gemini API error: {error_msg}")
            
            # Check if it's a model not found error
            if '404' in error_msg or 'not found' in error_msg.lower() or 'not supported' in error_msg.lower():
                print(f"Model {GEMINI_MODEL} is not available. Disabling Gemini and using fallback.")
                gemini_available = False
                gemini_model = None
            
            # Fallback to rule-based quick replies
            return jsonify({
                'suggestions': _generate_fallback_quick_replies(messages, last_message, current_message),
                'source': 'fallback',
                'error': error_msg
            })
        
    except Exception as e:
        return jsonify({
            'error': 'Internal server error',
            'details': str(e),
            'suggestions': _generate_fallback_quick_replies([], None, '')  # Emergency fallback
        }), 500


def _prepare_quick_reply_context(messages, last_message, current_message):
    """Prepare conversation context for quick reply generation"""
    context = {
        'message_count': len(messages),
        'recent_messages': messages[-8:] if len(messages) > 8 else messages,  # Last 8 messages for context
        'last_message': last_message,
        'current_draft': current_message
    }
    return context


def _create_quick_reply_prompt(context):
    """Create a prompt for Gemini to generate quick reply suggestions"""
    
    # Build conversation history string
    conversation_history = ""
    for i, msg in enumerate(context['recent_messages']):
        sender = msg.get('senderUsername', 'User')
        content = msg.get('content', '')
        conversation_history += f"{sender}: {content}\n"
    
    # Get the last message from the other person
    last_message_text = ""
    if context['last_message']:
        last_message_text = context['last_message'].get('content', '')
        last_sender = context['last_message'].get('senderUsername', 'Other')
    else:
        # If no last message provided, use the most recent message from conversation
        if context['recent_messages']:
            last_msg = context['recent_messages'][-1]
            last_message_text = last_msg.get('content', '')
            last_sender = last_msg.get('senderUsername', 'Other')
        else:
            last_sender = "Other"
    
    prompt = f"""You are a helpful dating conversation assistant. Based on this conversation:

{conversation_history}

The other person just said: "{last_message_text}"

Generate 3-5 short, natural reply suggestions (1-2 sentences each, max 50 words per suggestion) that would be appropriate responses. Make them:
- Contextually relevant to what they're asking/talking about
- Friendly and engaging
- Appropriate for a dating app conversation
- Natural and conversational (not robotic)
- Short enough to be quick replies (concise but meaningful)

Examples of good quick replies:
- "That sounds great! I'd love to meet up for coffee ☕"
- "I'm free this weekend! What did you have in mind?"
- "Sure! I'm really into [topic] too. Tell me more about that!"

Format as a simple list, one suggestion per line. Do not number them."""

    return prompt


def _parse_quick_reply_response(response_text):
    """Parse Gemini's response into a list of quick reply suggestions"""
    suggestions = []
    
    # Split by lines
    lines = response_text.split('\n')
    
    import re
    
    for line in lines:
        line = line.strip()
        if not line:
            continue
        
        # Remove numbering (1., 2., etc.) or bullets (-, *, etc.) or quotes
        line = re.sub(r'^\d+[\.\)]\s*', '', line)  # Remove "1. " or "1) "
        line = re.sub(r'^[-*•]\s*', '', line)  # Remove "- " or "* " or "• "
        line = re.sub(r'^["\']|["\']$', '', line)  # Remove quotes
        line = line.strip()
        
        # Only add substantial suggestions (at least 10 chars, max 150 chars for quick replies)
        if line and 10 <= len(line) <= 150:
            suggestions.append(line)
    
    # If no good suggestions found, try splitting by sentence boundaries
    if len(suggestions) < 3:
        sentences = re.split(r'[.!?]\s+', response_text)
        for sentence in sentences:
            sentence = sentence.strip()
            # Remove quotes and bullets
            sentence = re.sub(r'^["\']|["\']$', '', sentence)
            sentence = re.sub(r'^[-*•]\s*', '', sentence)
            sentence = sentence.strip()
            if sentence and 10 <= len(sentence) <= 150:
                suggestions.append(sentence)
    
    return suggestions[:5]  # Return max 5 suggestions


@app.route('/api/ai/enhance-profile-text', methods=['POST'])
def enhance_profile_text():
    """
    Enhance user's profile introduction text using Gemini AI
    Makes the text more engaging, fixes grammar, and improves tone
    """
    global gemini_available, gemini_model
    
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No JSON data provided'}), 400
        
        original_text = data.get('text', '')
        
        if not original_text or not original_text.strip():
            return jsonify({
                'error': 'No text provided',
                'enhanced': ''
            }), 400
        
        # If Gemini is not available, return original text
        if not gemini_available or not gemini_model:
            return jsonify({
                'enhanced': original_text,
                'source': 'fallback',
                'message': 'AI enhancement unavailable, returning original text'
            })
        
        # Create prompt for Gemini
        prompt = f"""You are a helpful dating profile writing assistant. Enhance this dating profile introduction text to make it more engaging, authentic, and appealing while maintaining the user's original voice and meaning.

Original text: "{original_text}"

Please enhance this text by:
1. Improving grammar and spelling
2. Making it more engaging and interesting
3. Maintaining authenticity and the user's voice
4. Keeping it concise (under 500 characters)
5. Making it more positive and appealing

Return ONLY the enhanced text, without any explanations or additional commentary. Do not add quotes around the response."""

        try:
            # Generate enhanced text using Gemini
            response = gemini_model.generate_content(prompt)
            
            # Check if response has text
            if not response or not hasattr(response, 'text') or not response.text:
                raise Exception("Empty response from Gemini")
            
            # Get enhanced text
            enhanced_text = response.text.strip()
            
            # Remove quotes if Gemini added them
            if enhanced_text.startswith('"') and enhanced_text.endswith('"'):
                enhanced_text = enhanced_text[1:-1]
            if enhanced_text.startswith("'") and enhanced_text.endswith("'"):
                enhanced_text = enhanced_text[1:-1]
            
            # Ensure it doesn't exceed 500 characters
            if len(enhanced_text) > 500:
                enhanced_text = enhanced_text[:500].rsplit(' ', 1)[0] + '...'
            
            return jsonify({
                'enhanced': enhanced_text,
                'source': 'gemini',
                'original': original_text
            })
            
        except Exception as e:
            error_msg = str(e)
            print(f"Gemini API error: {error_msg}")
            
            # Check if it's a model not found error
            if '404' in error_msg or 'not found' in error_msg.lower() or 'not supported' in error_msg.lower():
                print(f"Model {GEMINI_MODEL} is not available. Disabling Gemini and using fallback.")
                gemini_available = False
                gemini_model = None
            
            # Fallback to original text
            return jsonify({
                'enhanced': original_text,
                'source': 'fallback',
                'error': error_msg
            })
        
    except Exception as e:
        return jsonify({
            'error': 'Internal server error',
            'details': str(e),
            'enhanced': data.get('text', '') if 'data' in locals() else ''
        }), 500


def _generate_fallback_quick_replies(messages, last_message, current_message):
    """Generate rule-based quick reply suggestions as fallback"""
    suggestions = []
    
    # Analyze last message content if available
    last_message_text = ""
    if last_message:
        last_message_text = last_message.get('content', '').lower()
    elif messages and len(messages) > 0:
        last_message_text = messages[-1].get('content', '').lower()
    
    # Context-aware fallback suggestions
    if 'meet' in last_message_text or 'coffee' in last_message_text or 'date' in last_message_text:
        suggestions.extend([
            "That sounds great! I'd love to meet up ☕",
            "I'm free this weekend! What did you have in mind?",
            "Sure! Where were you thinking?"
        ])
    elif 'how' in last_message_text and ('day' in last_message_text or 'going' in last_message_text):
        suggestions.extend([
            "Going great! How about yours? 😊",
            "Pretty good! Just [activity]. What about you?",
            "Doing well! Thanks for asking!"
        ])
    elif '?' in last_message_text:
        suggestions.extend([
            "That's a great question!",
            "I'd love to tell you more about that!",
            "Sure! Let me think..."
        ])
    elif 'love' in last_message_text or 'like' in last_message_text or 'enjoy' in last_message_text:
        suggestions.extend([
            "I love that too! Tell me more about it",
            "That's awesome! I'm really into [topic] as well",
            "Same here! We should talk more about that"
        ])
    else:
        # Generic friendly replies based on conversation stage
        message_count = len(messages)
        if message_count < 5:
            suggestions.extend([
                "Hi! How's your day going? 😊",
                "Hey! Nice to meet you!",
                "That's interesting! Tell me more"
            ])
        elif message_count < 15:
            suggestions.extend([
                "That sounds great!",
                "I'd love to hear more about that",
                "Sure! That works for me"
            ])
        else:
            suggestions.extend([
                "Sounds good to me!",
                "I'm up for that!",
                "That would be fun!"
            ])
    
    # Ensure we have at least 3 suggestions
    while len(suggestions) < 3:
        suggestions.append("That sounds good!")
    
    return suggestions[:5]


@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'model': 'distilbert-base-uncased-finetuned-sst-2-english',
        'gemini_available': gemini_available,
        'gemini_model': GEMINI_MODEL if gemini_available else None,
        'timestamp': datetime.utcnow().isoformat()
    })

if __name__ == '__main__':
    print("Starting Dating Sentiment Analysis API...")
    print("Model loaded:", analyzer.sentiment_pipeline.model.config.name_or_path)
    app.run(host='0.0.0.0', port=5002, debug=True)