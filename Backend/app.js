const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./router/auth'));
app.use('/api/firms', require('./router/firms'));
app.use('/api/clients', require('./router/clients'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

const web = path.join(__dirname, '..', 'Frontend', 'dist');
if (fs.existsSync(web)) {
  app.use(express.static(web));
  app.use((req, res) => res.sendFile(path.join(web, 'index.html')));
}

app.use((err, req, res, next) => {
  if (err.name === 'MulterError') {
    return res.status(400).json({
      error: err.code === 'LIMIT_FILE_SIZE' ? 'The upload is larger than 60 MB (a single document can be up to 15 MB)' : 'Too many files in one upload (maximum 20)',
    });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(req.method, req.path, err.message);
  res.status(500).json({ error: 'Something went wrong' });
});

module.exports = app;
