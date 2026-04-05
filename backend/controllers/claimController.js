const Claim = require('../models/claimModel');
const Policy = require('../models/policyModel');
const Property = require('../models/propertyModel');
const User = require('../models/userModel');
const axios = require('axios');
const fs = require('fs');
const FormData = require('form-data');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

// ── Helper: call the ML image analysis service ────────────────────────────────
const analyzeClaimImage = async (filePath, mimetype) => {
    try {
        const formData = new FormData();
        formData.append('image', fs.createReadStream(filePath), {
            contentType: mimetype,
            filename: require('path').basename(filePath),
        });

        const response = await axios.post(`${ML_SERVICE_URL}/analyze-claim`, formData, {
            headers: formData.getHeaders(),
            timeout: 30000,  // 30s timeout (model may be slow first call)
        });

        return response.data;
    } catch (err) {
        console.error('⚠️  ML image service unavailable:', err.message);
        return null;  // graceful fallback — claim still proceeds
    }
};

// @desc    File a new claim against a policy (with optional image analysis)
// @route   POST /api/claims  (multipart/form-data)
// @access  Private (Landlord only)
const fileClaim = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user || user.role !== 'landlord') {
            // Clean up uploaded file if role check fails
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(403).json({ message: 'Access denied. Landlords only.' });
        }

        const { policy_id, description, evidence_url, claim_amount } = req.body;

        if (!policy_id || !description || !claim_amount) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(400).json({ message: 'Please provide policy_id, description, and claim_amount' });
        }

        // Verify the policy exists and is linked to the landlord's property
        const policy = await Policy.findById(policy_id);
        if (!policy) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(404).json({ message: 'Policy not found' });
        }

        const property = await Property.findById(policy.property_id);
        if (!property || property.owner_id !== req.user.id) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(403).json({ message: 'This policy is not linked to any of your properties' });
        }

        if (policy.status !== 'active') {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(400).json({ message: 'Can only file claims against active policies' });
        }

        if (parseFloat(claim_amount) > parseFloat(policy.coverage_amount)) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(400).json({ message: 'Claim amount exceeds policy coverage of ' + policy.coverage_amount });
        }

        // ── AI Image Analysis ──────────────────────────────────────────────────
        let aiData = {};
        let imagePath = null;

        if (req.file) {
            imagePath = req.file.path;
            console.log(`🔍 Analyzing claim image: ${req.file.filename}`);
            const mlResult = await analyzeClaimImage(req.file.path, req.file.mimetype);

            if (mlResult) {
                aiData = {
                    damage_detected: mlResult.damage_detected,
                    confidence:      mlResult.confidence,
                    severity:        mlResult.severity,
                    fraud_risk:      mlResult.fraud_risk,
                    image_path:      `/uploads/${req.file.filename}`,
                };
                console.log(`✅ AI Analysis: severity=${aiData.severity}, fraud=${aiData.fraud_risk}, confidence=${aiData.confidence}`);
            } else {
                aiData = { image_path: `/uploads/${req.file.filename}` };
            }
        }

        // ── Create the claim in DB ─────────────────────────────────────────────
        const finalEvidenceUrl = evidence_url || (req.file ? `/uploads/${req.file.filename}` : null);
        const claim = await Claim.create(
            policy_id,
            req.user.id,
            description,
            finalEvidenceUrl,
            claim_amount,
            aiData
        );

        res.status(201).json({
            ...claim,
            ai_analysis: aiData.damage_detected !== undefined ? {
                damage_detected: aiData.damage_detected,
                confidence:      aiData.confidence,
                severity:        aiData.severity,
                fraud_risk:      aiData.fraud_risk,
            } : null,
        });
    } catch (error) {
        if (req.file) fs.unlink(req.file.path, () => {});
        console.error('Error in fileClaim:', error);
        res.status(500).json({ message: 'Server error filing claim' });
    }
};

// @desc    Get claims filed by the logged-in landlord
// @route   GET /api/claims/me
// @access  Private (Landlord)
const getMyClaims = async (req, res) => {
    try {
        const claims = await Claim.findByLandlordId(req.user.id);
        res.status(200).json(claims);
    } catch (error) {
        console.error('Error in getMyClaims:', error);
        res.status(500).json({ message: 'Server error fetching claims' });
    }
};

// @desc    Get all pending claims (for admin review)
// @route   GET /api/claims/pending
// @access  Private (Admin only)
const getPendingClaims = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user || user.role !== 'admin') {
            return res.status(403).json({ message: 'Access denied. Admin only.' });
        }

        const claims = await Claim.findAllPending();
        res.status(200).json(claims);
    } catch (error) {
        console.error('Error in getPendingClaims:', error);
        res.status(500).json({ message: 'Server error fetching pending claims' });
    }
};

// @desc    Approve or reject a claim
// @route   PUT /api/claims/:id/review
// @access  Private (Admin only)
const reviewClaim = async (req, res) => {
    try {
        const { status } = req.body;

        if (!status || !['approved', 'rejected'].includes(status)) {
            return res.status(400).json({ message: 'Status must be "approved" or "rejected"' });
        }

        const user = await User.findById(req.user.id);
        if (!user || user.role !== 'admin') {
            return res.status(403).json({ message: 'Access denied. Admin only.' });
        }

        const existingClaim = await Claim.findById(req.params.id);
        if (!existingClaim) {
            return res.status(404).json({ message: 'Claim not found' });
        }

        const updated = await Claim.updateStatus(req.params.id, status);
        res.status(200).json(updated);
    } catch (error) {
        console.error('Error in reviewClaim:', error);
        res.status(500).json({ message: 'Server error reviewing claim' });
    }
};

module.exports = {
    fileClaim,
    getMyClaims,
    getPendingClaims,
    reviewClaim,
};
