// Demo data: two independent firms. Safe to run repeatedly.
const bcrypt = require('bcryptjs');
const db = require('./db');
const config = require('./config');

const FIRMS = [
  {
    name: 'Northwind Accounting',
    clients: ['Juniper Transit', 'Meridian Venue Works'],
    users: [
      ['owner@northwind.example', 'Nila (owner)', 'owner', []],
      ['asha@northwind.example', 'Asha (accountant)', 'accountant', ['Juniper Transit']],
      ['ravi@northwind.example', 'Ravi (accountant)', 'accountant', ['Meridian Venue Works']],
      ['client@juniper.example', 'Juniper client user', 'client', ['Juniper Transit']],
    ],
  },
  {
    name: 'Harbor Ledger LLP',
    clients: ['Cedar Fulfilment'],
    users: [['owner@harbor.example', 'Hari (owner)', 'owner', []]],
  },
];

module.exports = async function seed() {
  if (config.seedPassword.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters) to seed demo users');
  if (await db.one('SELECT 1 FROM users WHERE email=$1', [FIRMS[0].users[0][0]])) return;
  const hash = await bcrypt.hash(config.seedPassword, 10);
  await db.tx(async (q) => {
    for (const firm of FIRMS) {
      const firmId = (await q('INSERT INTO firms (name) VALUES ($1) RETURNING id', [firm.name])).rows[0].id;
      const ids = {};
      for (const name of firm.clients) {
        ids[name] = (await q('INSERT INTO clients (firm_id, name) VALUES ($1,$2) RETURNING id', [firmId, name])).rows[0].id;
      }
      for (const [email, name, role, assigned] of firm.users) {
        const userId = (await q('INSERT INTO users (email, name, password_hash) VALUES ($1,$2,$3) RETURNING id', [email, name, hash])).rows[0].id;
        await q('INSERT INTO memberships (user_id, firm_id, role) VALUES ($1,$2,$3)', [userId, firmId, role]);
        for (const c of assigned) await q('INSERT INTO assignments (client_id, user_id) VALUES ($1,$2)', [ids[c], userId]);
      }
    }
  });
  console.log('Seeded demo firms');
};
