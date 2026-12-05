const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../../middleware/auth');
const walletController = require('../controllers/wallet.controller');

router.use(authenticateToken);

router.get('/', walletController.getWallets);
router.post('/', walletController.createWallet);
router.put('/:id', walletController.updateWallet);
router.delete('/:id', walletController.deleteWallet);
router.post('/transfer', walletController.transfer);
router.post('/:id/reconcile', walletController.reconcile);

module.exports = router;
