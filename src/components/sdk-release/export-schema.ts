import { writeFileSync } from 'node:fs';
import { toJSONSchema } from 'zod/mini';
import { format, resolveConfig } from 'prettier';
import { seriesSchema } from './model';

async function writeSchema() {
  const target = new URL('./data/series.schema.json', import.meta.url);
  const schema = toJSONSchema(seriesSchema, { reused: 'ref' });
  const options = await resolveConfig(target.pathname);
  writeFileSync(
    target,
    await format(JSON.stringify(schema), { ...options, parser: 'json' }),
  );
}
void writeSchema();
