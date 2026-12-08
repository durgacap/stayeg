/** OCR endpoint smoke test — tiny PNG through the vision pipeline. */
const jwt = require('jsonwebtoken');
require('fs').readFileSync('.env', 'utf8').split('\n').forEach((l) => {
  const m = l.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
});

// 1x1 red PNG
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

(async () => {
  const token = jwt.sign({ userId: 'dd68fa8e-a455-43a1-afbb-b79a38263609', email: 'lifecycle.tenant@stayegtest.in', role: 'TENANT' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const res = await fetch('http://127.0.0.1:3000/api/kyc/ocr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ imageDataUrl: `data:image/png;base64,${TINY_PNG}`, docType: 'AADHAAR' }),
  });
  const json = await res.json();
  console.log('ocr:', res.status, JSON.stringify(json).slice(0, 300));
})();
