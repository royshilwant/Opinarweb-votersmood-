import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { getDb } from '../config/firebase-admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });

const SYMBOLS_DIR = path.join(__dirname, '../../client/public/party-symbols');
const COLLECTION = 'party_symbols_bundles';
const MAX_BATCH_BYTES = 750 * 1024; // Safely under Firestore's 1 MB document limit

function getMimeType(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.svg') return 'image/svg+xml';
  return 'image/png';
}

async function run() {
  const db = await getDb();
  if (!db) {
    throw new Error('Firebase Admin DB not initialized. Check server/.env credentials.');
  }

  const files = fs
    .readdirSync(SYMBOLS_DIR)
    .filter((f) => /\.(png|jpe?g|webp|svg)$/i.test(f))
    .sort();

  const batches = [];
  let currentBatch = {};
  let currentBytes = 0;

  for (const file of files) {
    const filePath = path.join(SYMBOLS_DIR, file);
    const buffer = fs.readFileSync(filePath);
    const mime = getMimeType(file);
    const dataUri = `data:${mime};base64,${buffer.toString('base64')}`;
    const urlKey = `/party-symbols/${file}`;
    const entryBytes = Buffer.byteLength(urlKey, 'utf8') + Buffer.byteLength(dataUri, 'utf8') + 16;

    if (currentBytes > 0 && currentBytes + entryBytes > MAX_BATCH_BYTES) {
      batches.push(currentBatch);
      currentBatch = {};
      currentBytes = 0;
    }

    currentBatch[urlKey] = dataUri;
    currentBytes += entryBytes;
  }

  if (Object.keys(currentBatch).length > 0) {
    batches.push(currentBatch);
  }

  const version = `v_${Date.now()}`;
  const updatedAt = new Date().toISOString();

  for (let i = 0; i < batches.length; i += 1) {
    const docId = `batch_${i}`;
    const symbols = batches[i];
    const count = Object.keys(symbols).length;
    await db.collection(COLLECTION).doc(docId).set({
      version,
      index: i,
      count,
      symbols,
      updatedAt
    });
    console.log(`Uploaded ${COLLECTION}/${docId} (${count} images)`);
  }

  await db.collection(COLLECTION).doc('_manifest').set({
    version,
    batchCount: batches.length,
    totalSymbols: files.length,
    updatedAt
  });

  console.log(`Done! Uploaded ${files.length} party symbols across ${batches.length} Firestore batch docs.`);
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Upload failed:', err);
    process.exit(1);
  });
