// Stripe Client Utilities
// Stripe SDK initialization for Edge Functions

import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";

/**
 * Initialize Stripe client
 * Uses STRIPE_SECRET_KEY from environment
 */
export function getStripeClient(): Stripe {
  const secretKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY environment variable is not set");
  }
  return new Stripe(secretKey, {
    apiVersion: "2023-10-16",
  });
}

/**
 * Create Stripe Checkout Session for connected account
 * For Stripe Connect, the session is created on the platform account
 * and the payment is transferred to the connected account
 * 
 * @param stripeClient - Stripe client instance (platform account)
 * @param connectedAccountId - Stripe Connect account ID
 * @param params - Checkout session parameters
 * @returns Stripe Checkout Session
 */
export async function createCheckoutSession(
  stripeClient: Stripe,
  connectedAccountId: string,
  params: {
    amount: number; // Amount in cents
    currency: string;
    applicationFeeAmount: number; // Application fee in cents
    successUrl: string;
    cancelUrl: string;
    customerEmail?: string;
    metadata: Record<string, string>;
    paymentMethodTypes: Stripe.Checkout.SessionCreateParams.PaymentMethodType[];
  },
): Promise<Stripe.Checkout.Session> {
  // Create checkout session on platform account
  // Payment will be transferred to connected account via payment_intent_data
  const session = await stripeClient.checkout.sessions.create({
    payment_method_types: params.paymentMethodTypes,
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: params.currency.toLowerCase(),
          product_data: {
            name: "Booking Payment",
          },
          unit_amount: params.amount,
        },
        quantity: 1,
      },
    ],
    payment_intent_data: {
      // Application fee is deducted from the transfer amount
      application_fee_amount: params.applicationFeeAmount,
      // Transfer the remaining amount to the connected account
      transfer_data: {
        destination: connectedAccountId,
      },
    },
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    customer_email: params.customerEmail,
    metadata: params.metadata,
  });

  return session;
}

/**
 * Verify webhook signature
 * @param payload - Raw request body as string
 * @param signature - Stripe signature from headers
 * @param secret - Webhook secret from environment
 * @returns Stripe event object
 */
export async function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string,
): Promise<Stripe.Event> {
  const stripe = getStripeClient();
  
  try {
    // FIX: Gebruik Async versie voor Edge Runtime support
    const event = await stripe.webhooks.constructEventAsync(
      payload,
      signature,
      secret,
    );
    return event;
  } catch (error) {
    throw new Error(`Webhook signature verification failed: ${error.message}`);
  }
}

