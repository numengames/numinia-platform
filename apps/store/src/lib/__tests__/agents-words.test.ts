import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@numinia/domain';
import { AGENTS_UI, named } from '../../i18n/agentes';
import { COMMUNITY_SECTION_HEADER_UI } from '../../i18n/community-section-header';
import { cartaDeCasa, type CasaCartaItem } from '../../components/casa/carta-casa';
import { cartaDeAgente } from '../../components/casa/carta-persona';
import { ESTADO_AGENTE } from '../agentes';

const component = (file: string): string =>
  readFileSync(new URL(`../../components/${file}`, import.meta.url), 'utf8');
const source = (file: string): string => component(`agentes/${file}`);
const others = SUPPORTED_LOCALES.filter((one) => one !== 'es');

describe('the agents’ words', () => {
  it('keeps the Spanish text', () => {
    expect(AGENTS_UI.es.states).toEqual(ESTADO_AGENTE);
    expect(named(AGENTS_UI.es.listTitle, 'Acme')).toBe('Los agentes de Acme');
    expect(named(AGENTS_UI.es.rehearsal, '$&')).toBe(
      'Ensayo local: te contesta una IA con la ficha de $& (Hermes, en este ordenador), no una persona.',
    );
    expect(AGENTS_UI.es).toMatchObject({
      agent: 'Agente',
      guide: 'Guía de Numinia',
      guideKind: 'Guía local de la plataforma',
      guideType: 'Guía local',
      guideText: 'Consulta la portada y los encuentros de la comunidad.',
      guideBody:
        'Esta comunidad no tiene agentes públicos en el directorio. Esta guía local es de solo lectura: no responde mensajes ni actúa en nombre de la comunidad.',
      guideDesc: 'Guía local de Numinia para {name}.',
      seeHome: 'Ver portada',
      seeGatherings: 'Ver encuentros',
      empty: 'Sin agentes públicos. Consulta la guía local de Numinia.',
      listDesc:
        'Sus agentes digitales: quién es cada uno, qué hace solo y qué pregunta antes. Lo que dicen sale de su archivo.',
      readOnly: 'Solo lectura',
      searchGuide: 'Busca una guía…',
      search: 'Busca un agente…',
      guideNoun: 'guía',
      one: 'agente',
      many: 'agentes',
      actives: 'activos',
      role: 'Papel',
      portrait: 'Retrato de {name}',
      noPortrait: 'Sin retrato todavía',
      since: 'En el archivo desde',
      when: 'Llámalo cuando',
      sources: 'De dónde saca lo que sabe',
      files: 'Sus papeles en el archivo',
      soul: 'Quién es y cómo habla',
      operator: 'Qué hace solo y qué pregunta antes',
      references: 'Dónde busca lo que sabe',
      whoIs: 'Quién es',
      mission: 'Su misión',
      may: 'Qué puede hacer',
      alone: 'Hace solo',
      escalate: 'Pregunta antes',
      missing: 'Su archivo no lo dice.',
      talkTo: 'Habla con {name}',
      draftSheet: 'Su ficha está en borrador.',
      conversation: 'Conversación con {name}',
      message: 'Tu mensaje',
      write: 'Escríbele a {name}…',
      send: 'Enviar',
      busy: 'Todavía está contestando; espera un momento.',
      noSheet: 'Este agente no tiene ficha para hablar.',
      unavailable: 'Ahora no contesta. ¿Está el servicio de chat arrancado en este ordenador?',
      failed: 'No se pudo enviar el mensaje.',
      you: 'Tú',
      ai: 'IA',
    });
  });

  it('has its own in each of the other four languages', () => {
    for (const locale of others) {
      const words = AGENTS_UI[locale];
      expect(Object.keys(words)).toEqual(Object.keys(AGENTS_UI.es));
      for (const key of [
        'since',
        'sources',
        'whoIs',
        'listDesc',
        'readOnly',
        'guideBody',
        'rehearsal',
        'failed',
      ] as const) {
        expect(words[key], `${locale} ${key}`).not.toBe(AGENTS_UI.es[key]);
      }
      // Portuguese says «send» with the very same word as Spanish.
      expect(words.send === AGENTS_UI.es.send, locale).toBe(locale === 'pt-br');
    }
  });

  it('no longer announces a Spanish guide', () => {
    for (const locale of others) {
      const { empty, guideKind } = AGENTS_UI[locale];
      expect(`${empty} ${guideKind}`, locale).not.toMatch(/Spanish|espanhol|スペイン|스페인/);
    }
  });

  it('heads the list with a phrase of its own in the three languages that lacked or risked one', () => {
    for (const locale of ['pt-br', 'ja', 'ko'] as const) {
      expect(COMMUNITY_SECTION_HEADER_UI[locale].phrases.agents, locale).not.toBe(
        COMMUNITY_SECTION_HEADER_UI.en.phrases.agents,
      );
    }
  });

  it.each(['AgentesLista.astro'])('%s follows the page’s language', (file) => {
    const text = source(file);
    expect(text).toContain('Astro.currentLocale');
    expect(text).toContain('AGENTS_UI[locale]');
    // English lives at the root: the address comes from the shared helper, never from a fixed prefix.
    expect(text).toContain('localeHref(locale, `/communities/${community.id}/');
    expect(text).not.toMatch(/\/es\/|lang="es"|locale="es"|es-ES|ESTADO_AGENTE\[/);
    expect(text).not.toMatch(
      /Retrato de|Sin retrato|Enviar|Quién es|Busca |Los agentes de|Guía de|Su archivo/,
    );
    expect(text).not.toMatch(
      /Habla con|Tu mensaje|Ensayo local|'Tú'|Ver portada|Ver encuentros|'Agentes'|="Agentes?"/,
    );
  });
});

describe('the card of an agent', () => {
  const agent = {
    id: 'a',
    nombre: 'Ada',
    estado: 'draft',
    papel: 'Keeps the logbook',
    desde: '2026-01-02',
  } as const;

  it('reads as before in Spanish, also when no language is asked for', () => {
    const carta = cartaDeAgente({ ...agent, estadoLabel: 'Borrador' });
    expect(carta).toEqual(cartaDeAgente({ ...agent, estadoLabel: 'Borrador' }, 'es'));
    expect(carta.tipo).toBe('Agente');
    expect(carta.tira).toEqual({
      tipo: 'iconos',
      items: [
        {
          icono: 'lightning',
          etiqueta: 'Agente digital',
          lectura: 'Agente digital de la comunidad',
        },
      ],
    });
    expect(carta.reverso.datos).toEqual([
      ['Estado', 'Borrador'],
      ['Desde', '2026-01-02'],
    ]);
  });

  it.each(others)('speaks %s around the agent’s own text', (locale) => {
    const words = AGENTS_UI[locale];
    const carta = cartaDeAgente({ ...agent, estadoLabel: words.states.draft }, locale);
    expect(carta.tipo).toBe(words.agent);
    expect(carta.reverso.titulo).toBe(words.agent);
    expect(carta.reverso.frase).toEqual(['Keeps the logbook']);
    expect(carta.tira).toEqual({
      tipo: 'iconos',
      items: [{ icono: 'lightning', etiqueta: words.digital, lectura: words.digitalOfCommunity }],
    });
    expect(carta.reverso.datos[1]).toEqual([words.cardSince, '2026-01-02']);
    expect(JSON.stringify(carta)).not.toMatch(/Borrador|Desde|de la comunidad/);
  });
});

describe('the frame of a home’s card', () => {
  const thing: CasaCartaItem = {
    id: 't',
    href: '/x/',
    kind: '',
    name: 'Thing',
    icon: 'key',
    fact: '',
    mark: { label: 'ok', tono: 'pino' },
    chips: [{ label: 'n' }],
    f: {},
  };
  const two = [{ label: 'n' }, { label: 'm' }];
  const words = (item: CasaCartaItem, locale?: 'en' | 'ja') => {
    const { carta } = cartaDeCasa(item, {
      lista: 'l',
      dato: 'D',
      cosas: 'things',
      ...(locale ? { locale } : {}),
    });
    return JSON.stringify([carta.pie[0], carta.reverso.datos, carta.ficha.secciones]);
  };

  it('keeps the Spanish words by default', () => {
    expect(words(thing)).toContain('"Estado"');
    expect(words(thing)).toContain('["Nota","n"]');
    expect(words(thing)).toContain('"Abrir"');
    expect(words({ ...thing, chips: two })).toContain('["Notas","n · m"]');
    expect(words({ ...thing, chips: [] })).toContain('["Qué es","things"]');
  });

  it('says them in the language asked for', () => {
    for (const item of [thing, { ...thing, chips: [] }, { ...thing, chips: two }]) {
      for (const locale of ['en', 'ja'] as const) {
        expect(words(item, locale)).not.toMatch(/Estado|Nota|Qué es|Abrir/);
      }
    }
  });

  it('hands the page’s language from the list to the card', () => {
    const card = component('casa/CasaCartaV1.astro');
    expect(card).toContain('deckLocale(Astro.props.locale, Astro.currentLocale)');
    expect(card).not.toMatch(/`Estado:/);
    expect(component('casa/CasaLista.astro')).toContain('locale={Astro.props.locale}');
  });
});
