/**
 * The words of a community's settings screen (/panel/ajustes/): its list of
 * sections and what each one says inside, in the five UI languages. What the
 * pieces, the presets, the AI agent and the roles say stays in their own files
 * (i18n/panel-settings.ts, i18n/panel-people.ts, i18n/saldo.ts).
 */
import type { SupportedLocale } from '@numinia/domain';

/** The sections, by the `#id` of their address (`perfil` and `miembros` lead to another page). */
export type SettingsSection =
  | 'invitar'
  | 'notificaciones'
  | 'denunciar'
  | 'salir'
  | 'perfil'
  | 'secciones'
  | 'miembros'
  | 'roles'
  | 'invitaciones'
  | 'acceso'
  | 'normas'
  | 'vetados'
  | 'registro'
  | 'agente'
  | 'oraculos'
  | 'cerrar';

export interface CommunitySettingsWords {
  /** The phrase of whoever belongs or visits, and of whoever runs it. */
  readonly phrase: string;
  readonly phraseRuns: string;
  readonly groups: {
    readonly you: string;
    readonly community: string;
    readonly people: string;
    readonly living: string;
    readonly advanced: string;
  };
  /** Each section: its name and its line. */
  readonly sections: Readonly<Record<SettingsSection, readonly [name: string, line: string]>>;
  readonly save: string;
  readonly copyLink: string;
  readonly notices: readonly [string, string, string];
  readonly report: {
    readonly reason: string;
    readonly what: string;
    readonly note: string;
    readonly send: string;
  };
  readonly leave: { readonly text: string; readonly lastOwner: string };
  readonly access: {
    readonly who: string;
    readonly open: readonly [string, string];
    readonly closed: readonly [string, string];
    readonly minAge: string;
  };
  readonly invitations: {
    readonly columns: readonly [string, string, string];
    /** What the list holds today: the house's invitations to run the community. */
    readonly note: string;
    readonly revoke: string;
    readonly create: string;
  };
  readonly banned: { readonly columns: readonly [string, string, string] };
  readonly parts: { readonly columns: readonly [string, string] };
  readonly agent: { readonly state: string; readonly model: string; readonly cap: string };
  readonly log: { readonly columns: readonly [string, string, string] };
  readonly close: { readonly transfer: string; readonly close: string };
}

export const COMMUNITY_SETTINGS_UI: Readonly<Record<SupportedLocale, CommunitySettingsWords>> = {
  es: {
    phrase: 'Decide qué quieres de esta comunidad.',
    phraseRuns: 'Decide cómo funciona la comunidad.',
    groups: {
      you: 'Para ti',
      community: 'La comunidad',
      people: 'La gente',
      living: 'Convivencia',
      advanced: 'Avanzado',
    },
    sections: {
      invitar: ['Invitar', 'Comparte el enlace de la comunidad.'],
      notificaciones: ['Notificaciones', 'De qué quieres enterarte.'],
      denunciar: ['Denunciar', 'Cuéntaselo al equipo de Numinia.'],
      salir: ['Salir', 'Deja de ser miembro.'],
      perfil: ['Perfil', 'Logo, cartel, frase y rasgos. Se edita en la portada.'],
      secciones: ['Secciones', 'Qué se ve en el menú y cómo se llama.'],
      miembros: ['Miembros', 'Abre Miembros, con tus funciones.'],
      roles: ['Roles', 'Qué puede hacer cada papel.'],
      invitaciones: ['Invitaciones', 'Crear, enviar y anular.'],
      acceso: ['Acceso', 'Quién puede entrar y desde qué edad.'],
      normas: ['Normas', 'Abre Normas para añadir o cambiar.'],
      vetados: ['Vetados', 'Quién no puede volver y por qué.'],
      registro: ['Registro', 'Quién cambió qué y cuándo.'],
      agente: ['Agente IA', 'El asistente y su límite de gasto.'],
      oraculos: ['Acceso de los Oráculos', 'Qué pueden hacer aquí.'],
      cerrar: ['Traspasar o cerrar', 'Pide confirmación.'],
    },
    save: 'Guardar cambios',
    copyLink: 'Copiar enlace',
    notices: ['Encuentros nuevos', 'Novedades de la comunidad', 'Misiones y propuestas para ti'],
    report: {
      reason: 'Motivo',
      what: 'Qué ha pasado',
      note: 'La lee el equipo de Numinia, no quien lleva la comunidad.',
      send: 'Enviar denuncia',
    },
    leave: {
      text: 'Pierdes la carta de la comunidad y tus roles en ella.',
      lastOwner: 'No puedes salir mientras seas la única persona al frente de la comunidad.',
    },
    access: {
      who: 'Quién puede entrar',
      open: ['Abierta', 'Se ve en Comunidades y cualquiera se une al momento.'],
      closed: ['Cerrada', 'No se ve desde fuera. Solo se entra con invitación.'],
      minAge: 'Edad mínima',
    },
    invitations: {
      columns: ['Para quién', 'Caduca', 'Usos'],
      note: 'Aquí salen las invitaciones a llevar la comunidad, que hoy envía Numinia.',
      revoke: 'Anular',
      create: 'Crear invitación',
    },
    banned: { columns: ['Persona', 'Por qué', 'Desde'] },
    parts: { columns: ['Sección', 'Se ve'] },
    agent: { state: 'Estado', model: 'Modelo', cap: 'Tope de gasto' },
    log: { columns: ['Fecha', 'Quién', 'Cambio'] },
    close: { transfer: 'Traspasar la comunidad', close: 'Cerrar la comunidad' },
  },
  en: {
    phrase: 'Choose what you want from this community.',
    phraseRuns: 'Decide how the community works.',
    groups: {
      you: 'For you',
      community: 'The community',
      people: 'People',
      living: 'Living together',
      advanced: 'Advanced',
    },
    sections: {
      invitar: ['Invite', "Share the community's link."],
      notificaciones: ['Notifications', 'What you want to hear about.'],
      denunciar: ['Report', 'Tell the Numinia team.'],
      salir: ['Leave', 'Stop being a member.'],
      perfil: ['Profile', 'Logo, poster, phrase and traits. Edited on the cover.'],
      secciones: ['Sections', 'What the menu shows and what it is called.'],
      miembros: ['Members', 'Opens Members, with what you can do there.'],
      roles: ['Roles', 'What each role can do.'],
      invitaciones: ['Invitations', 'Create, send and cancel.'],
      acceso: ['Access', 'Who can come in, and from what age.'],
      normas: ['Rules', 'Open Rules to add or change them.'],
      vetados: ['Banned', 'Who cannot come back, and why.'],
      registro: ['Record', 'Who changed what, and when.'],
      agente: ['AI agent', 'The assistant and its spending limit.'],
      oraculos: ["The Oracles' access", 'What they can do here.'],
      cerrar: ['Hand over or close', 'Asks for confirmation.'],
    },
    save: 'Save changes',
    copyLink: 'Copy link',
    notices: ['New gatherings', 'Community news', 'Missions and proposals for you'],
    report: {
      reason: 'Reason',
      what: 'What happened',
      note: 'The Numinia team reads it, not whoever runs the community.',
      send: 'Send report',
    },
    leave: {
      text: "You lose the community's card and your roles in it.",
      lastOwner: 'You cannot leave while you are the only person in charge of the community.',
    },
    access: {
      who: 'Who can come in',
      open: ['Open', 'It shows in Communities and anyone joins right away.'],
      closed: ['Closed', 'It cannot be seen from outside. You only get in with an invitation.'],
      minAge: 'Minimum age',
    },
    invitations: {
      columns: ['For whom', 'Expires', 'Uses'],
      note: 'These are the invitations to run the community, which Numinia sends today.',
      revoke: 'Cancel invitation',
      create: 'Create invitation',
    },
    banned: { columns: ['Person', 'Why', 'Since'] },
    parts: { columns: ['Section', 'Shown'] },
    agent: { state: 'Status', model: 'Model', cap: 'Spending limit' },
    log: { columns: ['Date', 'Who', 'Change'] },
    close: { transfer: 'Hand over the community', close: 'Close the community' },
  },
  ja: {
    phrase: 'このコミュニティに望むことを決めましょう。',
    phraseRuns: 'コミュニティの運営方法を決めましょう。',
    groups: {
      you: 'あなた向け',
      community: 'コミュニティ',
      people: '人',
      living: '共に過ごすために',
      advanced: '詳細設定',
    },
    sections: {
      invitar: ['招待する', 'コミュニティのリンクを共有します。'],
      notificaciones: ['通知', '何を知らせてほしいか。'],
      denunciar: ['通報', 'Numiniaのチームに伝えます。'],
      salir: ['退出', 'メンバーをやめます。'],
      perfil: ['プロフィール', 'ロゴ、ポスター、ひとこと、特徴。表紙で編集します。'],
      secciones: ['セクション', 'メニューに表示するものと、その呼び名。'],
      miembros: ['メンバー', 'あなたの権限でメンバーを開きます。'],
      roles: ['ロール', '各ロールにできること。'],
      invitaciones: ['招待', '作成、送信、取り消し。'],
      acceso: ['アクセス', '誰が何歳から入れるか。'],
      normas: ['ルール', 'ルールを開いて追加・変更します。'],
      vetados: ['参加禁止', '戻れない人とその理由。'],
      registro: ['記録', '誰が何をいつ変えたか。'],
      agente: ['AIエージェント', 'アシスタントと支出の上限。'],
      oraculos: ['オラクルのアクセス', 'ここでできること。'],
      cerrar: ['譲渡または閉鎖', '確認を求めます。'],
    },
    save: '変更を保存',
    copyLink: 'リンクをコピー',
    notices: ['新しい集い', 'コミュニティのお知らせ', 'あなたへのミッションと提案'],
    report: {
      reason: '理由',
      what: '何があったか',
      note: '読むのはNuminiaのチームで、コミュニティの運営者ではありません。',
      send: '通報を送る',
    },
    leave: {
      text: 'コミュニティのカードと、そこでのロールを失います。',
      lastOwner: 'コミュニティの責任者があなた一人の間は退出できません。',
    },
    access: {
      who: '入れる人',
      open: ['オープン', 'コミュニティ一覧に表示され、誰でもすぐに参加できます。'],
      closed: ['クローズド', '外からは見えません。招待された人だけが入れます。'],
      minAge: '最低年齢',
    },
    invitations: {
      columns: ['相手', '期限', '使用回数'],
      note: 'ここに表示されるのは、現在Numiniaが送っているコミュニティ運営への招待です。',
      revoke: '取り消す',
      create: '招待を作成',
    },
    banned: { columns: ['人', '理由', '開始日'] },
    parts: { columns: ['セクション', '表示'] },
    agent: { state: '状態', model: 'モデル', cap: '支出の上限' },
    log: { columns: ['日付', '誰が', '変更'] },
    close: { transfer: 'コミュニティを譲渡', close: 'コミュニティを閉鎖' },
  },
  ko: {
    phrase: '이 커뮤니티에서 무엇을 원하는지 정하세요.',
    phraseRuns: '커뮤니티의 운영 방식을 정하세요.',
    groups: {
      you: '나를 위해',
      community: '커뮤니티',
      people: '사람들',
      living: '함께 지내기',
      advanced: '고급',
    },
    sections: {
      invitar: ['초대하기', '커뮤니티 링크를 공유하세요.'],
      notificaciones: ['알림', '어떤 소식을 받고 싶은지.'],
      denunciar: ['신고', 'Numinia 팀에 알려 주세요.'],
      salir: ['나가기', '구성원에서 빠집니다.'],
      perfil: ['프로필', '로고, 포스터, 한마디, 특징. 표지에서 편집합니다.'],
      secciones: ['섹션', '메뉴에 보이는 것과 그 이름.'],
      miembros: ['구성원', '내 권한으로 구성원을 엽니다.'],
      roles: ['역할', '각 역할이 할 수 있는 일.'],
      invitaciones: ['초대', '만들기, 보내기, 취소하기.'],
      acceso: ['입장', '누가 몇 살부터 들어올 수 있는지.'],
      normas: ['규칙', '규칙을 열어 추가하거나 바꿉니다.'],
      vetados: ['차단됨', '돌아올 수 없는 사람과 그 이유.'],
      registro: ['기록', '누가 무엇을 언제 바꿨는지.'],
      agente: ['AI 에이전트', '도우미와 지출 한도.'],
      oraculos: ['오라클의 접근', '여기서 할 수 있는 일.'],
      cerrar: ['양도 또는 닫기', '확인을 요청합니다.'],
    },
    save: '변경 사항 저장',
    copyLink: '링크 복사',
    notices: ['새 모임', '커뮤니티 소식', '나를 위한 미션과 제안'],
    report: {
      reason: '사유',
      what: '무슨 일이 있었나요',
      note: '커뮤니티 운영자가 아니라 Numinia 팀이 읽습니다.',
      send: '신고 보내기',
    },
    leave: {
      text: '커뮤니티 카드와 그 안의 역할을 잃게 됩니다.',
      lastOwner: '커뮤니티 책임자가 나 혼자인 동안에는 나갈 수 없습니다.',
    },
    access: {
      who: '누가 들어올 수 있나요',
      open: ['공개', '커뮤니티 목록에 보이고 누구나 바로 참여합니다.'],
      closed: ['비공개', '밖에서는 보이지 않습니다. 초대를 받아야만 들어옵니다.'],
      minAge: '최소 나이',
    },
    invitations: {
      columns: ['대상', '만료', '사용'],
      note: '여기에는 현재 Numinia가 보내는 커뮤니티 운영 초대가 표시됩니다.',
      revoke: '초대 취소',
      create: '초대 만들기',
    },
    banned: { columns: ['사람', '이유', '시작일'] },
    parts: { columns: ['섹션', '표시'] },
    agent: { state: '상태', model: '모델', cap: '지출 한도' },
    log: { columns: ['날짜', '누가', '변경'] },
    close: { transfer: '커뮤니티 양도', close: '커뮤니티 닫기' },
  },
  'pt-br': {
    phrase: 'Decida o que você quer desta comunidade.',
    phraseRuns: 'Decida como a comunidade funciona.',
    groups: {
      you: 'Para você',
      community: 'A comunidade',
      people: 'As pessoas',
      living: 'Convivência',
      advanced: 'Avançado',
    },
    sections: {
      invitar: ['Convidar', 'Compartilhe o link da comunidade.'],
      notificaciones: ['Notificações', 'Do que você quer saber.'],
      denunciar: ['Denunciar', 'Conte à equipe da Numinia.'],
      salir: ['Sair', 'Deixe de ser membro.'],
      perfil: ['Perfil', 'Logo, cartaz, frase e traços. Edita-se na capa.'],
      secciones: ['Seções', 'O que aparece no menu e como se chama.'],
      miembros: ['Membros', 'Abre Membros, com as suas funções.'],
      roles: ['Papéis', 'O que cada papel pode fazer.'],
      invitaciones: ['Convites', 'Criar, enviar e anular.'],
      acceso: ['Acesso', 'Quem pode entrar e a partir de que idade.'],
      normas: ['Normas', 'Abra Normas para adicionar ou mudar.'],
      vetados: ['Banidos', 'Quem não pode voltar e por quê.'],
      registro: ['Registro', 'Quem mudou o quê e quando.'],
      agente: ['Agente de IA', 'O assistente e seu limite de gasto.'],
      oraculos: ['Acesso dos Oráculos', 'O que podem fazer aqui.'],
      cerrar: ['Transferir ou fechar', 'Pede confirmação.'],
    },
    save: 'Salvar mudanças',
    copyLink: 'Copiar link',
    notices: ['Encontros novos', 'Novidades da comunidade', 'Missões e propostas para você'],
    report: {
      reason: 'Motivo',
      what: 'O que aconteceu',
      note: 'Quem lê é a equipe da Numinia, não quem cuida da comunidade.',
      send: 'Enviar denúncia',
    },
    leave: {
      text: 'Você perde a carta da comunidade e os seus papéis nela.',
      lastOwner: 'Você não pode sair enquanto for a única pessoa à frente da comunidade.',
    },
    access: {
      who: 'Quem pode entrar',
      open: ['Aberta', 'Aparece em Comunidades e qualquer pessoa entra na hora.'],
      closed: ['Fechada', 'Não se vê de fora. Só se entra com convite.'],
      minAge: 'Idade mínima',
    },
    invitations: {
      columns: ['Para quem', 'Expira', 'Usos'],
      note: 'Aqui aparecem os convites para cuidar da comunidade, que hoje a Numinia envia.',
      revoke: 'Anular',
      create: 'Criar convite',
    },
    banned: { columns: ['Pessoa', 'Por quê', 'Desde'] },
    parts: { columns: ['Seção', 'Aparece'] },
    agent: { state: 'Estado', model: 'Modelo', cap: 'Limite de gasto' },
    log: { columns: ['Data', 'Quem', 'Mudança'] },
    close: { transfer: 'Transferir a comunidade', close: 'Fechar a comunidade' },
  },
};
