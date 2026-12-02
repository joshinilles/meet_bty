// MEET WALL: liefert die freigegebenen Momente aus (GET, öffentlich, anonym) und
// nimmt die Freigabe-Entscheidungen der Prüfseite entgegen (POST mit Studio-PIN, ?op=…).
//   GET  /.netlify/functions/wall                      → { items: [{id,text,passage,date,ts, r?, c?}], updated }
//        r = Reaktionen { Emoji: Anzahl } · c = freigegebene Kommentare [{id,text,ts}] (beides nur, wenn vorhanden)
//   POST ?op=react, Body {id, device, emoji} (ohne PIN) → { ok, id, r }   auf einen Moment reagieren (eine Reaktion je Gerät,
//        emoji "" nimmt sie zurück; erlaubt sind nur die Emojis aus WALL_REACT)
//   POST ?op=comment, Body {id, device, text} (ohne PIN) → { ok, id, ts } Kommentar zu einem Moment – wartet auf Freigabe (kp/<id>)
//   POST ?op=pending   (PIN)                            → { items: wartende Momente, comments: wartende Kommentare (mit .moment = Text des Moments) }
//   POST ?op=approved  (PIN)                            → { items: freigegebene Momente (mit r und c) }
//   POST ?op=comment-approve | comment-reject | comment-remove, Body {id} (PIN) → { ok, id, status }
//        Kommentar freigeben, nicht zeigen oder wieder von der Wand nehmen
//   POST ?op=approve, Body {id}                         → { ok, id }
//   POST ?op=reject | unpublish, Body {id, reason}      → { ok, id }  (reason = kurze Begründung für den Absender)
//   POST ?op=private   (PIN)                            → { items: Momente ohne Haken (mit Name, nie auf der Wand), neueste zuerst }
//   POST ?op=questions (PIN)                           → { items: offene Fragen zum Text (mit Name, nie auf der Wand) }
//   POST ?op=questions-done (PIN)                      → { items: erledigte Fragen, neueste zuerst (mit Antwort) }
//   POST ?op=question-answer, Body {id, answer, by}     → { ok, id }  (Frage beantworten: q/ → qd/, Antwort unter qa/<hash> für den Fragenden; by = Name)
//   POST ?op=question-done, Body {id}                   → { ok, id }  (Frage ohne Antwort ablegen: q/ → qd/)
//   POST ?op=subscribe, Body {sub:{endpoint,keys}, questions:[…], moments:[…]} (ohne PIN)
//        → { ok, n }  Push-Abo für die eigenen offenen Fragen hinterlegen (s/<hash>); bei der Antwort geht eine Push raus.
//        moments = Texte der eigenen, geteilten Momente (ms/<hash>): Push, wenn jemand reagiert (höchstens eine je 20 Minuten
//        und Moment) oder ein Kommentar dazu freigegeben wird. Wer zuerst kommt, behält das Abo – die Person, die den Moment
//        geteilt hat, meldet sich an, bevor er auf der Wand steht.
//   POST ?op=mod-subscribe, Body {sub:{endpoint,keys}, name} (PIN)
//        → { ok, items, pushReady }  dieses Gerät als Moderator anmelden: Push bei neuem MEETmoment / neuer Frage (mod/<hash Endpoint>)
//   POST ?op=mod-unsubscribe, Body {endpoint} (PIN)  → { ok, items }   Abo dieses Geräts wieder löschen
//   POST ?op=mod-subs (PIN)                          → { items: [{name, at, hash}], pushReady }  wer bekommt Bescheid
//   POST ?op=mod-test, Body {endpoint} (PIN)         → { ok, pushed, why }  Test-Push an dieses Gerät
//   POST ?op=mine, Body {texts:[…], questions:[…], comments:[id…]} (ohne PIN)
//        → { items: [{status: frei|nein|wartet, reason}], questions: [{status: offen|beantwortet, answer, by, answeredAt}],
//            comments: [{status: frei|nein|wartet|weg}] }
//          Stand der eigenen Momente und Fragen (nur bei exakt bekanntem Text) und der eigenen Kommentare (nur mit ihrer id)
// PIN: Header x-studio-pin = Umgebungsvariable STUDIO_PIN (dieselbe wie im MEET DAILY Studio).
import { readJson, writeJson, remove, listKeys, readIndex, writeIndex, publicView, normText, textHash, newId,
  updateJson, devHash, readReactions, readComments, reactionCounts, WALL_REACT, COMMENT_MAX } from '../lib/wall-store.mjs';
import { sendPush, pushReady, cleanSubscription, endpointHash, listModerators, moderatorPayload, notifyModerators, authorPayload } from '../lib/push.mjs';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, x-studio-pin' };
const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

const ID_RE = /^[a-z0-9-]{6,40}$/;
const PENDING_COMMENTS_MAX = 150;  // so viele Kommentare dürfen insgesamt auf Freigabe warten
const PENDING_PER_DEVICE = 5;      // und so viele von einem Gerät
const REACT_PER_MOMENT = 3000;     // Obergrenze je Moment, damit niemand den Speicher füllt
const REACT_PUSH_EVERY = 20 * 60000; // Reaktionen bündeln: höchstens eine Push je Moment in dieser Zeit
// Hängt einem Moment an, was andere dazu hinterlassen haben: Reaktionszahlen und freigegebene Kommentare (ohne Geräte-Hash)
function withSocial(m, rx, kom) {
  const r = reactionCounts(rx[m.id]);
  const c = Array.isArray(kom[m.id]) ? kom[m.id].map((k) => ({ id: k.id, text: k.text, ts: k.ts })) : [];
  if (Object.keys(r).length) m.r = r;
  if (c.length) m.c = c;
  return m;
}
const socialItems = async (idx) => {
  const [rx, kom] = await Promise.all([readReactions().catch(() => ({})), readComments().catch(() => ({}))]);
  return idx.map((m) => withSocial({ ...m }, rx, kom));
};

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  if (req.method === 'GET') {
    try {
      const items = await socialItems((await readIndex()).map(publicView));
      return json({ items, updated: new Date().toISOString() }, 200, { 'Cache-Control': 'public, max-age=15' });
    } catch (e) {
      return json({ error: 'Wand gerade nicht erreichbar: ' + msg(e) }, 502);
    }
  }
  if (req.method !== 'POST') return json({ error: 'Nur GET oder POST' }, 405);

  const op = new URL(req.url).searchParams.get('op') || '';
  let body = {}; try { body = await req.json(); } catch (e) { }

  // Ohne PIN: das Gerät des Absenders fragt nach dem Stand seiner eigenen Momente (nur bei exakt bekanntem Text)
  // Ohne PIN: Push-Abo für die eigenen Fragen hinterlegen („Sag mir Bescheid, wenn die Antwort da ist“)
  if (op === 'subscribe') {
    const clean = cleanSubscription(body.sub);
    const some = (a) => (Array.isArray(a) ? a.filter((t) => typeof t === 'string' && t.trim()).slice(0, 5) : []);
    const qs = some(body.questions), ms = some(body.moments);
    if (!clean) return json({ error: 'Push-Abo unvollständig' }, 400);
    if (!qs.length && !ms.length) return json({ ok: true, n: 0 });
    try {
      const at = new Date().toISOString();
      await Promise.all(qs.map((t) => writeJson('s/' + textHash(t), { sub: clean, at })));
      // Eigene Momente: ein fremdes Gerät kann ein bestehendes Abo nicht überschreiben (der Text steht ja später öffentlich auf der Wand)
      await Promise.all(ms.map(async (t) => {
        const key = 'ms/' + textHash(t), cur = await readJson(key, null);
        if (cur && cur.sub && cur.sub.endpoint !== clean.endpoint) return;
        await writeJson(key, { sub: clean, at, last: (cur && cur.last) || '' });
      }));
      return json({ ok: true, n: qs.length + ms.length });
    } catch (e) {
      return json({ error: msg(e) }, 502);
    }
  }

  // Ohne PIN: auf einen Moment der Wand reagieren (eine Reaktion je Gerät und Moment) oder einen Kommentar dazu schreiben.
  // Kommentare warten wie die Momente selbst auf Freigabe; die Moderatoren bekommen Bescheid.
  if (op === 'react' || op === 'comment') {
    const mid = typeof body.id === 'string' && ID_RE.test(body.id) ? body.id : '';
    const rawDev = typeof body.device === 'string' ? body.device.trim() : '';
    if (!mid || rawDev.length < 8 || rawDev.length > 64) return json({ error: 'id oder device fehlt' }, 400);
    const dev = devHash(rawDev);
    try {
      const idx = await readIndex();
      const ids = new Set(idx.map((m) => m.id));
      if (!ids.has(mid)) return json({ error: 'Diesen Moment gibt es nicht mehr auf der Wand.' }, 404);
      if (op === 'react') {
        const emoji = typeof body.emoji === 'string' ? body.emoji : '';
        if (emoji && !WALL_REACT.includes(emoji)) return json({ error: 'Dieses Emoji gibt es hier nicht' }, 400);
        let fresh = false;
        const all = await updateJson('rx.json', {}, (rx) => {
          for (const k of Object.keys(rx)) if (!ids.has(k)) delete rx[k]; // Momente, die nicht mehr auf der Wand sind
          const m = rx[mid] || {};
          fresh = !!emoji && !m[dev]; // neu dazugekommen (nicht nur das Emoji gewechselt)
          if (!emoji) delete m[dev];
          else if (m[dev] || Object.keys(m).length < REACT_PER_MOMENT) m[dev] = emoji;
          if (Object.keys(m).length) rx[mid] = m; else delete rx[mid];
          return rx;
        });
        const r = reactionCounts(all[mid]);
        if (fresh) await pushAuthor(idx.find((m) => m.id === mid), authorPayload.reaction(mid, r), REACT_PUSH_EVERY);
        return json({ ok: true, id: mid, r });
      }
      const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim().slice(0, COMMENT_MAX) : '';
      if (!text) return json({ error: 'Bitte schreib etwas.' }, 400);
      const waiting = (await Promise.all((await listKeys('kp/')).map((k) => readJson(k, null)))).filter(Boolean);
      const same = waiting.find((k) => k.dev === dev && k.mid === mid && normText(k.text) === normText(text));
      if (same) return json({ ok: true, id: same.id, ts: same.ts }); // doppelt getippt
      if (waiting.length >= PENDING_COMMENTS_MAX) return json({ error: 'Gerade sind sehr viele Kommentare unterwegs. Probier es später noch einmal.' }, 429);
      if (waiting.filter((k) => k.dev === dev).length >= PENDING_PER_DEVICE) return json({ error: 'Deine letzten Kommentare sind noch unterwegs. Warte kurz, bis sie da sind.' }, 429);
      const k = { id: newId(), mid, text, ts: new Date().toISOString(), dev, status: 'wartet' };
      await writeJson('kp/' + k.id, k);
      try { await notifyModerators(moderatorPayload.comment(k)); } catch (e) { }
      return json({ ok: true, id: k.id, ts: k.ts });
    } catch (e) {
      return json({ error: msg(e) }, 502);
    }
  }

  if (op === 'mine') {
    const strs = (a) => (Array.isArray(a) ? a.filter((t) => typeof t === 'string').slice(0, 5) : []);
    const texts = strs(body.texts), qs = strs(body.questions);
    const kids = Array.isArray(body.comments) ? body.comments.filter((t) => typeof t === 'string' && ID_RE.test(t)).slice(0, 10) : [];
    try {
      const approved = texts.length ? new Set((await readIndex()).map((m) => normText(m.text))) : new Set();
      const items = await Promise.all(texts.map(async (t) => {
        if (approved.has(normText(t))) return { status: 'frei' };
        const r = await readJson('r/' + textHash(t), null);
        return r ? { status: 'nein', reason: r.reason || '' } : { status: 'wartet' };
      }));
      const questions = await Promise.all(qs.map(async (t) => {
        const a = await readJson('qa/' + textHash(t), null);
        return a ? { status: 'beantwortet', answer: a.answer || '', by: a.by || '', answeredAt: a.answeredAt || '' } : { status: 'offen' };
      }));
      const comments = await Promise.all(kids.map(async (cid) => {
        if (await readJson('kp/' + cid, null)) return { status: 'wartet' };
        const d = await readJson('kd/' + cid, null);
        return { status: !d ? 'weg' : d.status === 'frei' ? 'frei' : 'nein' };
      }));
      return json({ items, questions, comments });
    } catch (e) {
      return json({ error: msg(e) }, 502);
    }
  }

  const pin = process.env.STUDIO_PIN || '';
  if (!pin) return json({ error: 'STUDIO_PIN ist auf Netlify nicht gesetzt' }, 503);
  let sent = ''; try { sent = decodeURIComponent(req.headers.get('x-studio-pin') || ''); } catch (e) { }
  if (sent !== pin) return json({ error: 'Studio-PIN fehlt oder falsch' }, 401);

  // Moderatoren-Push: Niklas und Vincent melden ihr Gerät an und bekommen Bescheid, sobald etwas wartet
  if (op === 'mod-subscribe' || op === 'mod-unsubscribe' || op === 'mod-subs' || op === 'mod-test') {
    try {
      const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
      const endpoint = typeof body.endpoint === 'string' ? body.endpoint : (body.sub && typeof body.sub.endpoint === 'string' ? body.sub.endpoint : '');
      if (op === 'mod-subscribe') {
        const clean = cleanSubscription(body.sub);
        if (!clean) return json({ error: 'Push-Abo unvollständig' }, 400);
        await writeJson('mod/' + endpointHash(clean.endpoint), { sub: clean, name, at: new Date().toISOString() });
      }
      if (op === 'mod-unsubscribe') {
        if (!endpoint) return json({ error: 'endpoint fehlt' }, 400);
        await remove('mod/' + endpointHash(endpoint));
      }
      if (op === 'mod-test') {
        if (!endpoint) return json({ error: 'endpoint fehlt' }, 400);
        const m = await readJson('mod/' + endpointHash(endpoint), null);
        if (!m || !m.sub) return json({ error: 'Dieses Gerät ist nicht angemeldet' }, 404);
        const r = await sendPush(m.sub, moderatorPayload.test(m.name), { ttl: 600, urgency: 'high' });
        if (r.gone) await remove('mod/' + endpointHash(endpoint));
        return json({ ok: true, pushed: r.ok, why: r.ok ? '' : (r.why || '') });
      }
      const items = (await listModerators()).map((m) => ({ name: m.name || '', at: m.at || '', hash: endpointHash(m.sub.endpoint) }));
      items.sort((a, b) => (a.at < b.at ? 1 : -1));
      return json({ ok: true, items, pushReady: await pushReady() });
    } catch (e) {
      return json({ error: msg(e) }, 502);
    }
  }

  const id = typeof body.id === 'string' && ID_RE.test(body.id) ? body.id : '';
  const reason = typeof body.reason === 'string' ? body.reason.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
  const answer = typeof body.answer === 'string' ? body.answer.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim().slice(0, 1200) : '';
  const by = typeof body.by === 'string' ? body.by.replace(/\s+/g, ' ').trim().slice(0, 40) : '';

  try {
    if (op === 'pending') {
      const keys = await listKeys('p/');
      const items = (await Promise.all(keys.map((k) => readJson(k, null)))).filter(Boolean);
      items.sort((a, b) => (a.ts < b.ts ? 1 : -1));
      // Wartende Kommentare, älteste zuerst, jeweils mit dem Text des Moments, zu dem sie gehören (ohne Geräte-Hash)
      const texts = new Map((await readIndex()).map((m) => [m.id, m.text]));
      const comments = (await Promise.all((await listKeys('kp/')).map((k) => readJson(k, null)))).filter(Boolean)
        .map((k) => ({ id: k.id, mid: k.mid, text: k.text, ts: k.ts, moment: texts.get(k.mid) || '' }));
      comments.sort((a, b) => (a.ts > b.ts ? 1 : -1));
      return json({ items, comments });
    }
    if (op === 'approved') return json({ items: await socialItems(await readIndex()) });
    // Frage von Hand nachtragen (Prüfseite): wenn die Mail da ist, die Einsendung aber nicht gespeichert wurde.
    // Gleiche Form wie aus submission-created; die Antwort findet das Gerät später über den Wortlaut (qa/<hash>).
    if (op === 'question-add') {
      const txt = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
      const text = txt(body.text, 2000);
      if (!text) return json({ error: 'Text fehlt' }, 400);
      const q = { id: newId(), text, name: txt(body.name, 40), passage: txt(body.passage, 80), date: txt(body.date, 10), ts: new Date().toISOString(), manual: true };
      await writeJson('q/' + q.id, q);
      return json({ ok: true, id: q.id });
    }
    // Protokoll der Einsendungen, die submission-created erreicht haben (neueste zuerst, ohne Texte)
    if (op === 'submission-log') {
      const keys = (await listKeys('slog/')).sort().reverse().slice(0, 30);
      const items = (await Promise.all(keys.map((k) => readJson(k, null)))).filter(Boolean);
      return json({ items });
    }
    // Private Momente (ohne Haken) gibt es seit 26.10.2026 nicht mehr auf dem Server; alte Einträge unter n/ werden gelöscht
    if (op === 'private-purge') {
      const keys = await listKeys('n/');
      for (const k of keys) await remove(k);
      return json({ ok: true, removed: keys.length });
    }
    if (op === 'questions') {
      const keys = await listKeys('q/');
      const items = (await Promise.all(keys.map((k) => readJson(k, null)))).filter(Boolean);
      items.sort((a, b) => (a.ts < b.ts ? 1 : -1));
      return json({ items });
    }
    if (op === 'questions-done') {
      const keys = await listKeys('qd/');
      const items = (await Promise.all(keys.map((k) => readJson(k, null)))).filter(Boolean);
      items.sort((a, b) => ((a.doneAt || a.ts) < (b.doneAt || b.ts) ? 1 : -1));
      return json({ items: items.slice(0, 100) });
    }
    if (!id) return json({ error: 'id fehlt' }, 400);

    // Kommentar freigeben, nicht zeigen (wartend) oder wieder von der Wand nehmen (schon freigegeben)
    if (op === 'comment-approve' || op === 'comment-reject' || op === 'comment-remove') {
      const k = await readJson('kp/' + id, null) || await readJson('kd/' + id, null);
      if (!k) return json({ error: 'Kommentar nicht gefunden' }, 404);
      k.status = op === 'comment-approve' ? 'frei' : 'nein';
      k.decidedAt = new Date().toISOString();
      await writeJson('kd/' + id, k);
      await remove('kp/' + id);
      const idx = await readIndex();
      const ids = new Set(idx.map((m) => m.id));
      await updateJson('comments.json', {}, (all) => {
        for (const mid of Object.keys(all)) if (!ids.has(mid)) delete all[mid]; // Momente, die nicht mehr auf der Wand sind
        const list = (Array.isArray(all[k.mid]) ? all[k.mid] : []).filter((x) => x.id !== id);
        if (k.status === 'frei' && ids.has(k.mid)) list.push({ id, text: k.text, ts: k.ts });
        list.sort((a, b) => (a.ts > b.ts ? 1 : -1));
        if (list.length) all[k.mid] = list.slice(-30); else delete all[k.mid];
        return all;
      });
      let pushed = false;
      if (op === 'comment-approve') pushed = await pushAuthor(idx.find((m) => m.id === k.mid), authorPayload.comment(k), 0);
      return json({ ok: true, id, status: k.status, pushed });
    }

    // Frage beantworten (Antwort landet beim Fragenden) oder ohne Antwort ablegen
    if (op === 'question-answer' || op === 'question-done') {
      if (op === 'question-answer' && !answer) return json({ error: 'Bitte eine Antwort schreiben' }, 400);
      const q = await readJson('q/' + id, null) || await readJson('qd/' + id, null);
      if (!q) return json({ error: 'Frage nicht gefunden' }, 404);
      q.doneAt = new Date().toISOString();
      if (op === 'question-answer') {
        q.answer = answer;
        q.by = by;
        q.answeredAt = q.doneAt;
        await writeJson('qa/' + textHash(q.text), { answer, by, answeredAt: q.answeredAt, id });
      }
      await writeJson('qd/' + id, q);
      await remove('q/' + id);
      // Push an das Gerät, das gefragt hat (falls es eins hinterlegt hat); scheitert leise, die Antwort steht trotzdem
      let pushed = false;
      if (op === 'question-answer') pushed = await pushAnswer(q);
      return json({ ok: true, id, pushed });
    }

    if (op === 'approve' || op === 'reject') {
      if (op === 'reject' && !reason) return json({ error: 'Bitte eine kurze Begründung angeben' }, 400);
      const m = await readJson('p/' + id, null) || await readJson('d/' + id, null);
      if (!m) return json({ error: 'Moment nicht gefunden' }, 404);
      m.status = op === 'approve' ? 'frei' : 'nein';
      m.decidedAt = new Date().toISOString();
      if (op === 'reject') m.reason = reason;
      await writeJson('d/' + id, m);
      await remove('p/' + id);
      if (op === 'reject') { await writeJson('r/' + textHash(m.text), { reason, decidedAt: m.decidedAt }); await remove('ms/' + textHash(m.text)); }
      else await remove('r/' + textHash(m.text));
      const idx = (await readIndex()).filter((x) => x.id !== id);
      if (m.status === 'frei') idx.unshift(publicView(m));
      await writeIndex(idx);
      return json({ ok: true, id, status: m.status });
    }
    if (op === 'unpublish') {
      if (!reason) return json({ error: 'Bitte eine kurze Begründung angeben' }, 400);
      const m = await readJson('d/' + id, null);
      if (m) {
        m.status = 'nein'; m.reason = reason; m.decidedAt = new Date().toISOString();
        await writeJson('d/' + id, m);
        await writeJson('r/' + textHash(m.text), { reason, decidedAt: m.decidedAt });
        await remove('ms/' + textHash(m.text)); // nicht mehr auf der Wand: auch keine Push mehr dazu
      }
      await writeIndex((await readIndex()).filter((x) => x.id !== id));
      return json({ ok: true, id, status: 'nein' });
    }
    return json({ error: 'Unbekannte Aktion' }, 400);
  } catch (e) {
    return json({ error: msg(e) }, 502);
  }
};

const msg = (e) => (e && e.message ? e.message : String(e));

// Schickt die Antwort als Push-Benachrichtigung an das Gerät, das die Frage gestellt hat (Abo unter s/<hash Fragetext>).
// Rückgabe: true = Push verschickt, false = kein Abo / keine Schlüssel / Versand gescheitert. Versand: lib/push.mjs.
async function pushAnswer(q) {
  const key = 's/' + textHash(q.text);
  const s = await readJson(key, null);
  if (!s || !s.sub) return false;
  const body = String(q.answer || '').replace(/\s+/g, ' ').trim();
  const r = await sendPush(s.sub, {
    title: q.by ? 'Antwort von ' + q.by : 'Deine Frage wurde beantwortet',
    body: body.length > 140 ? body.slice(0, 137).trimEnd() + '…' : body,
    url: '/',
    tag: 'meet-antwort-' + q.id
  });
  if (r.ok || r.gone) await remove(key); // nach dem Versand bzw. wenn das Abo weg ist (App gelöscht, Erlaubnis entzogen)
  return r.ok;
}

// Sagt dem Gerät Bescheid, das diesen Moment geteilt hat (Abo unter ms/<hash Moment-Text>) – falls es eins hinterlegt hat.
// every > 0 bündelt: höchstens eine Push in dieser Zeit (Reaktionen); 0 = jede einzeln (Kommentare). Scheitert leise.
async function pushAuthor(moment, payload, every) {
  try {
    if (!moment || !moment.text) return false;
    const key = 'ms/' + textHash(moment.text);
    const s = await readJson(key, null);
    if (!s || !s.sub) return false;
    if (every && s.last && Date.now() - Date.parse(s.last) < every) return false;
    const r = await sendPush(s.sub, payload, { ttl: 86400 });
    if (r.gone) { await remove(key); return false; } // App gelöscht oder Erlaubnis entzogen
    if (r.ok && every) await writeJson(key, { ...s, last: new Date().toISOString() });
    return r.ok;
  } catch (e) { return false; }
}
export const config = { path: '/.netlify/functions/wall' };
