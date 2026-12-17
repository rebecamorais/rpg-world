import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ClassContent } from '@shared/systems/dnd5e/class-resources';
import type { ClassData, ClassText } from '@shared/systems/dnd5e/content/class.schema';
import type { Edition } from '@shared/systems/dnd5e/content/editions';

const read = (edition: Edition, file: string) =>
  JSON.parse(
    readFileSync(
      join(process.cwd(), 'content/dnd5e', edition === '2014' ? 'srd-5.1' : 'srd-5.2', file),
      'utf8',
    ),
  );

/** A class as the content API sends it, in English and without the descriptions. */
export function srdClass(edition: Edition, classId: string): ClassContent {
  const data = (read(edition, 'classes.json') as ClassData[]).find((c) => c.id === classId)!;
  const text = (read(edition, 'i18n/en/classes.json') as Record<string, ClassText>)[classId];
  const [subclass] = data.subclasses;
  return {
    classId,
    edition,
    hitDie: data.hitDie,
    proficiencies: data.proficiencies,
    ...(data.spellcasting && { spellcasting: data.spellcasting }),
    features: data.features.map((f) => ({ ...f, name: text.features[f.id].name })),
    subclassFeatures: [],
    tables: [],
    choices: [],
    resources: data.resources.map((r) => ({ ...r, ...text.resources[r.id], description: '' })),
    subclass: { id: subclass.id, names: [], resources: [] },
  };
}
