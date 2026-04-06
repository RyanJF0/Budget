const path = require('path');
const express = require('express');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const publicDir = path.join(__dirname, 'public');

app.get('/env.js', (req, res) => {
  const url = process.env.SUPABASE_URL || '';
  const key = process.env.SUPABASE_ANON_KEY || '';
  res.type('application/javascript');
  res.set('Cache-Control', 'no-store');
  res.send(
    `window.__SUPABASE_URL__ = ${JSON.stringify(url)};\n` +
      `window.__SUPABASE_ANON_KEY__ = ${JSON.stringify(key)};\n`
  );
});

app.use(express.static(publicDir));

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Server http://localhost:${PORT}`);
});
