import { connectDatabase, disconnectDatabase } from '../config/db';
import { seedDemoFixtures } from './demoFixtures';

async function main(): Promise<void> {
  if (!process.env.DEMO_PASSWORD) throw new Error('Set DEMO_PASSWORD to a unique password for the disposable local demo');
  try {
    await connectDatabase();
    await seedDemoFixtures(process.env.DEMO_PASSWORD);
    console.log('Local demo fixtures are ready. Existing demo passwords were not changed.');
  } finally {
    await disconnectDatabase();
  }
}

void main().catch(error => { console.error(error.message); process.exitCode = 1; });
