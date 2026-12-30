# Transport ERP + Remote License Control

Yeh ek complete system hai:
- **Backend** (`/backend`): Node.js + Express + SQLite — trips, expenses, monthly report, aur license on/off control
- **Frontend** (`/frontend/index.html`): Client (transport company) ke liye web app — mobile, Mac, Windows, kisi bhi browser pr chalegi
- **Admin panel** (`/frontend/admin.html`): Sirf AAP ke liye — isse aap kisi bhi client ka software on/off karte hain

## 1. Backend chalana (local test ke liye)

```bash
cd backend
npm install
cp .env.example .env
# .env file kholain aur ADMIN_KEY ko apni marzi ka strong password bana dein
npm start
```
Backend `http://localhost:4000` pr chalega.

## 2. Frontend kholna (local test)

`frontend/index.html` aur `frontend/admin.html` ko seedha browser mein open kar lein (double-click).
Agar backend kisi doosri jagah (cloud) pr hai to in files ke top pr ye line add karein, apne backend ke URL ke saath:
```html
<script>window.API_BASE = 'https://aapka-backend-url.com/api';</script>
```
(ye `<script>` tag `index.html` aur `admin.html` dono mein, `<title>` ke baad add karein)

## 3. Naya client (transport company) add karna

1. `admin.html` kholain
2. Apna Admin Key dalein
3. "Add New Client" form mein company ka naam, ek username/password bana kar submit karein
4. Ye username/password client ko de dein — wahi `index.html` pr login karega

## 4. Payment na milne pr software band karna (aapka maqsad)

1. `admin.html` kholain, Admin Key dalein, "Load Clients" dabayein
2. Jis client ka payment nahi mila us ke saamne **"Turn OFF"** dabayein
3. Client ki **agli hi request pr** software automatically lock ho jayega — unhe dobara on karne ke liye aapko "Turn ON" dabana hoga

Ye check backend mein **har single request pr** hota hai (`requireActiveLicense` middleware), isliye client is check ko apne browser se bypass nahi kar sakta — ye sirf aapke server ke database mein hai.

## 5. Production deployment (asli use ke liye)

Backend ko kisi cloud pr deploy karein (free/cheap options):
- **Render.com** (free tier available, Node.js support)
- **Railway.app**
- Apna VPS (DigitalOcean, etc.) + PM2

Frontend (`index.html`, `admin.html`) ko kisi bhi static hosting pr daal dein (Netlify, Vercel, GitHub Pages) ya apni website ke saath serve kar dein — bas `API_BASE` ko deployed backend ke URL se point kar dein.

## Important — Legal/business advice

Apne client ke saath contract ya quotation mein **saaf likhein** ke:
- Software ek subscription service hai (5000 AED setup + 1000 AED/month)
- Monthly payment na milne ki surat mein software access suspend ho sakta hai

Ye cheez likhwa lena aapko future mein kisi dispute se bachayega.

## Security notes before you sell this

- `.env` mein `JWT_SECRET` aur `ADMIN_KEY` ko strong, random values se replace karein
- `admin.html` ko kisi ko na dein — sirf aap use karein, aur usay public web pr open-access na rakhein (ho sake to password-protected folder mein rakhein)
- Database (`data.db`) ka regular backup lete rahein
