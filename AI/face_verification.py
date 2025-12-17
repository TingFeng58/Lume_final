"""
Face Verification Service for Lumé Dating App
Uses DeepFace for face detection, embedding extraction, and comparison
Runs on port 5003
"""

import os
import io
import base64
import json
import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
from PIL import Image
import logging
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# DeepFace will be imported lazily to speed up startup
deepface = None
FACE_MODEL = os.getenv('FACE_MODEL', 'Facenet512')  # Options: VGG-Face, Facenet, Facenet512, OpenFace, DeepFace, DeepID, Dlib, ArcFace
DETECTOR_BACKEND = os.getenv('DETECTOR_BACKEND', 'retinaface')  # retinaface is more accurate than opencv

# Thresholds - lowered for better same-person matching
SIMILARITY_THRESHOLD = float(os.getenv('SIMILARITY_THRESHOLD', '0.50'))
AUTO_APPROVE_THRESHOLD = float(os.getenv('AUTO_APPROVE_THRESHOLD', '0.55'))
AUTO_REJECT_THRESHOLD = float(os.getenv('AUTO_REJECT_THRESHOLD', '0.30'))

def get_deepface():
    """Lazy load DeepFace to speed up startup"""
    global deepface
    if deepface is None:
        from deepface import DeepFace
        deepface = DeepFace
        logger.info(f"DeepFace loaded with model: {FACE_MODEL}, detector: {DETECTOR_BACKEND}")
    return deepface

def decode_base64_image(base64_string: str) -> np.ndarray:
    """Decode base64 image to numpy array"""
    # Remove data URL prefix if present
    if ',' in base64_string:
        base64_string = base64_string.split(',')[1]
    
    image_data = base64.b64decode(base64_string)
    image = Image.open(io.BytesIO(image_data))
    
    # Convert to RGB if necessary
    if image.mode != 'RGB':
        image = image.convert('RGB')
    
    return np.array(image)

def image_to_base64(image: np.ndarray) -> str:
    """Convert numpy array to base64 string"""
    pil_image = Image.fromarray(image.astype('uint8'))
    buffer = io.BytesIO()
    pil_image.save(buffer, format='JPEG', quality=85)
    return base64.b64encode(buffer.getvalue()).decode('utf-8')

@app.route('/api/face/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'service': 'face-verification',
        'model': FACE_MODEL,
        'detector': DETECTOR_BACKEND
    })

@app.route('/api/face/detect', methods=['POST'])
def detect_face():
    """
    Detect if an image contains a valid face
    
    Request body:
    {
        "image": "base64_encoded_image"
    }
    
    Response:
    {
        "success": true,
        "hasFace": true,
        "faceCount": 1,
        "faceRegion": {"x": 10, "y": 20, "w": 100, "h": 100}
    }
    """
    try:
        data = request.get_json()
        if not data or 'image' not in data:
            return jsonify({'success': False, 'error': 'No image provided'}), 400
        
        image = decode_base64_image(data['image'])
        df = get_deepface()
        
        # Try multiple detectors for robustness
        faces = None
        detectors_to_try = [DETECTOR_BACKEND, 'opencv', 'ssd', 'mtcnn']
        
        for detector in detectors_to_try:
            try:
                faces = df.extract_faces(
                    img_path=image,
                    detector_backend=detector,
                    enforce_detection=False
                )
                if faces and len(faces) > 0:
                    logger.info(f"Face detected using {detector} backend")
                    break
            except Exception as e:
                logger.warning(f"Detector {detector} failed: {str(e)}")
                continue
        
        if not faces or len(faces) == 0:
            return jsonify({
                'success': True,
                'hasFace': False,
                'faceCount': 0,
                'message': 'No face detected in the image'
            })
        
        # Get the first (primary) face
        primary_face = faces[0]
        face_region = primary_face.get('facial_area', {})
        confidence = primary_face.get('confidence', 0)
        
        return jsonify({
            'success': True,
            'hasFace': True,
            'faceCount': len(faces),
            'confidence': float(confidence) if confidence else 0,
            'faceRegion': {
                'x': int(face_region.get('x', 0)),
                'y': int(face_region.get('y', 0)),
                'w': int(face_region.get('w', 0)),
                'h': int(face_region.get('h', 0))
            }
        })
        
    except Exception as e:
        logger.error(f"Error detecting face: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/face/extract-embedding', methods=['POST'])
def extract_embedding():
    """
    Extract face embedding from an image
    
    Request body:
    {
        "image": "base64_encoded_image"
    }
    
    Response:
    {
        "success": true,
        "embedding": [0.1, 0.2, ...],  // 512-dim vector for Facenet512
        "faceRegion": {"x": 10, "y": 20, "w": 100, "h": 100}
    }
    """
    try:
        data = request.get_json()
        if not data or 'image' not in data:
            return jsonify({'success': False, 'error': 'No image provided'}), 400
        
        logger.info("Extracting embedding from image...")
        image = decode_base64_image(data['image'])
        logger.info(f"Image decoded successfully. Shape: {image.shape}")
        df = get_deepface()
        
        # Try multiple approaches for maximum compatibility
        # Start with faster, more lenient detectors first
        detectors_to_try = ['opencv', 'ssd', 'skip']
        embeddings = None
        last_error = None
        successful_detector = None
        
        for detector in detectors_to_try:
            try:
                logger.info(f"Trying detector: {detector}")
                
                # Use a very permissive approach
                embeddings = df.represent(
                    img_path=image,
                    model_name=FACE_MODEL,
                    detector_backend=detector,
                    enforce_detection=False,  # Don't throw if no face
                    align=True if detector != 'skip' else False
                )
                
                logger.info(f"Detector {detector} returned {len(embeddings) if embeddings else 0} results")
                
                if embeddings and len(embeddings) > 0:
                    # Check if we got a valid embedding
                    if embeddings[0].get('embedding') and len(embeddings[0].get('embedding', [])) > 0:
                        successful_detector = detector
                        logger.info(f"Successfully extracted embedding using {detector}")
                        break
                    else:
                        logger.warning(f"Detector {detector} returned empty embedding")
            except Exception as e:
                last_error = e
                logger.warning(f"Detector {detector} failed: {str(e)}")
                continue
        
        if not embeddings or len(embeddings) == 0 or not embeddings[0].get('embedding'):
            error_msg = 'Could not extract facial features from the image.'
            if last_error:
                error_msg += f' Last error: {str(last_error)}'
            logger.error(error_msg)
            return jsonify({
                'success': False,
                'error': error_msg
            }), 400
        
        primary_embedding = embeddings[0]
        embedding_vector = primary_embedding.get('embedding', [])
        face_region = primary_embedding.get('facial_area', {})
        
        logger.info(f"Embedding extracted successfully. Dimension: {len(embedding_vector)}")
        
        return jsonify({
            'success': True,
            'embedding': embedding_vector,
            'embeddingDimension': len(embedding_vector),
            'faceRegion': {
                'x': int(face_region.get('x', 0)),
                'y': int(face_region.get('y', 0)),
                'w': int(face_region.get('w', 0)),
                'h': int(face_region.get('h', 0))
            }
        })
        
    except Exception as e:
        logger.error(f"Error extracting embedding: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/face/compare', methods=['POST'])
def compare_faces():
    """
    Compare two face images or embeddings
    
    Request body (option 1 - images):
    {
        "image1": "base64_encoded_image",
        "image2": "base64_encoded_image"
    }
    
    Request body (option 2 - embedding + image):
    {
        "referenceEmbedding": [0.1, 0.2, ...],
        "image": "base64_encoded_image"
    }
    
    Response:
    {
        "success": true,
        "verified": true,
        "similarity": 0.87,
        "distance": 0.13,
        "threshold": 0.75,
        "action": "auto_approve" | "manual_review" | "auto_reject"
    }
    """
    try:
        data = request.get_json()
        logger.info("Compare endpoint called")
        df = get_deepface()
        
        similarity = 0.0
        
        # Option 1: Compare two images
        if 'image1' in data and 'image2' in data:
            image1 = decode_base64_image(data['image1'])
            image2 = decode_base64_image(data['image2'])
            
            result = df.verify(
                img1_path=image1,
                img2_path=image2,
                model_name=FACE_MODEL,
                detector_backend=DETECTOR_BACKEND,
                enforce_detection=True
            )
            
            distance = result.get('distance', 1.0)
            # Convert distance to similarity (0-1 scale)
            # For cosine distance: similarity = 1 - distance
            similarity = max(0, 1 - distance)
            
        # Option 2: Compare embedding with image
        elif 'referenceEmbedding' in data and 'image' in data:
            reference_embedding = np.array(data['referenceEmbedding'])
            image = decode_base64_image(data['image'])
            
            # Extract embedding from the new image with robust detection
            embeddings = None
            for detector in [DETECTOR_BACKEND, 'opencv', 'ssd']:
                try:
                    embeddings = df.represent(
                        img_path=image,
                        model_name=FACE_MODEL,
                        detector_backend=detector,
                        enforce_detection=False
                    )
                    if embeddings and len(embeddings) > 0:
                        break
                except Exception:
                    continue
            
            if not embeddings or len(embeddings) == 0:
                return jsonify({
                    'success': False,
                    'error': 'No face detected in the uploaded image'
                }), 400
            
            uploaded_embedding = np.array(embeddings[0]['embedding'])
            
            # Calculate cosine similarity
            dot_product = np.dot(reference_embedding, uploaded_embedding)
            norm1 = np.linalg.norm(reference_embedding)
            norm2 = np.linalg.norm(uploaded_embedding)
            
            if norm1 > 0 and norm2 > 0:
                similarity = float(dot_product / (norm1 * norm2))
                # Convert from [-1, 1] to [0, 1] if needed
                similarity = (similarity + 1) / 2 if similarity < 0 else similarity
            else:
                similarity = 0.0
        else:
            return jsonify({
                'success': False,
                'error': 'Invalid request. Provide either (image1, image2) or (referenceEmbedding, image)'
            }), 400
        
        # Determine action based on thresholds
        logger.info(f"Comparison: Similarity={similarity:.4f}, AutoApprove={AUTO_APPROVE_THRESHOLD}, Similarity={SIMILARITY_THRESHOLD}")
        
        if similarity >= AUTO_APPROVE_THRESHOLD:
            action = 'auto_approve'
            logger.info(f"ACTION: AUTO_APPROVE (similarity {similarity:.4f} >= threshold {AUTO_APPROVE_THRESHOLD})")
        elif similarity >= SIMILARITY_THRESHOLD:
            action = 'manual_review'  # High enough but not auto-approve
            logger.info(f"ACTION: MANUAL_REVIEW (similarity {similarity:.4f} >= threshold {SIMILARITY_THRESHOLD})")
        elif similarity >= AUTO_REJECT_THRESHOLD:
            action = 'manual_review'
            logger.info(f"ACTION: MANUAL_REVIEW (similarity {similarity:.4f} >= reject threshold {AUTO_REJECT_THRESHOLD})")
        else:
            action = 'auto_reject'
            logger.info(f"ACTION: AUTO_REJECT (similarity {similarity:.4f} < {AUTO_REJECT_THRESHOLD})")
        
        return jsonify({
            'success': True,
            'verified': similarity >= SIMILARITY_THRESHOLD,
            'similarity': round(similarity, 4),
            'percentage': round(similarity * 100, 2),
            'thresholds': {
                'autoApprove': AUTO_APPROVE_THRESHOLD,
                'similarity': SIMILARITY_THRESHOLD,
                'autoReject': AUTO_REJECT_THRESHOLD
            },
            'action': action
        })
        
    except Exception as e:
        logger.error(f"Error comparing faces: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/face/compare-embeddings', methods=['POST'])
def compare_embeddings():
    """
    Compare two embeddings directly (faster, no image processing)
    
    Request body:
    {
        "embedding1": [0.1, 0.2, ...],
        "embedding2": [0.1, 0.2, ...]
    }
    
    Response:
    {
        "success": true,
        "similarity": 0.87,
        "verified": true,
        "action": "auto_approve"
    }
    """
    try:
        data = request.get_json()
        
        if 'embedding1' not in data or 'embedding2' not in data:
            return jsonify({
                'success': False,
                'error': 'Both embedding1 and embedding2 are required'
            }), 400
        
        emb1 = np.array(data['embedding1'])
        emb2 = np.array(data['embedding2'])
        
        # Calculate cosine similarity
        dot_product = np.dot(emb1, emb2)
        norm1 = np.linalg.norm(emb1)
        norm2 = np.linalg.norm(emb2)
        
        if norm1 > 0 and norm2 > 0:
            similarity = float(dot_product / (norm1 * norm2))
            # Ensure similarity is in [0, 1] range
            similarity = max(0, min(1, similarity))
        else:
            similarity = 0.0
        
        # Determine action
        if similarity >= AUTO_APPROVE_THRESHOLD:
            action = 'auto_approve'
        elif similarity >= SIMILARITY_THRESHOLD:
            action = 'manual_review'
        elif similarity >= AUTO_REJECT_THRESHOLD:
            action = 'manual_review'
        else:
            action = 'auto_reject'
        
        return jsonify({
            'success': True,
            'verified': similarity >= SIMILARITY_THRESHOLD,
            'similarity': round(similarity, 4),
            'percentage': round(similarity * 100, 2),
            'action': action
        })
        
    except Exception as e:
        logger.error(f"Error comparing embeddings: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

if __name__ == '__main__':
    port = int(os.getenv('FACE_SERVICE_PORT', 5003))
    debug = os.getenv('FLASK_DEBUG', 'False').lower() == 'true'
    
    logger.info(f"Starting Face Verification Service on port {port}")
    logger.info(f"Model: {FACE_MODEL}, Detector: {DETECTOR_BACKEND}")
    logger.info(f"Thresholds - Auto Approve: {AUTO_APPROVE_THRESHOLD}, Similarity: {SIMILARITY_THRESHOLD}, Auto Reject: {AUTO_REJECT_THRESHOLD}")
    
    app.run(host='0.0.0.0', port=port, debug=debug)
