import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyCheckoutSignature, verifyWebhookSignature } from './payment-signatures.js';

describe('Razorpay signature verification', () => {
  const secret = 'synthetic-secret';
  it('validates the stored order and payment, rejecting tampering', () => {
    const signature = createHmac('sha256', secret).update('order_test|pay_test').digest('hex');
    expect(verifyCheckoutSignature('order_test', 'pay_test', signature, secret)).toBe(true);
    expect(verifyCheckoutSignature('order_other', 'pay_test', signature, secret)).toBe(false);
    expect(verifyCheckoutSignature('order_test', 'pay_other', signature, secret)).toBe(false);
    expect(verifyCheckoutSignature('order_test', 'pay_test', 'not-a-signature', secret)).toBe(false);
    expect(verifyCheckoutSignature('order_test', 'pay_test', signature, '')).toBe(false);
  });
  it('validates the exact raw webhook payload', () => {
    const raw = Buffer.from('{"event":"payment.captured"}');
    const signature = createHmac('sha256', secret).update(raw).digest('hex');
    expect(verifyWebhookSignature(raw, signature, secret)).toBe(true);
    expect(verifyWebhookSignature(Buffer.from('{ "event":"payment.captured"}'), signature, secret)).toBe(false);
    expect(verifyWebhookSignature(raw, signature, 'other-secret')).toBe(false);
  });
});
