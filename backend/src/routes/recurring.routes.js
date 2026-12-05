const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../../middleware/auth');
const recurringController = require('../controllers/recurring.controller');

router.use(authenticateToken);

router.get('/', recurringController.getRecurring);
router.post('/', recurringController.createRecurring);
router.post('/run-due', recurringController.runDue);
router.post('/:id/run-now', recurringController.runNow);
router.patch('/:id/toggle', recurringController.toggleActive);
router.delete('/:id', recurringController.deleteRecurring);

module.exports = router;
