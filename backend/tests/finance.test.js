const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { computeWalletDelta, computeWalletMetrics } = require('../src/services/wallet.service');
const { createRateLimiter } = require('../src/middlewares/rateLimit.middleware');
const { walletMatchesMention } = require('../src/services/ai.service');

describe('Wallet Service Financial Logic', () => {
  it('computes correct delta for cash/bank/e-wallet transactions', () => {
    assert.equal(computeWalletDelta('cash', 'income', 500000, 1), 500000);
    assert.equal(computeWalletDelta('bank', 'expense', 200000, 1), -200000);
    // Reversal when deleting
    assert.equal(computeWalletDelta('bank', 'expense', 200000, -1), 200000);
    assert.equal(computeWalletDelta('e_wallet', 'income', 100000, -1), -100000);
  });

  it('computes correct debt delta for credit card transactions', () => {
    // Spending on credit card increases outstanding debt
    assert.equal(computeWalletDelta('credit', 'expense', 1500000, 1), 1500000);
    // Refund / payment decreases outstanding debt
    assert.equal(computeWalletDelta('credit', 'income', 500000, 1), -500000);
    // Deleting credit expense reverses debt
    assert.equal(computeWalletDelta('credit', 'expense', 1500000, -1), -1500000);
  });

  it('calculates liquidCash, savingsTotal, totalDebt, creditUtilization, and netWorth accurately', () => {
    const wallets = [
      { type: 'cash', balance: 2000000, credit_limit: 0 },
      { type: 'bank', balance: 15000000, credit_limit: 0 },
      { type: 'e_wallet', balance: 1000000, credit_limit: 0 },
      { type: 'savings', balance: 30000000, credit_limit: 0 },
      { type: 'credit', balance: 5000000, credit_limit: 20000000 }
    ];

    const metrics = computeWalletMetrics(wallets);
    assert.equal(metrics.liquidCash, 18000000);
    assert.equal(metrics.savingsTotal, 30000000);
    assert.equal(metrics.totalDebt, 5000000);
    assert.equal(metrics.totalCreditLimit, 20000000);
    assert.equal(metrics.creditUtilization, 25);
    assert.equal(metrics.netWorth, 43000000);
  });
});

describe('API Rate Limiter Middleware', () => {
  it('allows requests under limit and blocks with 429 when exceeded', () => {
    const limiter = createRateLimiter({ windowMs: 10_000, maxRequests: 2, message: 'Too many requests' });
    const makeRes = () => {
      const res = { statusCode: 200, body: null };
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
      res.json = (data) => {
        res.body = data;
        return res;
      };
      return res;
    };

    const req = { ip: '127.0.0.1', baseUrl: '/api/ai', headers: {} };
    let nextCalls = 0;

    limiter(req, makeRes(), () => { nextCalls++; });
    limiter(req, makeRes(), () => { nextCalls++; });
    assert.equal(nextCalls, 2);

    const blockedRes = makeRes();
    limiter(req, blockedRes, () => { nextCalls++; });
    assert.equal(nextCalls, 2);
    assert.equal(blockedRes.statusCode, 429);
    assert.equal(blockedRes.body.message, 'Too many requests');
  });
});

describe('Voice Wallet Mention Validation', () => {
  it('rejects mismatched banks like Vietcombank vs Techcombank and matches valid aliases', () => {
    assert.equal(walletMatchesMention('Techcombank', 'Vietcombank'), false);
    assert.equal(walletMatchesMention('Techcombank', 'VCB'), false);
    assert.equal(walletMatchesMention('Techcombank', 'TCB'), true);
    assert.equal(walletMatchesMention('Ví MoMo', 'MoMo'), true);
    assert.equal(walletMatchesMention('VPBank Visa', 'VPBank'), true);
  });
});
