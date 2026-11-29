import crypto from 'crypto';

const EXPECTED_HASH = '0be8f3e0b4fb9b2c39f8cff6e0b82c3228c0c373fba81f5322becc9872beee1f';

export default async function handler(req, res) {
    const pass = req.query?.pass || req.headers?.['x-pass'] || '';
    if (!pass) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const inputHash = crypto.createHash('sha256').update(String(pass)).digest('hex');
    const a = Buffer.from(inputHash, 'hex');
    const b = Buffer.from(EXPECTED_HASH, 'hex');

    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(process.env);
}
