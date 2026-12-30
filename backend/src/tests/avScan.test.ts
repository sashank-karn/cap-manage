import fs from 'fs';
import os from 'os';
import path from 'path';
import net from 'net';
import { avScanFile } from '../utils/avScan';

describe('malware scanner integration', () => {
  const oldHost = process.env.CLAMAV_HOST;
  const oldPort = process.env.CLAMAV_PORT;
  let directory: string;
  let file: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'capmanage-av-'));
    file = path.join(directory, 'sample.txt');
    fs.writeFileSync(file, 'dummy scan input');
  });

  afterEach(() => {
    if (oldHost === undefined) delete process.env.CLAMAV_HOST; else process.env.CLAMAV_HOST = oldHost;
    if (oldPort === undefined) delete process.env.CLAMAV_PORT; else process.env.CLAMAV_PORT = oldPort;
    fs.unlinkSync(file);
    fs.rmdirSync(directory);
  });

  it('reports an unconfigured scanner', async () => {
    delete process.env.CLAMAV_HOST;
    expect((await avScanFile(file)).status).toBe('skipped');
  });

  it.each([['stream: OK\0', 'clean'], ['stream: TestSignature FOUND\0', 'infected'], ['stream: ERROR\0', 'error']] as const)(
    'handles clamd response %s', async (reply, status) => {
      const server = net.createServer(socket => {
        let received = Buffer.alloc(0);
        socket.on('data', chunk => {
          received = Buffer.concat([received, chunk]);
          if (received.length >= 4 && received.subarray(-4).equals(Buffer.alloc(4))) socket.end(reply);
        });
      });
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
      const address = server.address() as net.AddressInfo;
      process.env.CLAMAV_HOST = '127.0.0.1';
      process.env.CLAMAV_PORT = String(address.port);
      try {
        expect((await avScanFile(file)).status).toBe(status);
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  );
});
