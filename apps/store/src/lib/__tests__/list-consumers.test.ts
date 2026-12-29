import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const consumers = [
  'communities/CommunitiesIndex.astro',
  'communities/AgendaPage.astro',
  'encuentros/EncuentrosPage.astro',
  'casa/CasaLista.astro',
  'lap/admin/AdminCommunitiesPage.astro',
  'lap/admin/AdminServersPage.astro',
  'lap/admin/CitizensList.tsx',
  'lap/admin/WorldsPanel.tsx',
  'panel/PeopleMembers.tsx',
  'panel/PanelEncuentros.tsx',
  'panel/PanelSedes.tsx',
  'mundos/WorldsList.astro',
];

describe('shared list controls', () => {
  it.each(consumers)('%s uses the toolbar instead of a private switch', (file) => {
    const source = readFileSync(new URL(`../../components/${file}`, import.meta.url), 'utf8');
    expect(source.match(/<ListToolbar\b/g)).toHaveLength(1);
    expect(source).not.toMatch(
      /<(?:PanelListBar|ListBar|OwnSwitch|FilterFold|EncounterViews)\b|class(?:Name)?="lista-barra"/,
    );
  });
});
