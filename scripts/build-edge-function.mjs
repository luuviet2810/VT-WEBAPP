import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

const NPM_VERSION_MAP = {
  express: 'npm:express@4.21.2',
  cors: 'npm:cors@2.8.5',
  pg: 'npm:pg@8.13.1',
  bcryptjs: 'npm:bcryptjs@3.0.3',
  jsonwebtoken: 'npm:jsonwebtoken@9.0.2',
  zod: 'npm:zod@4.6.7',
  '@aws-sdk/client-s3': 'npm:@aws-sdk/client-s3@3.700.0',
  '@aws-sdk/s3-request-presigner': 'npm:@aws-sdk/s3-request-presigner@3.700.0',
  '@supabase/supabase-js': 'npm:@supabase/supabase-js@2.49.1',
};

const NODE_BUILTINS = new Set([
  'crypto', 'fs', 'path', 'url', 'http', 'https', 'net', 'tls',
  'stream', 'events', 'util', 'buffer', 'os', 'child_process', 'timers',
]);

const npmRewritePlugin = {
  name: 'deno-npm-specifiers',
  setup(b) {
    // Replace heavy Telegraf bot (polling/telegraf) with lightweight outbound-only adapter
    b.onResolve({ filter: /telegram\/bot(\.js)?$/ }, () => ({
      path: path.resolve(process.cwd(), 'gara-bot-server/src/telegram/bot.edge.ts'),
    }));
    // No-op dotenv in Edge Runtime (secrets come from Deno.env / process.env)
    b.onResolve({ filter: /^dotenv$/ }, () => ({
      path: 'dotenv-edge-noop',
      namespace: 'edge-noop',
    }));
    b.onLoad({ filter: /.*/, namespace: 'edge-noop' }, () => ({
      contents: 'export default { config: () => ({ parsed: {} }) }; export const config = () => ({ parsed: {} });',
      loader: 'js',
    }));
    b.onResolve({ filter: /.*/ }, (args) => {
      if (NODE_BUILTINS.has(args.path)) {
        return { path: `node:${args.path}`, external: true };
      }
      if (args.path.startsWith('node:')) {
        return { path: args.path, external: true };
      }
      return undefined;
    });
    for (const [pkg, target] of Object.entries(NPM_VERSION_MAP)) {
      const escaped = pkg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      b.onResolve({ filter: new RegExp(`^${escaped}(\\/.*)?$`) }, (args) => {
        if (args.path === pkg) {
          return { path: target, external: true };
        }
        return { path: `${target}${args.path.slice(pkg.length)}`, external: true };
      });
    }
  },
};

const outFile = path.resolve(process.cwd(), 'supabase/functions/vtauto-api/index.ts');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

await build({
  entryPoints: [path.resolve(process.cwd(), 'gara-bot-server/src/edge.ts')],
  outfile: outFile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  plugins: [npmRewritePlugin],
  banner: {
    js: '// @ts-nocheck — Bundled Express Backend for Supabase Edge Runtime (Deno 2)\n',
  },
});

console.log('✅ Built supabase/functions/vtauto-api/index.ts');
