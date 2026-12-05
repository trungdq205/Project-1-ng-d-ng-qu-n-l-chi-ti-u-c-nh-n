const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../../middleware/auth');
const budgetController = require('../controllers/budget.controller');

router.use(authenticateToken);

router.get('/', budgetController.getBudgets);
router.post('/', budgetController.upsertBudget);
router.delete('/:id', budgetController.deleteBudget);

module.exports = router;
