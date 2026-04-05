import os
import pickle
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score

# Ensure model directory exists
os.makedirs('model', exist_ok=True)

def generate_synthetic_data(num_samples=5000):
    np.random.seed(42)
    
    # Generate features
    age = np.random.randint(18, 65, num_samples)
    monthly_income = np.random.randint(10000, 150000, num_samples)
    # employment_type: 0=student, 1=salaried, 2=self-employed
    employment_type = np.random.choice([0, 1, 2], num_samples, p=[0.1, 0.7, 0.2])
    credit_score = np.random.randint(300, 850, num_samples)
    past_rental_defaults = np.random.randint(0, 5, num_samples)
    # city_tier: 1, 2, 3
    city_tier = np.random.choice([1, 2, 3], num_samples, p=[0.4, 0.4, 0.2])

    df = pd.DataFrame({
        'age': age,
        'monthly_income': monthly_income,
        'employment_type': employment_type,
        'credit_score': credit_score,
        'past_rental_defaults': past_rental_defaults,
        'city_tier': city_tier
    })

    # Define a target heuristic to generate labels
    # High risk if: low credit score OR high past defaults OR (low income AND self-employed)
    # Low risk if: high credit score AND no past defaults AND good income
    
    risk_labels = []
    for _, row in df.iterrows():
        score = 0
        
        # Credit Score component (up to 40)
        if row['credit_score'] > 750: score += 40
        elif row['credit_score'] > 650: score += 20
        elif row['credit_score'] < 500: score -= 20
        
        # Defaults (up to 30)
        if row['past_rental_defaults'] == 0: score += 30
        elif row['past_rental_defaults'] == 1: score += 10
        else: score -= 40
        
        # Income / Employment (up to 30)
        if row['employment_type'] == 1 and row['monthly_income'] > 50000: score += 30
        elif row['employment_type'] == 0 and row['monthly_income'] < 20000: score -= 10
        else: score += 10
        
        # Mapping Score to Labels: 0=High, 1=Medium, 2=Low
        if score < 20:
            risk_labels.append(0) # High Risk
        elif score < 60:
            risk_labels.append(1) # Medium Risk
        else:
            risk_labels.append(2) # Low Risk
            
    df['risk_class'] = risk_labels
    return df

def train_model():
    print("Generating synthetic data (5000 rows)...")
    df = generate_synthetic_data(5000)
    
    X = df.drop('risk_class', axis=1)
    y = df['risk_class']
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    print("Training Random Forest Classifier...")
    # Train random forest model
    clf = RandomForestClassifier(n_estimators=100, random_state=42, max_depth=10)
    clf.fit(X_train, y_train)
    
    # Evaluate
    preds = clf.predict(X_test)
    accuracy = accuracy_score(y_test, preds)
    print(f"Model trained successfully. Accuracy on test set: {accuracy * 100:.2f}%")
    
    # Save model
    model_path = 'model/model.pkl'
    with open(model_path, 'wb') as f:
        pickle.dump(clf, f)
        
    print(f"Model saved to {model_path}")

if __name__ == "__main__":
    train_model()
