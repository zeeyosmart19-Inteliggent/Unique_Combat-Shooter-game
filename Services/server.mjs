// Entry point for the gateway process. Reads configuration from the environment and refuses to start when it is incomplete.
import { loadConfig } from './shared/config.mjs';
import { AuthService } from './auth/service.mjs';
import { Matchmaker } from './matchmaking/matchmaker.mjs';
import { LocalAllocator, AgonesAllocator, CostGuard } from './allocator/allocator.mjs';
import { ResultsService } from './results/results.mjs';
import { createGateway } from './gateway/app.mjs';
const cfg = loadConfig(process.env, {
  PORT: { type: 'int', default: 8080, min: 1, max: 65535 }, UC_SERVER_KEY: { minLength: 32 }, UC_RESULT_KEY: { minLength: 32 }, UC_MATCH_SECRET: { minLength: 32 },
  UC_ALLOCATOR: { oneOf: ['local', 'agones'], default: 'local' }, UC_ALLOCATOR_URL: { required: false }, UC_MAX_SERVERS: { type: 'int', default: 200, min: 1 },
});
const inner = cfg.UC_ALLOCATOR === 'agones' ? new AgonesAllocator({ url: cfg.UC_ALLOCATOR_URL }) : new LocalAllocator([{ host: '127.0.0.1', port: 7777 }]);
const allocator = new CostGuard(inner, { maxServers: cfg.UC_MAX_SERVERS });
const auth = new AuthService(), matchmaker = new Matchmaker({ allocator, secret: cfg.UC_MATCH_SECRET }), results = new ResultsService({ key: cfg.UC_RESULT_KEY });
setInterval(() => matchmaker.tick().catch(() => {}), 1000).unref?.();
createGateway({ auth, matchmaker, results, serverKey: cfg.UC_SERVER_KEY }).listen(cfg.PORT, () => console.log(JSON.stringify({ level: 'info', service: 'gateway', msg: 'listening', port: cfg.PORT })));
