import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.KV_REST_API_URL || '',
  token: process.env.KV_REST_API_TOKEN || '',
});

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // Ensure Vercel KV is accessible
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) {
    return res.status(500).json({ error: 'KV Database not configured' });
  }

  if (req.method === 'GET') {
    try {
      const delayMinutes = await redis.get('train_delayMinutes') || 0;
      return res.status(200).json({ delayMinutes });
    } catch (e) {
      return res.status(500).json({ error: 'Failed to read from KV' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { amount } = req.body || {};
      if (typeof amount === 'number') {
        // Atomic increment using Redis INCRBY
        const newDelay = await redis.incrby('train_delayMinutes', amount);
        return res.status(200).json({ delayMinutes: newDelay });
      }
      return res.status(400).json({ error: 'Invalid amount' });
    } catch (e) {
       return res.status(500).json({ error: 'Failed to write to KV' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
