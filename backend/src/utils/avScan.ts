import fs from 'fs';
import net from 'net';
import { once } from 'events';

export type AVScanResult = {
  status: 'clean' | 'infected' | 'skipped' | 'error';
  engine?: string;
  scannedAt: Date;
  details?: string;
};

// clamd INSTREAM keeps the scanner independent of the application's filesystem.
export async function avScanFile(filePath: string): Promise<AVScanResult> {
  const scannedAt = new Date();
  const host = process.env.CLAMAV_HOST;
  const port = Number(process.env.CLAMAV_PORT || 3310);
  if (!host) return { status: 'skipped', scannedAt, details: 'AV engine not configured' };
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { status: 'error', scannedAt, engine: 'clamd', details: 'Invalid scanner port' };

  const socket = net.createConnection({ host, port });
  socket.setTimeout(30000);
  const response = new Promise<string>((resolve, reject) => {
    let data = '';
    let complete = false;
    socket.on('data', chunk => {
      data += chunk.toString('utf8');
      if (data.length > 8192) { socket.destroy(); reject(new Error('Scanner response too large')); return; }
      if (data.includes('\0') || data.includes('\n')) { complete = true; resolve(data.replace(/[\0\r\n]+$/, '')); }
    });
    socket.on('timeout', () => socket.destroy(new Error('Scanner timed out')));
    socket.on('error', reject);
    socket.on('close', () => { if (!complete) reject(new Error('Scanner connection closed')); });
  });
  // The scanner can reject a stream before all data has been written.
  void response.catch(() => {});

  try {
    await Promise.race([once(socket, 'connect'), response.then(() => { throw new Error('Scanner ended early'); })]);
    socket.write('zINSTREAM\0');
    for await (const chunk of fs.createReadStream(filePath, { highWaterMark: 65536 })) {
      const bytes = chunk as Buffer;
      const length = Buffer.alloc(4);
      length.writeUInt32BE(bytes.length);
      if (!socket.write(Buffer.concat([length, bytes]))) {
        await Promise.race([once(socket, 'drain'), response.then(() => { throw new Error('Scanner ended early'); })]);
      }
    }
    socket.write(Buffer.alloc(4));
    const result = await response;
    if (result === 'stream: OK') return { status: 'clean', engine: 'clamd', scannedAt };
    if (result.startsWith('stream: ') && result.endsWith(' FOUND')) return { status: 'infected', engine: 'clamd', scannedAt };
    return { status: 'error', engine: 'clamd', scannedAt, details: 'Scanner returned an error' };
  } catch {
    return { status: 'error', engine: 'clamd', scannedAt, details: 'Scanner unavailable or file unreadable' };
  } finally {
    socket.destroy();
  }
}
