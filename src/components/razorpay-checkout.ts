/**
 * Real Razorpay Checkout (`https://checkout.razorpay.com/v1/checkout.js`) integration for SKIDS Gold Visa (`T1.6` V5).
 *
 * Flow:
 * 1. `POST /api/parent/gold-visa/orders` creates a server-authoritative order (`amountPaise`, `placeOfSupplyState`)
 *    and returns `{ orderId, razorpayOrderId, amountPaise, currency: 'INR', razorpayKeyId }`.
 * 2. `openRazorpayCheckout` loads `checkout.js` on demand (idempotently), opens the Razorpay Checkout modal for
 *    `razorpayOrderId`, and resolves with `{ razorpayOrderId, razorpayPaymentId, razorpaySignature }` on payment
 *    completion or `{ kind: 'dismissed' }` if the parent closes the modal.
 * 3. `POST /api/parent/gold-visa/verify` verifies the HMAC signature and server-side capture with Razorpay before
 *    activating the Gold Visa and issuing the GST tax invoice / bill of supply.
 */
import type {
  CreateGoldVisaOrderRequest,
  CreateGoldVisaOrderResponse,
  VerifyGoldVisaRequest,
  VerifyGoldVisaResponse,
} from '../api/types';

export const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

export interface RazorpaySuccessPayload {
  readonly razorpay_payment_id: string;
  readonly razorpay_order_id: string;
  readonly razorpay_signature: string;
}

export interface RazorpayFailureEvent {
  readonly error?: {
    readonly code?: string;
    readonly description?: string;
    readonly reason?: string;
    readonly step?: string;
  };
}

export interface RazorpayOptions {
  readonly key: string;
  readonly amount: number;
  readonly currency: 'INR';
  readonly name: string;
  readonly description: string;
  readonly order_id: string;
  readonly handler: (response: RazorpaySuccessPayload) => void;
  readonly modal?: {
    readonly ondismiss?: () => void;
    readonly confirm_close?: boolean;
  };
  readonly theme?: {
    readonly color?: string;
  };
}

export interface RazorpayInstance {
  open(): void;
  on?(event: 'payment.failed', handler: (response: RazorpayFailureEvent) => void): void;
}

export type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let scriptLoadPromise: Promise<RazorpayConstructor> | null = null;

/** Reset cached script loader promise (used in unit tests). */
export function resetRazorpayScriptLoaderCache(): void {
  scriptLoadPromise = null;
}

/**
 * Dynamically loads `https://checkout.razorpay.com/v1/checkout.js` once and resolves to `window.Razorpay`.
 * Clears the cached promise on error so a subsequent click can retry if the network was momentarily offline.
 */
export function loadRazorpayCheckoutScript(doc: Document | undefined = typeof document !== 'undefined' ? document : undefined): Promise<RazorpayConstructor> {
  if (typeof window !== 'undefined' && typeof window.Razorpay === 'function') {
    return Promise.resolve(window.Razorpay);
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }
  if (!doc) {
    return Promise.reject(new Error('Browser document is unavailable to load Razorpay Checkout.'));
  }

  scriptLoadPromise = new Promise<RazorpayConstructor>((resolve, reject) => {
    const fail = (message: string) => {
      scriptLoadPromise = null;
      reject(new Error(message));
    };

    const onReady = () => {
      if (typeof window !== 'undefined' && typeof window.Razorpay === 'function') {
        resolve(window.Razorpay);
      } else {
        fail('Razorpay Checkout script loaded but window.Razorpay was not initialized.');
      }
    };

    const existing = doc.querySelector<HTMLScriptElement>(`script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', onReady, { once: true });
      existing.addEventListener('error', () => fail('Failed to load Razorpay Checkout script. Check your internet connection.'), {
        once: true,
      });
      return;
    }

    const script = doc.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.addEventListener('load', onReady, { once: true });
    script.addEventListener('error', () => fail('Failed to load Razorpay Checkout script. Check your internet connection.'), {
      once: true,
    });
    (doc.head ?? doc.body ?? doc.documentElement).appendChild(script);
  });

  return scriptLoadPromise;
}

export type RazorpayCheckoutOutcome =
  | {
      readonly kind: 'paid';
      readonly payload: VerifyGoldVisaRequest;
    }
  | {
      readonly kind: 'dismissed';
    };

export interface OpenRazorpayCheckoutDeps {
  readonly loadRazorpay?: () => Promise<RazorpayConstructor>;
}

/**
 * Opens the Razorpay Checkout modal for a created Gold Visa order and resolves when the parent completes payment
 * or dismisses the modal. Rejects with a clean message if Razorpay reports a payment failure or invalid callback.
 */
export async function openRazorpayCheckout(
  order: CreateGoldVisaOrderResponse,
  deps: OpenRazorpayCheckoutDeps = {},
): Promise<RazorpayCheckoutOutcome> {
  if (!order.razorpayKeyId || !order.razorpayOrderId || order.amountPaise <= 0 || order.currency !== 'INR') {
    throw new Error('Invalid Gold Visa order parameters received from server.');
  }

  const loadCtor = deps.loadRazorpay ?? (() => loadRazorpayCheckoutScript());
  const RazorpayCtor = await loadCtor();

  return new Promise<RazorpayCheckoutOutcome>((resolve, reject) => {
    let settled = false;

    const rzp = new RazorpayCtor({
      key: order.razorpayKeyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'SKIDS Health',
      // ADR-0005: Razorpay gets the amount, order and invoice metadata only. Never the child's name or any child data.
      description: 'SKIDS Gold Visa (0–18 Life Record)',
      order_id: order.razorpayOrderId,
      theme: { color: '#0f766e' },
      handler: (resp: RazorpaySuccessPayload) => {
        if (settled) return;
        const paymentId = resp?.razorpay_payment_id?.trim() ?? '';
        const orderId = resp?.razorpay_order_id?.trim() ?? '';
        const signature = resp?.razorpay_signature?.trim() ?? '';
        if (!paymentId || !orderId || !signature) {
          settled = true;
          reject(new Error('Razorpay returned an incomplete payment confirmation.'));
          return;
        }
        if (orderId !== order.razorpayOrderId) {
          settled = true;
          reject(new Error('Razorpay order ID mismatch in payment confirmation.'));
          return;
        }
        settled = true;
        resolve({
          kind: 'paid',
          payload: {
            razorpayOrderId: orderId,
            razorpayPaymentId: paymentId,
            razorpaySignature: signature,
          },
        });
      },
      modal: {
        confirm_close: true,
        ondismiss: () => {
          if (settled) return;
          settled = true;
          resolve({ kind: 'dismissed' });
        },
      },
    });

    rzp.on?.('payment.failed', (evt: RazorpayFailureEvent) => {
      if (settled) return;
      settled = true;
      const reason = evt?.error?.description?.trim() || evt?.error?.reason?.trim() || 'Payment could not be completed.';
      reject(new Error(`Payment failed: ${reason}`));
    });

    rzp.open();
  });
}

export type GoldVisaPurchaseStep = 'creating_order' | 'awaiting_payment' | 'verifying_payment';

export type GoldVisaPurchaseResult =
  | {
      readonly kind: 'verified';
      readonly order: CreateGoldVisaOrderResponse;
      readonly verification: VerifyGoldVisaResponse;
    }
  | {
      readonly kind: 'dismissed';
      readonly order: CreateGoldVisaOrderResponse;
    };

export interface PurchaseGoldVisaParams {
  readonly request: CreateGoldVisaOrderRequest;
  readonly existingOrder?: CreateGoldVisaOrderResponse | null;
  readonly createOrder: (req: CreateGoldVisaOrderRequest) => Promise<CreateGoldVisaOrderResponse>;
  readonly verifyPayment: (req: VerifyGoldVisaRequest) => Promise<VerifyGoldVisaResponse>;
  readonly loadRazorpay?: () => Promise<RazorpayConstructor>;
  readonly onStep?: (step: GoldVisaPurchaseStep) => void;
}

/**
 * Full 1-click Gold Visa checkout orchestrator:
 * 1. Creates the server-side Razorpay order (or reuses `existingOrder` if the parent is retrying after dismissing).
 * 2. Opens Razorpay Checkout and waits for the parent to complete UPI / Card / Netbanking payment.
 * 3. Calls `POST /api/parent/gold-visa/verify` to verify signature + capture and activate the Gold Visa.
 */
export async function purchaseGoldVisaWithRazorpay(params: PurchaseGoldVisaParams): Promise<GoldVisaPurchaseResult> {
  let order = params.existingOrder ?? null;
  if (!order) {
    params.onStep?.('creating_order');
    order = await params.createOrder(params.request);
  }

  params.onStep?.('awaiting_payment');
  const outcome = await openRazorpayCheckout(order, { loadRazorpay: params.loadRazorpay });

  if (outcome.kind === 'dismissed') {
    return { kind: 'dismissed', order };
  }

  params.onStep?.('verifying_payment');
  const verification = await params.verifyPayment(outcome.payload);
  return {
    kind: 'verified',
    order,
    verification,
  };
}
