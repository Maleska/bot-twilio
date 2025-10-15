require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const twilio = require('twilio');
const axios = require('axios');

const PORT = process.env.PORT || 4000;
const TWILIO_SID = process.env.TWILIO_SID || '';
const TWILIO_AUTH = process.env.TWILIO_AUTH || '';
const TWILIO_NUMBER = process.env.TWILIO_NUMBER || 'whatsapp:+15557441085';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';

const client = twilio(TWILIO_SID, TWILIO_AUTH);
const app = express();
app.use(bodyParser.urlencoded({ extended: false }));

// SQLite
const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);
db.serialize(() => {
  db.run("CREATE TABLE IF NOT EXISTS mensajes (id INTEGER PRIMARY KEY AUTOINCREMENT, numero TEXT, mensaje TEXT, fecha TEXT)");
});

async function askOpenAI(prompt) {
  if (!OPENAI_API_KEY) return null;
  try {
    const resp = await axios.post('https://api.openai.com/v1/chat/completions', {
      model: 'gpt-3.5-turbo',
      messages: [{role: 'user', content: prompt}],
      max_tokens: 300
    }, {
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}` }
    });
    return resp.data?.choices?.[0]?.message?.content || null;
  } catch (e) {
    console.error('OpenAI error', e.message || e);
    return null;
  }
}

app.post('/webhook', async (req, res) => {
  try {
    const message = (req.body.Body || '').toString();
    const from = req.body.From || '';
    const fecha = new Date().toISOString();

    db.run("INSERT INTO mensajes (numero, mensaje, fecha) VALUES (?, ?, ?)", [from, message, fecha]);

    let reply = '👋 Hola — Bot con Twilio API.';
    const lower = message.toLowerCase();
    if (lower.includes('hola')) reply = '¡Hola! ¿Cómo puedo ayudarte?';
    else if (lower.includes('precio')) reply = 'Nuestros precios empiezan desde $99 MXN.';
    else if (lower.includes('ayuda')) reply = 'Escribe "precio", "horario" o "contacto".';

    if (lower.includes('ai') || lower.includes('inteligencia') || lower.includes('chatgpt')) {
      const aiResp = await askOpenAI(message);
      if (aiResp) reply = aiResp;
    }

    await client.messages.create({
      from: TWILIO_NUMBER,
      to: from,
      body: reply
    });

    return res.sendStatus(200);
  } catch (error) {
    console.error('Webhook error', error);
    return res.sendStatus(500);
  }
});

app.get('/', (req, res) => res.send('Bot Twilio running'));
app.listen(PORT, () => console.log(`✅ Bot TWILIO running on port ${PORT}`));
