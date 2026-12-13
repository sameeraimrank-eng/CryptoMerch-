import { seedDatabase } from './db.ts';

const force = process.argv.includes('--force');
const result = seedDatabase(force);
console.log(result.message);
