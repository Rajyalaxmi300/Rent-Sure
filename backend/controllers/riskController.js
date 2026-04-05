const RiskAssessment = require('../models/riskModel');
const KYC = require('../models/kycModel');
const User = require('../models/userModel');
const axios = require('axios');

// @desc    Generate a risk assessment for a tenant using ML Service
// @route   POST /api/risk/assess
// @access  Private (Tenant only)
const assessRisk = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user || user.role !== 'tenant') {
            return res.status(403).json({ message: 'Access denied. Tenants only.' });
        }

        // Feature payload expected from frontend
        const {
            age,
            monthly_income,
            employment_type,
            credit_score,
            past_rental_defaults,
            city_tier
        } = req.body;

        // Fallback or validation
        if (age === undefined) {
             return res.status(400).json({ message: 'Missing required ML features for risk assessment' });
        }

        let mlData;
        try {
            // Call FastAPI Service
            const mlResponse = await axios.post('http://localhost:8000/predict-risk', {
                age: Number(age),
                monthly_income: Number(monthly_income),
                employment_type: String(employment_type),
                credit_score: Number(credit_score),
                past_rental_defaults: Number(past_rental_defaults),
                city_tier: Number(city_tier)
            });
            mlData = mlResponse.data;
        } catch (mlError) {
            console.error('ML Service Error. Using fallback mechanics.', mlError.message);
            // Fallback mechanic
            const fallbackScore = credit_score < 600 || past_rental_defaults > 0 ? 0.85 : 0.20;
            const fallbackCategory = fallbackScore > 0.5 ? 'HIGH' : 'LOW';
            mlData = { risk_score: fallbackScore, risk_category: fallbackCategory };
        }

        // Map continuous ML score (0-1) to UI percentage 0-100 for legacy RiskAssessment compatibility
        // ML score 0 = Low Risk, 1 = High Risk
        // UI expects higher score = higher risk
        const outScore100 = Math.round(mlData.risk_score * 100) || 50;
        
        // Ensure string case compatibility ('low', 'medium', 'high')
        const levelOut = mlData.risk_category.toLowerCase();

        // 1. Save to RiskAssessment Table
        const assessment = await RiskAssessment.create(req.user.id, outScore100, levelOut);
        
        // 2. Update Users table with ML fields natively natively
        await User.updateRiskProfile(req.user.id, mlData.risk_score, mlData.risk_category);

        const kyc = await KYC.findByUserId(req.user.id);

        res.status(201).json({
            ...assessment,
            ml_risk_score: mlData.risk_score,
            ml_risk_category: mlData.risk_category,
            kyc_status: kyc ? kyc.status : 'not_submitted',
        });
    } catch (error) {
        console.error('Error in assessRisk:', error);
        res.status(500).json({ message: 'Server error during risk assessment' });
    }
};

// @desc    Get the latest risk assessment for the logged-in tenant
// @route   GET /api/risk/me
// @access  Private
const getMyRisk = async (req, res) => {
    try {
        const assessment = await RiskAssessment.findByTenantId(req.user.id);
        if (!assessment) {
            return res.status(404).json({ message: 'No risk assessment found. Please request one.' });
        }
        res.status(200).json(assessment);
    } catch (error) {
        console.error('Error in getMyRisk:', error);
        res.status(500).json({ message: 'Server error fetching risk assessment' });
    }
};

// @desc    Get risk assessment history
// @route   GET /api/risk/history
// @access  Private
const getRiskHistory = async (req, res) => {
    try {
        const assessments = await RiskAssessment.findAllByTenantId(req.user.id);
        res.status(200).json(assessments);
    } catch (error) {
        console.error('Error in getRiskHistory:', error);
        res.status(500).json({ message: 'Server error fetching risk history' });
    }
};

module.exports = {
    assessRisk,
    getMyRisk,
    getRiskHistory,
};
