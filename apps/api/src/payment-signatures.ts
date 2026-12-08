import { createHmac, timingSafeEqual } from 'node:crypto';

function matchesHmac(payload: Buffer | string, signature: string, secret: string): boolean {
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(payload).digest();
  const received = Buffer.from(signature, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function verifyCheckoutSignature(storedOrderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  if (!storedOrderId || !paymentId) return false;
  return matchesHmac(`${storedOrderId}|${paymentId}`, signature, keySecret);
}

export function verifyWebhookSignature(rawBody: Buffer, signature: string, webhookSecret: string): boolean {
  return matchesHmac(rawBody, signature, webhookSecret);
}
