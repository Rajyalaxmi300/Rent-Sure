"""
main.py — Rent-Sure ML Service v2
===================================
Endpoints:
  POST /predict-risk    — Tenant risk scoring (Random Forest)
  POST /analyze-claim   — Claim image damage analysis (Pillow + RF, no PyTorch needed)

Image analysis uses 12 statistical image features extracted with Pillow + numpy.
The same 12 features are used during model training (train_claim_model.py).
"""

import io
import os
import pickle
import math

import numpy as np
import pandas as pd

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ── Optional Pillow ──────────────────────────────────────────────────────────
try:
    from PIL import Image, ImageFilter
    PIL_AVAILABLE = True
except ImportError:
    PIL_AVAILABLE = False
    print("⚠️  Pillow not installed. Run: pip install Pillow")

# ── App ──────────────────────────────────────────────────────────────────────
app = FastAPI(title="Rent-Sure ML Service", version="2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Load risk-scoring model ───────────────────────────────────────────────────
try:
    with open('model/model.pkl', 'rb') as f:
        risk_model = pickle.load(f)
    print("✅ Risk model (model.pkl) loaded.")
except Exception:
    risk_model = None
    print("⚠️  Risk model not found — run python train.py first.")

# ── Load claim classifier ─────────────────────────────────────────────────────
try:
    with open('model/claim_classifier.pkl', 'rb') as f:
        claim_data = pickle.load(f)
        claim_pipeline = claim_data['pipeline']
        claim_classes  = claim_data['classes']   # ['no_damage','minor_damage','major_damage']
    print("✅ Claim classifier (claim_classifier.pkl) loaded.")
except Exception:
    claim_pipeline = None
    claim_classes  = ['no_damage', 'minor_damage', 'major_damage']
    print("⚠️  Claim classifier not found — run python train_claim_model.py first.")


# ════════════════════════════════════════════════════════════════════════════
#  IMAGE FEATURE EXTRACTION  (12 features, Pillow + numpy only)
# ════════════════════════════════════════════════════════════════════════════

def extract_image_features(image_bytes: bytes) -> np.ndarray:
    """
    Extract 12 statistical image features used for damage classification.
    These MUST match the synthetic feature distributions in train_claim_model.py.

    Returns shape (1, 12).
    """
    img = Image.open(io.BytesIO(image_bytes)).convert('RGB')
    img = img.resize((224, 224), Image.LANCZOS)
    arr = np.array(img, dtype=np.float32) / 255.0   # [224, 224, 3]

    # 1-2. Brightness
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    brightness_mean = float(gray.mean())
    brightness_std  = float(gray.std())

    # 3-8. Per-channel stats
    r_mean = float(arr[:, :, 0].mean())
    g_mean = float(arr[:, :, 1].mean())
    b_mean = float(arr[:, :, 2].mean())
    r_std  = float(arr[:, :, 0].std())
    g_std  = float(arr[:, :, 1].std())
    b_std  = float(arr[:, :, 2].std())

    # 9. Edge density (Pillow FIND_EDGES on grayscale)
    gray_img   = img.convert('L')
    edges      = gray_img.filter(ImageFilter.FIND_EDGES)
    edge_arr   = np.array(edges, dtype=np.float32) / 255.0
    edge_density = float((edge_arr > 0.15).mean())

    # 10-11. Saturation (HSV-style, computed from RGB without extra libs)
    cmax = np.max(arr, axis=2)
    cmin = np.min(arr, axis=2)
    delta = cmax - cmin
    saturation = np.where(cmax > 1e-8, delta / (cmax + 1e-8), 0.0)
    sat_mean = float(saturation.mean())
    sat_std  = float(saturation.std())

    # 12. Dark pixel ratio
    dark_ratio = float((gray < 0.20).mean())

    feat = np.array([
        brightness_mean, brightness_std,
        r_mean, g_mean, b_mean,
        r_std,  g_std,  b_std,
        edge_density,
        sat_mean, sat_std,
        dark_ratio,
    ], dtype=np.float32).reshape(1, -1)

    return feat


def compute_image_entropy(image_bytes: bytes) -> float:
    """
    Normalized grayscale histogram entropy → fraud heuristic.
    High entropy = complex/chaotic image (real damage).
    Low entropy  = uniform/stock image (possibly fraudulent).
    """
    try:
        img   = Image.open(io.BytesIO(image_bytes)).convert('L')
        hist  = img.histogram()
        total = sum(hist)
        probs = [h / total for h in hist if h > 0]
        entropy = -sum(p * math.log2(p) for p in probs)
        return min(entropy / 8.0, 1.0)   # theoretical max = 8 bits
    except Exception:
        return 0.5


def assess_fraud_risk(confidence: float, entropy: float, predicted_class: str) -> str:
    """
    Heuristic fraud scoring:
    - Low-entropy image + damage claim  → HIGH (stock / screenshot)
    - Low confidence + damage claim     → MEDIUM (uncertain)
    - High damage + medium entropy      → MEDIUM
    - Otherwise                         → LOW
    """
    if entropy < 0.35 and predicted_class in ('minor_damage', 'major_damage'):
        return 'HIGH'
    if confidence < 0.52 and predicted_class != 'no_damage':
        return 'MEDIUM'
    if entropy < 0.55 and predicted_class == 'major_damage' and confidence < 0.75:
        return 'MEDIUM'
    return 'LOW'


SEVERITY_MAP = {
    'no_damage':    'NONE',
    'minor_damage': 'LOW',
    'major_damage': 'HIGH',
}


# ════════════════════════════════════════════════════════════════════════════
#  ENDPOINT: POST /analyze-claim
# ════════════════════════════════════════════════════════════════════════════

@app.post("/analyze-claim")
async def analyze_claim(image: UploadFile = File(...)):
    """
    Accept a JPG/PNG/WebP damage evidence image.
    Returns damage detection, severity, confidence, and fraud risk.
    """
    if not PIL_AVAILABLE:
        raise HTTPException(status_code=500,
                            detail="Pillow not installed on the ML server. Run: pip install Pillow")

    # Lenient content-type check (also fall back to filename extension)
    ct  = (image.content_type or '').lower()
    fn  = (image.filename or '').lower()
    ok_types = ('image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/octet-stream')
    ok_exts  = ('.jpg', '.jpeg', '.png', '.webp')

    if ct not in ok_types and not any(fn.endswith(e) for e in ok_exts):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ct}'. Please upload a JPG or PNG image."
        )

    image_bytes = await image.read()
    if len(image_bytes) < 200:
        raise HTTPException(status_code=400, detail="Image is empty or too small.")

    try:
        # 1. Feature extraction
        features = extract_image_features(image_bytes)

        # 2. Classification
        if claim_pipeline is not None:
            probs          = claim_pipeline.predict_proba(features)[0]
            pred_idx       = int(np.argmax(probs))
            confidence     = float(probs[pred_idx])
            predicted_class = claim_classes[pred_idx]
        else:
            # Fallback when model file missing
            probs           = np.array([0.2, 0.5, 0.3])
            pred_idx        = 1
            confidence      = 0.50
            predicted_class = 'minor_damage'

        # 3. Entropy (fraud heuristic)
        entropy    = compute_image_entropy(image_bytes)
        fraud_risk = assess_fraud_risk(confidence, entropy, predicted_class)

        damage_detected = predicted_class != 'no_damage'
        severity_out    = SEVERITY_MAP.get(predicted_class, 'NONE')

        return {
            "damage_detected": damage_detected,
            "confidence":      round(confidence, 4),
            "severity":        severity_out,
            "fraud_risk":      fraud_risk,
            "details": {
                "p_no_damage":    round(float(probs[0]), 4),
                "p_minor_damage": round(float(probs[1]), 4),
                "p_major_damage": round(float(probs[2]), 4),
                "image_entropy":  round(entropy, 4),
            }
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")


# ════════════════════════════════════════════════════════════════════════════
#  ENDPOINT: POST /predict-risk  (existing, unchanged)
# ════════════════════════════════════════════════════════════════════════════

class TenantData(BaseModel):
    age:                  int
    monthly_income:       float
    employment_type:      str   # 'student' | 'salaried' | 'self-employed'
    credit_score:         int
    past_rental_defaults: int
    city_tier:            int


def employment_to_num(emp_type: str) -> int:
    return {'student': 0, 'salaried': 1, 'self-employed': 2}.get(emp_type.lower(), 1)


@app.post("/predict-risk")
def predict_risk(data: TenantData):
    if not risk_model:
        raise HTTPException(status_code=500,
                            detail="Risk model not found. Run: python train.py")
    try:
        features = pd.DataFrame([{
            'age':                  data.age,
            'monthly_income':       data.monthly_income,
            'employment_type':      employment_to_num(data.employment_type),
            'credit_score':         data.credit_score,
            'past_rental_defaults': data.past_rental_defaults,
            'city_tier':            data.city_tier,
        }])
        pred_class = risk_model.predict(features)[0]
        probs      = risk_model.predict_proba(features)[0]
        risk_score = probs[0] + (probs[1] * 0.5)
        category   = {0: "HIGH", 1: "MEDIUM", 2: "LOW"}.get(pred_class, "MEDIUM")

        return {
            "risk_score":    round(float(risk_score), 2),
            "risk_category": category,
            "details": {
                "p_high":   round(float(probs[0]), 2),
                "p_medium": round(float(probs[1]), 2),
                "p_low":    round(float(probs[2]), 2),
            }
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


# ── Health check ─────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {
        "status": "ok",
        "risk_model":   risk_model is not None,
        "claim_model":  claim_pipeline is not None,
        "pillow":       PIL_AVAILABLE,
    }
