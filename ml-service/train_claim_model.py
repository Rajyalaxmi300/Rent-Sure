"""
train_claim_model.py
====================
Trains a RandomForest damage-severity classifier using 12 image statistical features.
NO deep learning (no PyTorch) required — only numpy + scikit-learn.

Features extracted from real images at inference time (same 12 features):
  [brightness_mean, brightness_std,
   r_mean, g_mean, b_mean,
   r_std,  g_std,  b_std,
   edge_density, sat_mean, sat_std, dark_ratio]

Synthetic generation rules (calibrated to real property images):
  no_damage    → bright, uniform, low edges, few dark spots
  minor_damage → medium brightness, some edges, moderate dark areas
  major_damage → dark, high edge density, many dark spots (cracks/burns/floods)
"""

import os
import pickle
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

os.makedirs('model', exist_ok=True)

CLASSES = ['no_damage', 'minor_damage', 'major_damage']
N_PER_CLASS = 1500
SEED = 42
np.random.seed(SEED)


def generate_synthetic_data():
    """
    Generate synthetic 12-dim feature vectors matching the real extraction in main.py.
    Each class has statistically distinct feature distributions.
    """
    X, y = [], []

    # ── Class 0: no_damage ─────────────────────────────────────────────────
    # Clean rooms: high brightness, low variation, sparse edges, minimal dark spots
    for _ in range(N_PER_CLASS):
        bm  = np.random.uniform(0.50, 0.88)   # brightness_mean
        bs  = np.random.uniform(0.03, 0.13)   # brightness_std
        rm  = np.random.uniform(0.48, 0.85)   # r_mean
        gm  = np.random.uniform(0.46, 0.82)   # g_mean
        bm2 = np.random.uniform(0.44, 0.80)   # b_mean
        rs  = np.random.uniform(0.03, 0.10)   # r_std
        gs  = np.random.uniform(0.03, 0.10)   # g_std
        bs2 = np.random.uniform(0.03, 0.09)   # b_std
        ed  = np.random.uniform(0.004, 0.055) # edge_density
        sm  = np.random.uniform(0.18, 0.48)   # sat_mean
        ss  = np.random.uniform(0.05, 0.14)   # sat_std
        dr  = np.random.uniform(0.000, 0.035) # dark_ratio
        X.append([bm, bs, rm, gm, bm2, rs, gs, bs2, ed, sm, ss, dr])
        y.append(0)

    # ── Class 1: minor_damage ──────────────────────────────────────────────
    # Water stains, scratches, minor cracks: moderate brightness, some edges
    for _ in range(N_PER_CLASS):
        bm  = np.random.uniform(0.33, 0.65)
        bs  = np.random.uniform(0.09, 0.22)
        rm  = np.random.uniform(0.28, 0.62)
        gm  = np.random.uniform(0.26, 0.58)
        bm2 = np.random.uniform(0.24, 0.55)
        rs  = np.random.uniform(0.08, 0.18)
        gs  = np.random.uniform(0.07, 0.17)
        bs2 = np.random.uniform(0.06, 0.16)
        ed  = np.random.uniform(0.045, 0.155)
        sm  = np.random.uniform(0.11, 0.36)
        ss  = np.random.uniform(0.07, 0.20)
        dr  = np.random.uniform(0.018, 0.115)
        X.append([bm, bs, rm, gm, bm2, rs, gs, bs2, ed, sm, ss, dr])
        y.append(1)

    # ── Class 2: major_damage ──────────────────────────────────────────────
    # Structural damage, burns, floods: dark, high edges, large dark patches
    for _ in range(N_PER_CLASS):
        bm  = np.random.uniform(0.08, 0.40)
        bs  = np.random.uniform(0.14, 0.31)
        rm  = np.random.uniform(0.08, 0.42)
        gm  = np.random.uniform(0.06, 0.38)
        bm2 = np.random.uniform(0.05, 0.35)
        rs  = np.random.uniform(0.11, 0.26)
        gs  = np.random.uniform(0.09, 0.23)
        bs2 = np.random.uniform(0.07, 0.21)
        ed  = np.random.uniform(0.13, 0.42)
        sm  = np.random.uniform(0.03, 0.21)
        ss  = np.random.uniform(0.03, 0.17)
        dr  = np.random.uniform(0.11, 0.48)
        X.append([bm, bs, rm, gm, bm2, rs, gs, bs2, ed, sm, ss, dr])
        y.append(2)

    return np.array(X, dtype=np.float32), np.array(y)


def train():
    print("=" * 60)
    print("  Rent-Sure: Claim Image Damage Classifier (RF)")
    print("=" * 60)

    X, y = generate_synthetic_data()
    total = len(X)
    print(f"Generated {total} synthetic samples ({N_PER_CLASS} per class)")
    print(f"Feature dim: {X.shape[1]}")

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=SEED, stratify=y
    )

    pipeline = Pipeline([
        ('scaler', StandardScaler()),
        ('clf', RandomForestClassifier(
            n_estimators=200,
            max_depth=12,
            min_samples_leaf=3,
            class_weight='balanced',
            random_state=SEED,
            n_jobs=-1
        ))
    ])

    print("\nTraining RandomForest...")
    pipeline.fit(X_train, y_train)

    y_pred = pipeline.predict(X_test)
    print("\nClassification Report (Test Set):")
    print(classification_report(y_test, y_pred, target_names=CLASSES))

    model_path = 'model/claim_classifier.pkl'
    with open(model_path, 'wb') as f:
        pickle.dump({'pipeline': pipeline, 'classes': CLASSES}, f)

    print(f"✅ Claim classifier saved to '{model_path}'")


if __name__ == '__main__':
    train()
