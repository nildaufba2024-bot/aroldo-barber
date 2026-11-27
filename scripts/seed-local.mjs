import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openBookingDb } from '../booking-api.mjs';
import { officialServices } from '../official-services.mjs';

const path = resolve('data', 'bookings.sqlite');
if (existsSync(path)) throw new Error('Banco local já existe. O seed não sobrescreve agendamentos.');
const images = JSON.parse(readFileSync(resolve('dist','catalogo-servicos.json'),'utf8'));
const photos = new Map(images.map(item => [item.name,item.image]));
const db = openBookingDb(path);
try {
  db.exec('BEGIN IMMEDIATE');
  db.prepare('UPDATE services SET enabled=0').run();
  const upsert = db.prepare('INSERT INTO services(name,duration,enabled,price_cents,photo_url,description) VALUES (?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET duration=excluded.duration,enabled=excluded.enabled,price_cents=excluded.price_cents,photo_url=excluded.photo_url,description=excluded.description');
  for (const service of officialServices) {
    upsert.run(service.name, service.duration, 1, service.priceCents, photos.get(service.name) || null, service.description || '');
  }
  const hours = db.prepare('UPDATE hours SET opens=?,closes=?,break_start=NULL,break_end=NULL WHERE weekday=?');
  hours.run(null,null,0);
  for (const weekday of [1,2,3,4,5]) hours.run('08:00','19:00',weekday);
  hours.run('08:00','17:00',6);
  db.exec('COMMIT');
  console.log('Agenda de teste criada: 19 serviços documentados; horários de referência em America/Bahia.');
  console.log('Durações do arquivo original são provisórias e servem apenas aos testes locais.');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
} finally {
  db.close();
}
