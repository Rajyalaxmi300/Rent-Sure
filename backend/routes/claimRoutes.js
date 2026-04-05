const express = require('express');
const router = express.Router();
const {
    fileClaim,
    getMyClaims,
    getPendingClaims,
    reviewClaim,
} = require('../controllers/claimController');
const { protect } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

// POST /api/claims — accepts multipart/form-data with optional 'image' field
router.post('/', protect, upload.single('image'), fileClaim);
router.get('/me', protect, getMyClaims);
router.get('/pending', protect, getPendingClaims);
router.put('/:id/review', protect, reviewClaim);

module.exports = router;
