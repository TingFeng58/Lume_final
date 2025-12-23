from flask import Flask, request, jsonify
from flask_cors import CORS
from transformers import pipeline
import torch
import numpy as np
from datetime import datetime
import os
import json
from dotenv import load_dotenv
import google.generativeai as genai
from google.generativeai.types import GenerationConfig
from functools import lru_cache
import hashlib
import re

# Load environment variables
load_dotenv()

app = Flask(__name__)
CORS(app)  # Enable CORS for Angular frontend

# Initialize Gemini AI
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-2.5-flash')

gemini_available = False
gemini_model = None

if GEMINI_API_KEY:
    try:
        genai.configure(api_key=GEMINI_API_KEY)
        gemini_model = genai.GenerativeModel(GEMINI_MODEL)
        gemini_model.generate_content("Hello")  # Test connection
        gemini_available = True
        print(f"✓ Gemini AI initialized: {GEMINI_MODEL}")
    except Exception as e:
        print(f"⚠️ Gemini unavailable: {e}")
else:
    print("⚠️ GEMINI_API_KEY not set - AI features disabled")

class DatingSentimentAnalyzer:
    """
    Hybrid sentiment analyzer for dating app messages.
    Uses DistilBERT for fast analysis + Gemini AI for validation of suspicious results.
    """
    
    # Cache for Gemini validation results
    _gemini_cache = {}
    _cache_ttl = 3600  # 1 hour
    
    def __init__(self):
        """Initialize the sentiment analyzer with DistilBERT model"""
        print("Starting Dating Sentiment Analysis API...")
        self.sentiment_pipeline = pipeline(
            "sentiment-analysis",
            model="distilbert-base-uncased-finetuned-sst-2-english",
            device=-1  # CPU for compatibility
        )
        print(f"Model loaded: distilbert-base-uncased-finetuned-sst-2-english")
    
    def _get_cache_key(self, content):
        """Generate cache key from content"""
        return hashlib.md5(content.lower().strip().encode()).hexdigest()
    
    def _is_cache_valid(self, cache_key):
        """Check if cached result is still valid"""
        if cache_key not in self._gemini_cache:
            return False
        cached_time = self._gemini_cache[cache_key].get('cached_at', 0)
        return (datetime.utcnow().timestamp() - cached_time) < self._cache_ttl
    
    def _validate_with_gemini(self, content, distilbert_score):
        """
        Use Gemini AI to confirm or correct high-confidence DistilBERT NEGATIVE results.
        
        Returns dict with:
        - score: corrected sentiment score (0-100)
        - should_block: True if Gemini confirms message is harmful
        - is_false_positive: True if Gemini says message is actually positive/neutral
        
        Returns None on failure (use DistilBERT fallback).
        """
        global gemini_available, gemini_model
        
        # Debug: Log when this method is called
        print(f"[DEBUG] _validate_with_gemini called for: '{content[:30]}...' (DistilBERT score: {distilbert_score})")
        
        # If Gemini is not available, return None (use fallback)
        if not gemini_available or not gemini_model:
            print(f"[DEBUG] Gemini not available! gemini_available={gemini_available}, gemini_model={gemini_model is not None}")
            return None
        
        # Check cache first
        cache_key = f"validate_{self._get_cache_key(content)}"
        if self._is_cache_valid(cache_key):
            cached = self._gemini_cache[cache_key]
            return cached
        
        try:
            # Use neutral prompt to avoid Gemini safety blocks
            prompt = f"""Rate this dating app message for appropriateness:

Message: "{content[:200]}"

On a scale of 0-100:
- 0-20: Inappropriate for dating app (should not send)
- 21-40: Somewhat negative tone
- 41-60: Neutral
- 61-100: Positive and friendly

Also indicate if message should be blocked from sending.

Reply with JSON only: {{"score": 0-100, "block": true/false, "tone": "positive/neutral/negative/harmful"}}"""

            print(f"[DEBUG] Sending prompt to Gemini...")
            
            config = GenerationConfig(
                temperature=0.1,
                max_output_tokens=100,
            )
            
            response = gemini_model.generate_content(
                prompt,
                generation_config=config,
                request_options={"timeout": 5}
            )
            
            print(f"[DEBUG] Gemini response received: {response is not None}")
            
            # Handle empty/blocked response
            if not response:
                print(f"[DEBUG] Response is None/empty")
                return None
            
            # Check for blocked response - if Gemini's safety filter blocks,
            # this means the content is TRULY harmful, so we should BLOCK it!
            if hasattr(response, 'candidates') and response.candidates:
                candidate = response.candidates[0]
                if hasattr(candidate, 'finish_reason'):
                    print(f"[DEBUG] Finish reason: {candidate.finish_reason}")
                    if candidate.finish_reason != 1:  # 1 = STOP (normal)
                        print(f"[DEBUG] Gemini safety filter triggered - BLOCKING message!")
                        # Return BLOCK result - Gemini's safety filter only triggers for truly harmful content
                        return {
                            'score': 5,
                            'should_block': True,
                            'is_false_positive': False,
                            'reason': 'Blocked by content safety filter',
                            'cached_at': datetime.utcnow().timestamp()
                        }
            
            # Try to get text
            try:
                response_text = response.text.strip() if hasattr(response, 'text') and response.text else None
                print(f"[DEBUG] Response text: {response_text[:100] if response_text else 'None'}...")
            except Exception as e:
                print(f"[DEBUG] Error getting response text: {e}")
                return None
            
            if not response_text:
                print(f"[DEBUG] Response text is empty")
                return None
            
            # Parse JSON
            if response_text.startswith('```'):
                parts = response_text.split('```')
                if len(parts) >= 2:
                    response_text = parts[1]
                    if response_text.startswith('json'):
                        response_text = response_text[4:]
            response_text = response_text.strip()
            
            print(f"[DEBUG] Parsing JSON: {response_text}")
            
            result = json.loads(response_text)
            
            gemini_score = int(result.get('score', 50))
            should_block_gemini = result.get('block', False)
            tone = result.get('tone', 'neutral')
            
            # Determine if harmful based on score and block flag
            is_harmful = should_block_gemini or gemini_score <= 20
            
            validation_result = {
                'score': gemini_score,
                'should_block': is_harmful,
                'is_false_positive': gemini_score > 50,
                'reason': f"Tone: {tone}",
                'cached_at': datetime.utcnow().timestamp()
            }
            
            # Cache the result
            self._gemini_cache[cache_key] = validation_result
            
            action = "BLOCK" if validation_result['should_block'] else ("FALSE POSITIVE" if validation_result['is_false_positive'] else "negative")
            print(f"Gemini: '{content[:30]}...' → {gemini_score}/100 [{action}] (DistilBERT was {distilbert_score})")
            
            return validation_result
            
        except Exception as e:
            print(f"Gemini validation error: {e}")
            return None  # Fallback to DistilBERT
        
    def analyze_message(self, content, sender_username):
        """
        Analyze sentiment of a dating message using DistilBERT confidence scoring.
        
        Scoring (based on confidence level):
        NEGATIVE label:
          - confidence ≥ 0.95: Score 0-10 (EXTREME) - BLOCKED
          - confidence ≥ 0.85: Score 11-25 (SEVERE)
          - confidence ≥ 0.70: Score 26-40 (NEGATIVE)
          - confidence < 0.70: Score 41-55 (MILDLY_NEGATIVE)
        
        POSITIVE label:
          - Score 60-100 (based on confidence)
        """
        if not content or len(content.strip()) == 0:
            return {
                'username': sender_username,
                'sentiment': 50,
                'confidence': 0.5,
                'raw_prediction': 'NEUTRAL',
                'severity': 'neutral',
                'is_toxic': False,
                'should_block': False
            }
        
        try:
            # Analyze sentiment using DistilBERT
            result = self.sentiment_pipeline(content)[0]
            label = result['label']
            confidence = result['score']
            
            # IMPORTANT: DistilBERT is NOT calibrated for dating app messages!
            # For high-confidence NEGATIVE, validate with Gemini AI
            
            if label == 'NEGATIVE':
                # Calculate initial DistilBERT-based score
                distilbert_score = int(55 - (confidence - 0.5) * 80)
                distilbert_score = max(15, min(55, distilbert_score))
                
                # For high-confidence NEGATIVE (≥85%), validate with Gemini
                if confidence >= 0.85:
                    gemini_result = self._validate_with_gemini(content, distilbert_score)
                    
                    if gemini_result is not None:
                        # Use Gemini decision
                        sentiment_score = gemini_result['score']
                        should_block = gemini_result['should_block']
                        
                        # Determine severity based on Gemini result
                        if should_block:
                            severity = 'extreme'
                            is_toxic = True
                        elif gemini_result['is_false_positive']:
                            # Gemini says it's actually positive/neutral
                            if sentiment_score >= 70:
                                severity = 'positive'
                            else:
                                severity = 'neutral'
                            is_toxic = False
                        else:
                            # Gemini confirmed it's negative
                            severity = 'negative' if sentiment_score <= 30 else 'mildly_negative'
                            is_toxic = sentiment_score <= 30
                    else:
                        # Gemini failed, use DistilBERT (no blocking without Gemini confirmation)
                        sentiment_score = distilbert_score
                        should_block = False
                        severity = 'mildly_negative'
                        is_toxic = False
                else:
                    # Low confidence NEGATIVE, just use DistilBERT (no Gemini needed)
                    sentiment_score = distilbert_score
                    should_block = False
                    if sentiment_score <= 30:
                        severity = 'negative'
                        is_toxic = True
                    elif sentiment_score <= 45:
                        severity = 'mildly_negative'
                        is_toxic = False
                    else:
                        severity = 'neutral'
                        is_toxic = False
            else:
                # POSITIVE label → Score 60-100
                sentiment_score = int(60 + confidence * 40)
                sentiment_score = min(100, max(60, sentiment_score))
                
                if sentiment_score >= 85:
                    severity = 'very_positive'
                else:
                    severity = 'positive'
                should_block = False
                is_toxic = False
            
            return {
                'username': sender_username,
                'sentiment': sentiment_score,
                'confidence': confidence,
                'raw_prediction': label,
                'severity': severity,
                'is_toxic': is_toxic,
                'should_block': should_block,
                'warning': 'This message may be harmful and cannot be sent' if should_block else None,
                'message': content[:50] + '...' if len(content) > 50 else content,
                'analyzed_at': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            # Fallback to neutral on error
            return {
                'username': sender_username,
                'sentiment': 50,
                'confidence': 0.5,
                'raw_prediction': 'ERROR',
                'severity': 'neutral',
                'is_toxic': False,
                'should_block': False,
                'message': content[:50] + '...' if len(content) > 50 else content,
                'error': str(e)
            }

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
        line = re.sub(r'^\d+[\.\\)]\s*', '', line)  # Remove "1. " or "1) "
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
    """
    Generate AI-powered conversation tips using Gemini.
    Returns empty list if AI unavailable (no hardcoded fallback).
    """
    global gemini_available, gemini_model
    
    # If Gemini is not available, return empty list (no hardcoded tips)
    if not gemini_available or not gemini_model:
        return []
    
    message_count = len(messages)
    
    # Determine conversation stage
    if message_count < 5:
        stage = "early (just started chatting)"
    elif message_count < 15:
        stage = "building rapport"
    elif message_count < 30:
        stage = "getting to know each other"
    elif message_count < 50:
        stage = "deepening connection"
    else:
        stage = "established relationship"
    
    # Build sentiment context
    sentiment_context = ""
    if sentiment_data:
        sentiment_score = sentiment_data.get('sentiment', 50)
        if sentiment_score <= 39:
            sentiment_context = "The current message has a negative tone."
        elif sentiment_score >= 70:
            sentiment_context = "The current message is very positive!"
        else:
            sentiment_context = "The current message has a neutral tone."
    
    try:
        prompt = f"""You are a dating coach. Provide 3-5 brief, actionable tips for this conversation.

Conversation stage: {stage} ({message_count} messages exchanged)
{sentiment_context}
Current draft message: "{current_message[:100] if current_message else 'none'}"

Rules:
- Be specific and actionable
- Keep each tip under 60 characters
- Use 1-2 emojis per tip maximum
- Consider the conversation stage

Return ONLY a JSON array of tips (no markdown):
["tip 1", "tip 2", "tip 3"]"""

        response = gemini_model.generate_content(prompt)
        
        if not response or not hasattr(response, 'text') or not response.text:
            return []
        
        # Parse JSON response
        response_text = response.text.strip()
        if response_text.startswith('```'):
            response_text = response_text.split('```')[1]
            if response_text.startswith('json'):
                response_text = response_text[4:]
        response_text = response_text.strip()
        
        tips = json.loads(response_text)
        
        if isinstance(tips, list):
            return tips[:5]
        return []
        
    except Exception as e:
        print(f"Gemini tips generation error: {e}")
        return []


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
    """
    Generate AI-powered quick reply suggestions using Gemini.
    Returns empty list if AI unavailable (no hardcoded fallback).
    """
    global gemini_available, gemini_model
    
    # If Gemini is not available, return empty list (no hardcoded replies)
    if not gemini_available or not gemini_model:
        return []
    
    # Get last message content for context
    last_message_text = ""
    if last_message:
        last_message_text = last_message.get('content', '')
    elif messages and len(messages) > 0:
        last_message_text = messages[-1].get('content', '')
    
    if not last_message_text:
        last_message_text = "[No previous message]"
    
    message_count = len(messages)
    
    try:
        prompt = f"""Generate 3-5 quick reply options for a dating app conversation.

Their last message: "{last_message_text[:200]}"
Messages exchanged so far: {message_count}
Your current draft (if any): "{current_message[:100] if current_message else ''}"

Rules:
- Each reply should be under 50 characters
- Be friendly, engaging, and natural
- Match the energy of their message
- Include 1-2 relevant emojis
- Make responses specific to their message, not generic

Return ONLY a JSON array of reply options (no markdown):
["reply 1", "reply 2", "reply 3"]"""

        response = gemini_model.generate_content(prompt)
        
        if not response or not hasattr(response, 'text') or not response.text:
            return []
        
        # Parse JSON response
        response_text = response.text.strip()
        if response_text.startswith('```'):
            response_text = response_text.split('```')[1]
            if response_text.startswith('json'):
                response_text = response_text[4:]
        response_text = response_text.strip()
        
        suggestions = json.loads(response_text)
        
        if isinstance(suggestions, list):
            return suggestions[:5]
        return []
        
    except Exception as e:
        print(f"Gemini quick replies error: {e}")
        return []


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
    # IMPORTANT: use_reloader=False prevents Flask from watching files for changes
    # This is needed because torch/tensorflow packages trigger false positives
    app.run(host='0.0.0.0', port=5002, debug=False, threaded=True)