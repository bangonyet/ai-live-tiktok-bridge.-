import http from 'http';
import { WebSocketServer } from 'ws';
import { WebcastPushConnection } from 'tiktok-live-connector';

const PORT = process.env.PORT || 8081;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('AI Live TikTok Bridge Active');
});

const wss = new WebSocketServer({ server });

function sendJson(ws, payload) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

wss.on('connection', (ws) => {
  let tiktokConn = null;

  const cleanup = () => {
    if (tiktokConn) {
      try { tiktokConn.disconnect(); } catch (e) {}
      tiktokConn = null;
    }
  };

  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(String(raw)); } catch (e) { return; }
    if (msg.type !== 'connect') return;

    const cleanUser = String(msg.username || '').replace(/^@+/, '').trim();
    if (!cleanUser) {
      sendJson(ws, { type: 'error', text: 'Username TikTok kosong!' });
      return;
    }

    cleanup();
    sendJson(ws, { type: 'status', text: 'Menyambung ke @' + cleanUser + '...' });
    tiktokConn = new WebcastPushConnection(cleanUser, {
      processInitialData: false,
      enableExtendedGiftInfo: false
    });
    tiktokConn.on('chat', (data) => {
      sendJson(ws, {
        type: 'chat',
        user: '@' + (data.uniqueId || 'penonton'),
        comment: data.comment || ''
      });
    });

    tiktokConn.on('gift', (data) => {
      if (data.giftType === 1 && !data.repeatEnd) return;
      sendJson(ws, {
        type: 'gift',
        user: '@' + (data.uniqueId || 'penonton'),
        giftName: data.giftName || 'Gift',
        repeatCount: data.repeatCount || 1
      });
    });

    tiktokConn.on('disconnected', () => {
      sendJson(ws, { type: 'error', text: 'Live TikTok berakhir / terputus.' });
    });

    try {
      await tiktokConn.connect();
      sendJson(ws, { type: 'status', text: 'Terhubung ke Live @' + cleanUser });
    } catch (err) {
      sendJson(ws, {
        type: 'error',
        text: 'Gagal konek (Pastikan akun sedang LIVE): ' + (err.message || err)
      });
    }
  });

  ws.on('close', cleanup);
});

server.listen(PORT, () => {
  console.log('Bridge berjalan di port ' + PORT);
});
