require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');
const {
  allowedStatuses,
  createReservation,
  listReservations,
  updateReservationStatus,
  getReservation
} = require('./db');

const app = express();
const projectRoot = path.join(__dirname, '..');
const port = process.env.PORT || 3000;
const adminUser = process.env.ADMIN_USER || 'lagriglia';
const adminPassword = process.env.ADMIN_PASSWORD || 'temppass';
const sessionSecret = process.env.SESSION_SECRET || 'la-griglia-dev-secret-2026-change-later';
const whatsappNumber = normalizePhone(process.env.WHATSAPP_NUMBER || '38345233388');

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(session({
  name: 'la_griglia_admin',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 1000 * 60 * 60 * 8
  }
}));

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function cleanText(value) {
  return String(value || '').trim();
}

function validateReservation(body) {
  const reservation = {
    name: cleanText(body.name),
    phone: cleanText(body.phone),
    date: cleanText(body.date),
    time: cleanText(body.time),
    guests: cleanText(body.guests),
    message: cleanText(body.message)
  };

  const missing = ['name', 'phone', 'date', 'time', 'guests'].filter((field) => !reservation[field]);
  return { reservation, missing };
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.admin === true) {
    next();
    return;
  }

  if (req.path.startsWith('/api/')) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return;
  }

  res.redirect('/admin/login');
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function whatsappLink(reservation) {
  const text = [
    'Beste, uw reserveringsaanvraag bij La Griglia is ontvangen.',
    '',
    `Reservering ID: ${reservation.id}`,
    `Datum: ${reservation.date}`,
    `Tijd: ${reservation.time}`,
    `Aantal personen: ${reservation.guests}`
  ].join('\n');

  return `https://wa.me/${normalizePhone(reservation.phone)}?text=${encodeURIComponent(text)}`;
}

function pageShell(title, body) {
  return `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: light; --ink: #231f20; --muted: #6f6760; --line: #ded7ce; --brand: #8f2d22; --bg: #f8f4ef; --panel: #fffaf4; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: var(--ink); background: var(--bg); }
    main { width: min(1180px, calc(100% - 32px)); margin: 0 auto; padding: 32px 0; }
    h1 { margin: 0 0 18px; font-size: 28px; }
    a { color: var(--brand); }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 22px; }
    .panel { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 18px; }
    .filters { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin-bottom: 18px; }
    label { display: grid; gap: 6px; color: var(--muted); font-size: 13px; }
    input, select { min-height: 40px; border: 1px solid var(--line); border-radius: 6px; padding: 8px 10px; font: inherit; background: white; color: var(--ink); }
    button, .button { border: 1px solid var(--brand); border-radius: 6px; background: var(--brand); color: white; min-height: 36px; padding: 8px 12px; font: inherit; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
    .button.secondary, button.secondary { background: white; color: var(--brand); }
    .table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 8px; background: white; }
    table { width: 100%; border-collapse: collapse; min-width: 980px; }
    th, td { text-align: left; padding: 10px; border-bottom: 1px solid var(--line); vertical-align: top; font-size: 14px; }
    th { background: #f1e8dd; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
    tr:last-child td { border-bottom: 0; }
    .message { max-width: 240px; white-space: pre-wrap; }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; min-width: 260px; }
    .actions form { margin: 0; }
    .status { font-weight: 700; }
    .login { max-width: 420px; margin: 10vh auto; }
    .error { color: #8f2d22; margin: 0 0 14px; }
    @media (max-width: 720px) {
      main { width: min(100% - 20px, 1180px); padding-top: 20px; }
      .topbar { align-items: flex-start; flex-direction: column; }
    }
  </style>
</head>
<body>
  <main>${body}</main>
</body>
</html>`;
}

function renderLogin(error = '') {
  return pageShell('Admin login - La Griglia', `
    <section class="panel login">
      <h1>Admin login</h1>
      ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
      <form method="post" action="/admin/login">
        <label>Gebruiker<input name="username" autocomplete="username" required></label>
        <label>Wachtwoord<input name="password" type="password" autocomplete="current-password" required></label>
        <p><button type="submit">Inloggen</button></p>
      </form>
    </section>
  `);
}

function renderAdmin(req) {
  const date = cleanText(req.query.date);
  const status = cleanText(req.query.status);
  const validStatus = allowedStatuses.includes(status) ? status : '';
  const reservations = listReservations({ date, status: validStatus });

  const rows = reservations.map((reservation) => {
    const phone = normalizePhone(reservation.phone);
    const actionButtons = ['confirmed', 'rejected', 'cancelled', 'completed'].map((nextStatus) => `
      <form method="post" action="/admin/reservations/${reservation.id}/status">
        <input type="hidden" name="status" value="${nextStatus}">
        <button class="secondary" type="submit">${escapeHtml(labelStatus(nextStatus))}</button>
      </form>
    `).join('');

    return `<tr>
      <td>${reservation.id}</td>
      <td>${escapeHtml(reservation.created_at)}</td>
      <td>${escapeHtml(reservation.date)}</td>
      <td>${escapeHtml(reservation.time)}</td>
      <td>${escapeHtml(reservation.guests)}</td>
      <td>${escapeHtml(reservation.name)}</td>
      <td><a href="tel:${phone}">${escapeHtml(reservation.phone)}</a><br><a href="${whatsappLink(reservation)}" target="_blank" rel="noopener noreferrer">WhatsApp</a></td>
      <td class="message">${escapeHtml(reservation.message)}</td>
      <td class="status">${escapeHtml(reservation.status)}</td>
      <td class="actions">${actionButtons}</td>
    </tr>`;
  }).join('');

  return pageShell('Admin - La Griglia', `
    <div class="topbar">
      <h1>Reserveringen</h1>
      <form method="post" action="/admin/logout"><button class="secondary" type="submit">Uitloggen</button></form>
    </div>
    <section class="panel">
      <form class="filters" method="get" action="/admin">
        <label>Datum<input type="date" name="date" value="${escapeHtml(date)}"></label>
        <label>Status
          <select name="status">
            <option value="">Alle statussen</option>
            ${allowedStatuses.map((item) => `<option value="${item}" ${item === validStatus ? 'selected' : ''}>${escapeHtml(item)}</option>`).join('')}
          </select>
        </label>
        <button type="submit">Filter</button>
        <a class="button secondary" href="/admin">Reset</a>
      </form>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>id</th>
              <th>created_at</th>
              <th>date</th>
              <th>time</th>
              <th>guests</th>
              <th>name</th>
              <th>phone</th>
              <th>message</th>
              <th>status</th>
              <th>actions</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="10">Geen reserveringen gevonden.</td></tr>'}</tbody>
        </table>
      </div>
    </section>
  `);
}

function labelStatus(status) {
  const labels = {
    confirmed: 'Confirm',
    rejected: 'Reject',
    cancelled: 'Cancel',
    completed: 'Complete'
  };
  return labels[status] || status;
}

app.post('/api/reservations', (req, res) => {
  const { reservation, missing } = validateReservation(req.body || {});

  if (missing.length) {
    res.status(400).json({ success: false, error: `Missing required fields: ${missing.join(', ')}` });
    return;
  }

  const reservationId = createReservation(reservation);
  res.json({ success: true, reservationId });
});

app.get('/api/admin/reservations', requireAdmin, (req, res) => {
  const status = cleanText(req.query.status);
  if (status && !allowedStatuses.includes(status)) {
    res.status(400).json({ success: false, error: 'Invalid status' });
    return;
  }

  const reservations = listReservations({
    date: cleanText(req.query.date),
    status
  });
  res.json({ success: true, reservations });
});

app.patch('/api/admin/reservations/:id/status', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const status = cleanText(req.body.status);

  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ success: false, error: 'Invalid reservation id' });
    return;
  }

  if (!allowedStatuses.includes(status)) {
    res.status(400).json({ success: false, error: 'Invalid status' });
    return;
  }

  const updated = updateReservationStatus(id, status);
  if (!updated) {
    res.status(404).json({ success: false, error: 'Reservation not found' });
    return;
  }

  res.json({ success: true, reservation: getReservation(id) });
});

app.get('/admin/login', (req, res) => {
  res.send(renderLogin());
});

app.post('/admin/login', (req, res) => {
  if (req.body.username === adminUser && req.body.password === adminPassword) {
    req.session.admin = true;
    res.redirect('/admin');
    return;
  }

  res.status(401).send(renderLogin('Ongeldige login.'));
});

app.post('/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('la_griglia_admin');
    res.redirect('/admin/login');
  });
});

app.get('/admin', requireAdmin, (req, res) => {
  res.send(renderAdmin(req));
});

app.post('/admin/reservations/:id/status', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const status = cleanText(req.body.status);

  if (Number.isInteger(id) && id > 0 && allowedStatuses.includes(status)) {
    updateReservationStatus(id, status);
  }

  const query = req.headers.referer && req.headers.referer.includes('?')
    ? `?${req.headers.referer.split('?').slice(1).join('?')}`
    : '';
  res.redirect(`/admin${query}`);
});

app.get('/api/config', (req, res) => {
  res.json({ whatsappNumber });
});

app.use('/server', (req, res) => {
  res.status(404).send('Not found');
});

app.use(express.static(projectRoot, {
  extensions: ['html'],
  index: 'index.html'
}));

app.use((req, res) => {
  res.status(404).sendFile(path.join(projectRoot, 'index.html'));
});

app.listen(port, () => {
  console.log(`La Griglia server running at http://localhost:${port}`);
});
