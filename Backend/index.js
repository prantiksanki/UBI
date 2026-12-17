const config = require('./config');
const db = require('./db');
const app = require('./app');
const worker = require('./services/worker');

(async () => {
  await db.init();
  if (config.seedDemo) await require('./seed')();
  worker.start();
  app.listen(config.port, () => console.log(`UBI on port ${config.port}`));
})().catch((e) => {
  console.error('Startup failed:', e.message);
  process.exit(1);
});
