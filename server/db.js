const path = require('path');
const Database = require('better-sqlite3');

const dbPath = path.join(__dirname, 'data', 'reservations.sqlite');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    guests TEXT NOT NULL,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`);

const allowedStatuses = ['pending', 'confirmed', 'rejected', 'cancelled', 'completed'];

function createReservation(input) {
  const now = new Date().toISOString();
  const statement = db.prepare(`
    INSERT INTO reservations (name, phone, date, time, guests, message, status, created_at, updated_at)
    VALUES (@name, @phone, @date, @time, @guests, @message, 'pending', @created_at, @updated_at)
  `);

  const result = statement.run({
    name: input.name,
    phone: input.phone,
    date: input.date,
    time: input.time,
    guests: input.guests,
    message: input.message || '',
    created_at: now,
    updated_at: now
  });

  return result.lastInsertRowid;
}

function listReservations(filters = {}) {
  const where = [];
  const params = {};

  if (filters.date) {
    where.push('date = @date');
    params.date = filters.date;
  }

  if (filters.status) {
    where.push('status = @status');
    params.status = filters.status;
  }

  const sql = `
    SELECT id, name, phone, date, time, guests, message, status, created_at, updated_at
    FROM reservations
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY created_at DESC, id DESC
  `;

  return db.prepare(sql).all(params);
}

function updateReservationStatus(id, status) {
  const now = new Date().toISOString();
  const result = db.prepare(`
    UPDATE reservations
    SET status = @status, updated_at = @updated_at
    WHERE id = @id
  `).run({ id, status, updated_at: now });

  return result.changes > 0;
}

function getReservation(id) {
  return db.prepare(`
    SELECT id, name, phone, date, time, guests, message, status, created_at, updated_at
    FROM reservations
    WHERE id = ?
  `).get(id);
}

module.exports = {
  allowedStatuses,
  createReservation,
  listReservations,
  updateReservationStatus,
  getReservation
};
