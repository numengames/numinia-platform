/** Words of the statistics page. */
import type { SupportedLocale } from '@numinia/domain';

export interface StatsWords {
  readonly name: string;
  readonly title: string;
  readonly phrase: string;
  readonly orbOpen: string;
  readonly communities: string;
  readonly calendar: string;
  readonly worlds: string;
  readonly archive: string;
  readonly cities: string;
  readonly active: string;
  readonly byMonth: string;
  readonly where: string;
  readonly upcoming: string;
  readonly held: string;
  readonly average: string;
  readonly encountersByMonth: string;
  readonly how: string;
  readonly inPerson: string;
  readonly online: string;
  readonly inWorld: string;
  readonly open: string;
  readonly inside: string;
  readonly visitsMonth: string;
  readonly visitsDay: string;
  readonly most: string;
  readonly objects: string;
  readonly projects: string;
  readonly copied: string;
  readonly kinds: string;
  readonly models: string;
  readonly avatars: string;
  readonly images: string;
  readonly media: string;
  readonly stored: string;
  readonly measuredLink: string;
  readonly measured: string;
  readonly mine: string;
  readonly mineTitle: string;
  readonly city: string;
  readonly members: string;
  readonly joining: string;
  readonly followers: string;
  readonly membersByMonth: string;
  readonly doing: string;
  readonly goMeet: string;
  readonly enterWorld: string;
  readonly readArchive: string;
  readonly from: string;
  readonly computer: string;
  readonly phone: string;
  readonly headset: string;
  readonly download: string;
  readonly down: string;
  readonly back: string;
}

export const ESTADISTICAS_UI: Readonly<Record<SupportedLocale, StatsWords>> = {
  es: {
    name: 'Estadísticas',
    title: 'Estadísticas de Numinia',
    phrase: 'La ciudad en cifras.',
    orbOpen: 'Ver esta cifra',
    communities: 'Comunidades',
    calendar: 'Calendario',
    worlds: 'Mundos',
    archive: 'Archivo',
    cities: 'Ciudades',
    active: 'Con actividad',
    byMonth: 'Comunidades, mes a mes',
    where: 'Dónde están',
    upcoming: 'Próximos',
    held: 'Celebrados',
    average: 'Van de media',
    encountersByMonth: 'Encuentros, mes a mes',
    how: 'Cómo se va',
    inPerson: 'En persona',
    online: 'En línea',
    inWorld: 'En un mundo',
    open: 'Abiertos',
    inside: 'Dentro ahora',
    visitsMonth: 'Visitas al mes',
    visitsDay: 'Visitas, día a día',
    most: 'Los más visitados',
    objects: 'Objetos',
    projects: 'Proyectos',
    copied: 'Con copia',
    kinds: 'De qué clase son',
    models: 'Modelos',
    avatars: 'Avatares',
    images: 'Imágenes',
    media: 'Sonido y vídeo',
    stored: 'Dónde se guardan',
    measuredLink: 'Qué se mide y qué no',
    measured:
      'Se cuenta lo público: comunidades, encuentros, mundos y archivo. Nunca datos de una persona. Las visitas y la asistencia todavía no se miden. Un «—» es un dato que falta. Todo es público: no hace falta iniciar sesión.',
    mine: 'La de tu comunidad',
    mineTitle: 'Cómo le va a tu comunidad.',
    city: 'La ciudad',
    members: 'Miembros',
    joining: 'Entran al mes',
    followers: 'La siguen',
    membersByMonth: 'Miembros, mes a mes',
    doing: 'Qué hacen aquí',
    goMeet: 'Van a encuentros',
    enterWorld: 'Entran en el mundo',
    readArchive: 'Leen el Archivo',
    from: 'Desde dónde entran',
    computer: 'Ordenador',
    phone: 'Móvil',
    headset: 'Gafas',
    download: 'Descargar',
    down: 'Ahora no se pueden consultar las cifras.',
    back: 'Volver a Ahora',
  },
  en: {
    name: 'Statistics',
    title: 'Numinia Statistics',
    phrase: 'The city in figures.',
    orbOpen: 'See this figure',
    communities: 'Communities',
    calendar: 'Calendar',
    worlds: 'Worlds',
    archive: 'Archive',
    cities: 'Cities',
    active: 'Active',
    byMonth: 'Communities, month by month',
    where: 'Where they are',
    upcoming: 'Upcoming',
    held: 'Held',
    average: 'Average attendance',
    encountersByMonth: 'Encounters, month by month',
    how: 'How people attend',
    inPerson: 'In person',
    online: 'Online',
    inWorld: 'In a world',
    open: 'Open',
    inside: 'Inside now',
    visitsMonth: 'Visits a month',
    visitsDay: 'Visits, day by day',
    most: 'Most visited',
    objects: 'Objects',
    projects: 'Projects',
    copied: 'With a copy',
    kinds: 'What kind they are',
    models: 'Models',
    avatars: 'Avatars',
    images: 'Images',
    media: 'Sound and video',
    stored: 'Where they are kept',
    measuredLink: 'What is measured and what is not',
    measured:
      'Public things are counted: communities, encounters, worlds and the archive. Never data about a person. Visits and attendance are not measured yet. A “—” is a missing figure. All of it is public: no sign-in needed.',
    mine: 'Your community’s',
    mineTitle: 'How your community is doing.',
    city: 'The city',
    members: 'Members',
    joining: 'Join each month',
    followers: 'Followers',
    membersByMonth: 'Members, month by month',
    doing: 'What they do here',
    goMeet: 'Go to encounters',
    enterWorld: 'Enter the world',
    readArchive: 'Read the Archive',
    from: 'What they enter from',
    computer: 'Computer',
    phone: 'Phone',
    headset: 'Headset',
    download: 'Download',
    down: 'The figures cannot be read right now.',
    back: 'Back to Now',
  },
  ja: {
    name: '統計',
    title: 'Numiniaの統計',
    phrase: '数字で見る都市。',
    orbOpen: 'この数字を見る',
    communities: 'コミュニティ',
    calendar: 'カレンダー',
    worlds: 'ワールド',
    archive: 'アーカイブ',
    cities: '都市',
    active: '活動中',
    byMonth: '月ごとのコミュニティ',
    where: '所在地',
    upcoming: '今後',
    held: '開催済み',
    average: '平均参加',
    encountersByMonth: '月ごとの集まり',
    how: '参加方法',
    inPerson: '対面',
    online: 'オンライン',
    inWorld: 'ワールド内',
    open: '公開中',
    inside: '現在の滞在者',
    visitsMonth: '月間訪問',
    visitsDay: '日ごとの訪問',
    most: '訪問の多いワールド',
    objects: 'オブジェクト',
    projects: 'プロジェクト',
    copied: '複製あり',
    kinds: '種類',
    models: 'モデル',
    avatars: 'アバター',
    images: '画像',
    media: '音声と動画',
    stored: '保存先',
    measuredLink: '測るものと測らないもの',
    measured:
      '数えるのは公開情報だけです：コミュニティ、集まり、ワールド、アーカイブ。個人のデータは扱いません。訪問数と参加数はまだ測っていません。「—」はデータがないことを示します。ログインは不要です。',
    mine: 'あなたのコミュニティ',
    mineTitle: 'あなたのコミュニティの様子。',
    city: '都市',
    members: 'メンバー',
    joining: '月間加入',
    followers: 'フォロワー',
    membersByMonth: '月ごとのメンバー',
    doing: 'ここでの活動',
    goMeet: '集まりに参加',
    enterWorld: 'ワールドに入る',
    readArchive: 'アーカイブを読む',
    from: '利用端末',
    computer: 'パソコン',
    phone: 'スマートフォン',
    headset: 'ヘッドセット',
    download: 'ダウンロード',
    down: '現在、数値を取得できません。',
    back: '「いま」へ戻る',
  },
  ko: {
    name: '통계',
    title: 'Numinia 통계',
    phrase: '숫자로 보는 도시.',
    orbOpen: '이 수치 보기',
    communities: '커뮤니티',
    calendar: '캘린더',
    worlds: '월드',
    archive: '아카이브',
    cities: '도시',
    active: '활동 중',
    byMonth: '월별 커뮤니티',
    where: '위치',
    upcoming: '예정',
    held: '개최됨',
    average: '평균 참석',
    encountersByMonth: '월별 만남',
    how: '참여 방식',
    inPerson: '대면',
    online: '온라인',
    inWorld: '월드에서',
    open: '공개',
    inside: '지금 접속',
    visitsMonth: '월간 방문',
    visitsDay: '일별 방문',
    most: '많이 방문한 월드',
    objects: '오브젝트',
    projects: '프로젝트',
    copied: '사본 있음',
    kinds: '종류',
    models: '모델',
    avatars: '아바타',
    images: '이미지',
    media: '음향과 영상',
    stored: '보관 위치',
    measuredLink: '측정하는 것과 하지 않는 것',
    measured:
      '공개된 것만 셉니다: 커뮤니티, 만남, 월드, 아카이브. 개인 데이터는 절대 다루지 않습니다. 방문과 참석은 아직 측정하지 않습니다. «—»는 없는 데이터입니다. 로그인은 필요 없습니다.',
    mine: '내 커뮤니티',
    mineTitle: '내 커뮤니티 현황.',
    city: '도시',
    members: '회원',
    joining: '월 가입',
    followers: '팔로워',
    membersByMonth: '월별 회원',
    doing: '여기서 하는 일',
    goMeet: '만남에 참석',
    enterWorld: '월드에 접속',
    readArchive: '아카이브 읽기',
    from: '접속 기기',
    computer: '컴퓨터',
    phone: '휴대폰',
    headset: '헤드셋',
    download: '다운로드',
    down: '지금은 수치를 확인할 수 없습니다.',
    back: '지금으로 돌아가기',
  },
  'pt-br': {
    name: 'Estatísticas',
    title: 'Estatísticas da Numinia',
    phrase: 'A cidade em números.',
    orbOpen: 'Ver este número',
    communities: 'Comunidades',
    calendar: 'Calendário',
    worlds: 'Mundos',
    archive: 'Arquivo',
    cities: 'Cidades',
    active: 'Com atividade',
    byMonth: 'Comunidades, mês a mês',
    where: 'Onde estão',
    upcoming: 'Próximos',
    held: 'Realizados',
    average: 'Presença média',
    encountersByMonth: 'Encontros, mês a mês',
    how: 'Como se participa',
    inPerson: 'Presencial',
    online: 'On-line',
    inWorld: 'Em um mundo',
    open: 'Abertos',
    inside: 'Dentro agora',
    visitsMonth: 'Visitas por mês',
    visitsDay: 'Visitas, dia a dia',
    most: 'Mais visitados',
    objects: 'Objetos',
    projects: 'Projetos',
    copied: 'Com cópia',
    kinds: 'De que tipo são',
    models: 'Modelos',
    avatars: 'Avatares',
    images: 'Imagens',
    media: 'Som e vídeo',
    stored: 'Onde ficam',
    measuredLink: 'O que se mede e o que não',
    measured:
      'Conta-se o que é público: comunidades, encontros, mundos e arquivo. Nunca dados de uma pessoa. Visitas e presença ainda não são medidas. Um «—» é um dado que falta. Tudo é público: não é preciso entrar.',
    mine: 'A da sua comunidade',
    mineTitle: 'Como vai a sua comunidade.',
    city: 'A cidade',
    members: 'Membros',
    joining: 'Entram por mês',
    followers: 'Seguidores',
    membersByMonth: 'Membros, mês a mês',
    doing: 'O que fazem aqui',
    goMeet: 'Vão a encontros',
    enterWorld: 'Entram no mundo',
    readArchive: 'Leem o Arquivo',
    from: 'De onde entram',
    computer: 'Computador',
    phone: 'Celular',
    headset: 'Óculos',
    download: 'Baixar',
    down: 'Não é possível consultar os números agora.',
    back: 'Voltar ao Agora',
  },
};
