/**
 * dev:local ONLY: stands in for Razorpay's checkout window. On "open" it asks the laptop's dev-local server to capture
 * a payment for the order (POST /local-dev/simulate-payment), then hands the signed result to the same handler real
 * Razorpay would call. Everything after that is the production path (purchaseGoldVisaWithRazorpay → server verify →
 * activation → GST invoice). Imported only behind `import.meta.env.DEV`, so production builds don't contain it
 * (checked by the bundle-leak test and refused by deploy:web).
 */
import type { RazorpayConstructor, RazorpayFailureEvent, RazorpayOptions } from './razorpay-checkout';

export function devSimulatedRazorpay(fetchFn: (input: string, init: RequestInit) => Promise<Response> = (i, o) => fetch(i, o)): () => Promise<RazorpayConstructor> {
  class SimulatedRazorpay {
    private failed: ((e: RazorpayFailureEvent) => void) | null = null;
    constructor(private readonly options: RazorpayOptions) {}
    on(event: 'payment.failed', handler: (e: RazorpayFailureEvent) => void) {
      if (event === 'payment.failed') this.failed = handler;
    }
    open() {
      void (async () => {
        const res = await fetchFn('/local-dev/simulate-payment', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ razorpayOrderId: this.options.order_id }),
        }).catch(() => null);
        if (!res?.ok) {
          this.failed?.({ error: { description: 'dev:local could not simulate this payment (is bun run dev:local running?)' } });
          return;
        }
        const paid = (await res.json()) as { razorpayPaymentId: string; razorpaySignature: string };
        this.options.handler({
          razorpay_order_id: this.options.order_id,
          razorpay_payment_id: paid.razorpayPaymentId,
          razorpay_signature: paid.razorpaySignature,
        });
      })();
    }
  }
  return async () => SimulatedRazorpay as unknown as RazorpayConstructor;
}
