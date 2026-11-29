# Profile Protection System Guide

Zero-knowledge WhatsApp profile photo protection shared across `md.s4z.top/protect` and bots.

- **Data Repository:** `https://github.com/shalukagimhan/MD-Data`
- **Data File:** `protected_numbers.json`
- **Web Endpoint:** `https://md.s4z.top/api/protect`

---

## 1. Environment Variables

Add these to your bot / backend `.env` (never commit actual values to Git):

```env
PROTECT_SALT=your_shared_hmac_salt
GITHUB_TOKEN=your_github_pat_with_contents_rw   # Only needed if this service writes/commits
PROTECT_FILE_PATH=protected_numbers.json        # Optional (default: protected_numbers.json)
```

> `PROTECT_SALT` must be identical across `Cipher-MD-Web` and all bots so the same phone number always produces the same hash.

---

## 2. Security & Hashing Rules

1. **Number Normalization**
   - Strip all non-digits (`\D`) and leading `00`.
   - Valid length: `7` to `15` digits.
2. **Zero-Knowledge Hashing**
   - `hash = HMAC-SHA256(PROTECT_SALT, cleanedNumber)` (hex).
   - Plain phone numbers are never stored in `protected_numbers.json`.
3. **Challenge-Response (Write Requests)**
   - `SERVER_SECRET = HMAC-SHA256("cipher_md_secure_handshake", PROTECT_SALT)`
   - Step 1: `POST /api/protect?action=challenge` with `{ number, action }` (`protect` | `remove`) returns `{ challenge, nonce, t }`.
   - Step 2: `POST /api/protect` submits `{ number, action, challenge, nonce, t }`.
   - Signature format: `HMAC-SHA256(SERVER_SECRET, "${cleaned}:${action}:${t}:${nonce}")`.
   - Challenge expires after `120000` ms (2 minutes).
4. **Rate Limiting & Logs**
   - Client IP is anonymized as `SHA-256(ip + PROTECT_SALT).slice(0, 16)`.
   - **Tier 1:** Max 2 requests per 1 minute (`429`).
   - **Tier 2:** 4+ requests within 3 minutes triggers a 45-minute cooldown (`429`).
   - Logs older than 1 hour are pruned on each write.

---

## 3. Checking Protection in Another Bot (Node.js)

### Option A: Via the Web API (No `PROTECT_SALT` needed)

```js
async function isProtectedViaApi(number) {
    const cleaned = String(number).replace(/\D/g, '').replace(/^00/, '');
    if (cleaned.length < 7 || cleaned.length > 15) return false;

    const res = await fetch(`https://md.s4z.top/api/protect?check=${cleaned}`);
    if (!res.ok) return false;
    return (await res.text()).trim() === 'YES';
}
```

### Option B: Direct Check Against `MD-Data` (Requires `PROTECT_SALT`)

```js
import crypto from 'crypto';

function cleanNumber(raw) {
    return String(raw || '').replace(/\D/g, '').replace(/^00/, '');
}

function hashNumber(num, salt) {
    return crypto.createHmac('sha256', salt).update(num).digest('hex');
}

export async function isProtectedDirect(rawNumber, salt = process.env.PROTECT_SALT) {
    const cleaned = cleanNumber(rawNumber);
    if (cleaned.length < 7 || cleaned.length > 15 || !salt) return false;

    const targetHash = hashNumber(cleaned, salt);
    const url = `https://raw.githubusercontent.com/shalukagimhan/MD-Data/main/protected_numbers.json?t=${Date.now()}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Cipher-MD-Bot' } });
    if (!res.ok) return false;

    const data = await res.json();
    const hashes = Array.isArray(data) ? data : (Array.isArray(data.hashes) ? data.hashes : []);
    return hashes.includes(targetHash);
}
```
