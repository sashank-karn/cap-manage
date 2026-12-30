import fs from 'fs';
import os from 'os';
import path from 'path';
import { Writable } from 'stream';
import { encryptFile, decryptToStream } from '../utils/encryption';

describe('Encryption utilities (AES-256-GCM)', () => {
  it('encrypts then decrypts back to original content', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'capmanage-enc-'));
    const inputPath = path.join(tmpDir, 'input.txt');
    const outputPath = path.join(tmpDir, 'output.enc');

    const original = Buffer.from('Hello secure world! ' + new Date().toISOString(), 'utf8');
    fs.writeFileSync(inputPath, original);

    const meta = await encryptFile(inputPath, outputPath);
    expect(meta.algo).toBe('aes-256-gcm');
    expect(fs.existsSync(outputPath)).toBe(true);

    const decryptedPath = path.join(tmpDir, 'decrypted.txt');
    const out = fs.createWriteStream(decryptedPath);
    await decryptToStream(meta, outputPath, out);
    const decrypted = fs.readFileSync(decryptedPath);
    expect(decrypted.equals(original)).toBe(true);
  });

  it('does not release plaintext if the authentication tag is invalid', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'capmanage-auth-'));
    const inputPath = path.join(tmpDir, 'input.txt');
    const encryptedPath = path.join(tmpDir, 'output.enc');
    fs.writeFileSync(inputPath, 'Fictional confidential content');
    const written: Buffer[] = [];
    const output = new Writable({ write(chunk, _encoding, callback) { written.push(Buffer.from(chunk)); callback(); } });
    try {
      const meta = await encryptFile(inputPath, encryptedPath);
      const tag = Buffer.from(meta.tag, 'base64');
      tag[0] ^= 1;
      await expect(decryptToStream({ ...meta, tag: tag.toString('base64') }, encryptedPath, output)).rejects.toThrow();
      expect(Buffer.concat(written)).toHaveLength(0);
    } finally {
      output.destroy();
      fs.unlinkSync(inputPath);
      if (fs.existsSync(encryptedPath)) fs.unlinkSync(encryptedPath);
      fs.rmdirSync(tmpDir);
    }
  });
});
