import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { createServer } from './app-server.mjs';

if (existsSync(resolve('.env'))) process.loadEnvFile(resolve('.env'));

const port = Number(process.env.PORT || 5182);
const host = '127.0.0.1';
const database = resolve('data', 'bookings.sqlite');
const server = createServer(database).listen(port, host, () => {
  console.log('Prévia Aroldo v2: http://' + host + ':' + port + '/');
  console.log(process.env.AROLDO_DATA_MODE === 'supabase' ? 'Modo Supabase de homologação (projeto exclusivo configurado).' : 'Configuração local SQLite: ' + database);
});
for (const signal of ['SIGINT','SIGTERM']) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
