// Stripe Client Utilities
// Stripe SDK initialization for Edge Functions

import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";

/**
 * Initialize Stripe client
 * Uses STRIPE_SECRET_KEY from environment
 * FIX: Gebruik Fetch HTTP Client voor Edge Runtime compatibiliteit
 */
export function getStripeClient(): Stripe {
  const secretKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY environment variable is not set");
  }
  
  // FIX: Gebruik Fetch HTTP Client voor Edge Runtime compatibiliteit
  // Dit voorkomt "Deno.core.runMicrotasks() is not supported" errors
  return new Stripe(secretKey, {
    apiVersion: "2023-10-16",
    httpClient: Stripe.createFetchHttpClient(),
  });
}

/**
 * Create Stripe Checkout Session for connected account
 * Uses Direct Charges: session is created on behalf of the connected account
 * Payment goes directly to the connected account, minus the application fee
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
  // FIX: Gebruik Direct Charge (via stripeAccount header) in plaats van Transfer Data.
  // Hierdoor komen de webhooks binnen op het Connected Account, net als bij normale boekingen.
  
  const session = await stripeClient.checkout.sessions.create(
    {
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
        // Bij Direct Charges gaat het geld direct naar de organisator, minus deze fee
        application_fee_amount: params.applicationFeeAmount,
      },
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      customer_email: params.customerEmail,
      metadata: params.metadata,
    },
    {
      // DIT IS DE KEY: Voer uit NAMENS de organisator
      stripeAccount: connectedAccountId,
    }
  );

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

