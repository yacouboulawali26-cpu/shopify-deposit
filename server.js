require('dotenv').config();

const SHOPIFY_TOKEN = process.env.SHOPIFY_TOKEN;
const SHOPIFY_SHOP = process.env.SHOPIFY_SHOP;
const express = require('express');
const Stripe = require('stripe');
const axios = require('axios');

const app = express();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

// IMPORTANT pour webhook Stripe
app.use('/webhook', express.raw({ type: 'application/json' }));
app.use(express.json());

// PAGE HOME
app.get('/', (req, res) => {
  res.send('Serveur OK');
});

// CRÉATION PAIEMENT
app.get('/deposit', async (req, res) => {

  const orderId = req.query.order_id;

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',

    line_items: [
      {
        price_data: {
          currency: 'eur',
          product_data: {
            name: 'Acompte commande #' + orderId
          },
          unit_amount: 100
        },
        quantity: 1
      }
    ],

    metadata: {
      shopify_order_id: orderId
    },

    success_url: 'https://overhaul-distaste-rally.ngrok-free.dev/success',
    cancel_url: 'https://overhaul-distaste-rally.ngrok-free.dev/cancel'
  });

  res.redirect(session.url);
});

// WEBHOOK STRIPE (TRÈS IMPORTANT)
app.post('/webhook', async (req, res) => {

  console.log("WEBHOOK HIT");

  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      endpointSecret
    );
  } catch (err) {
    console.log("Webhook error:", err.message);
    return res.sendStatus(400);
  }

  console.log("EVENT RECEIVED:", event.type);

  if (event.type === 'checkout.session.completed') {

  const session = event.data.object;

  console.log("SESSION DATA:", session);
  console.log("METADATA:", session.metadata);
  console.log("ORDER ID:", session.metadata?.shopify_order_id);

  const orderId = session.metadata.shopify_order_id;

  console.log("Paiement OK:", orderId);

  await addTag(orderId);
}

  res.sendStatus(200);
});

app.get('/success', (req, res) => {
  res.send('Paiement réussi ✅');
});

app.get('/cancel', (req, res) => {
  res.send('Paiement annulé ❌');
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("Serveur démarré sur port", PORT);
});

async function addTag(orderId) {

  console.log("Ajout tag Shopify pour:", orderId);

  const url = `https://${SHOPIFY_SHOP}/admin/api/2024-01/orders/${orderId}.json`;

  const response = await axios.put(url, {
    order: {
      id: orderId,
      tags: "depositpay"
    }
  }, {
    headers: {
      "X-Shopify-Access-Token": SHOPIFY_TOKEN,
      "Content-Type": "application/json"
    }
  });

  console.log("Shopify response:", response.data);
}