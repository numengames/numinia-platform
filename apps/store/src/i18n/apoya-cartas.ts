import type { SupportedLocale } from '@numinia/domain';

interface Words {
  readonly phrase: string;
  readonly unavailable: string;
  readonly coffee: string;
  readonly invite: string;
  readonly give: string;
  readonly once: string;
  readonly coffeeLine: string;
  readonly sponsor: string;
  readonly sponsorLine: string;
  readonly accounts: string;
  readonly accountsFact: string;
  readonly accountsLine: string;
  readonly promise: string;
  readonly thanks: string;
  readonly badge: string;
  readonly noAccount: string;
  readonly profile: string;
  readonly signIn: string;
  readonly unpaid: string;
  readonly unpaidLine: string;
  /** Back from the payment page, with nothing the server can confirm. */
  readonly returned: string;
  readonly returnedLine: string;
  readonly home: string;
  readonly see: string;
}

export const BACK_CARDS: Record<SupportedLocale, Words> = {
  en: {
    phrase: 'A coffee helps keep the city running.',
    unavailable: 'You cannot contribute right now.',
    coffee: 'A coffee',
    invite: 'Buy a coffee',
    give: 'Treat',
    once: '{p} · once',
    coffeeLine: 'Pays for hours and servers.',
    sponsor: 'Sponsorship',
    sponsorLine: 'To sustain Numinia in a big way.',
    accounts: 'The accounts',
    accountsFact: 'In plain sight',
    accountsLine: 'Every euro is a line in a public account.',
    promise: 'Nothing that is open gets closed to those who do not pay.',
    thanks: 'Thank you. You are now a patron of Numinia',
    badge: 'The badge is on its way to your profile. Stripe emails you the receipt.',
    noAccount: 'Stripe emails you the receipt. To get the badge, sign in with that same email.',
    profile: 'Go to your profile',
    signIn: 'Sign in',
    unpaid: 'Nothing has been charged',
    unpaidLine: 'You came back without finishing the payment.',
    returned: 'You are back from the payment page',
    returnedLine:
      'We cannot confirm the payment here. If it went through, Stripe emails you the receipt.',
    home: 'Back to Now',
    see: 'See',
  },
  es: {
    phrase: 'Un café ayuda a mantener la ciudad.',
    unavailable: 'Ahora no se puede aportar.',
    coffee: 'Un café',
    invite: 'Invitar a un café',
    give: 'Invitar',
    once: '{p} · una vez',
    coffeeLine: 'Paga horas y servidores.',
    sponsor: 'Patrocinio',
    sponsorLine: 'Para sostener Numinia a lo grande.',
    accounts: 'Las cuentas',
    accountsFact: 'A la vista de todos',
    accountsLine: 'Cada euro es una línea de una cuenta pública.',
    promise: 'Nada de lo que está abierto se cierra para quien no paga.',
    thanks: 'Gracias. Ya eres mecenas de Numinia',
    badge: 'La insignia va de camino a tu ficha. Stripe te envía el recibo por correo.',
    noAccount:
      'Stripe te envía el recibo por correo. Para tener la insignia, entra con ese mismo correo.',
    profile: 'Ir a tu ficha',
    signIn: 'Entrar',
    unpaid: 'No se ha cobrado nada',
    unpaidLine: 'Has vuelto sin terminar el pago.',
    returned: 'Has vuelto de la página de pago',
    returnedLine:
      'Aquí no podemos confirmar el pago. Si se completó, Stripe te envía el recibo por correo.',
    home: 'Volver a Ahora',
    see: 'Ver',
  },
  ja: {
    phrase: '一杯のコーヒーが街を支えます。',
    unavailable: '現在は支援を受け付けていません。',
    coffee: 'コーヒー一杯',
    invite: 'コーヒーをおごる',
    give: 'おごる',
    once: '{p} · 一回',
    coffeeLine: '作業時間とサーバー代になります。',
    sponsor: 'スポンサー',
    sponsorLine: 'Numiniaを大きく支えるために。',
    accounts: '会計',
    accountsFact: '誰でも見られます',
    accountsLine: 'すべてのユーロが公開の帳簿に載ります。',
    promise: '公開されているものは、支払わない人にも閉じません。',
    thanks: 'ありがとうございます。Numiniaの支援者になりました',
    badge: 'バッジはプロフィールに届きます。領収書はStripeがメールで送ります。',
    noAccount:
      '領収書はStripeがメールで送ります。バッジを受け取るには同じメールでログインしてください。',
    profile: 'プロフィールへ',
    signIn: 'ログイン',
    unpaid: '請求はされていません',
    unpaidLine: '支払いを完了せずに戻りました。',
    returned: '支払いページから戻りました',
    returnedLine:
      'ここでは支払いを確認できません。完了していれば、Stripeが領収書をメールで送ります。',
    home: '「今」に戻る',
    see: '見る',
  },
  ko: {
    phrase: '커피 한 잔이 도시를 지켜 줍니다.',
    unavailable: '지금은 후원할 수 없습니다.',
    coffee: '커피 한 잔',
    invite: '커피 사 주기',
    give: '후원',
    once: '{p} · 한 번',
    coffeeLine: '작업 시간과 서버 비용이 됩니다.',
    sponsor: '스폰서',
    sponsorLine: 'Numinia를 크게 지탱하기 위해.',
    accounts: '회계',
    accountsFact: '누구나 볼 수 있음',
    accountsLine: '모든 유로가 공개 장부의 한 줄입니다.',
    promise: '열려 있는 것은 돈을 내지 않아도 닫히지 않습니다.',
    thanks: '감사합니다. 이제 Numinia의 후원자입니다',
    badge: '배지가 프로필로 가고 있습니다. 영수증은 Stripe가 메일로 보냅니다.',
    noAccount: '영수증은 Stripe가 메일로 보냅니다. 배지를 받으려면 같은 메일로 로그인하세요.',
    profile: '프로필로 가기',
    signIn: '로그인',
    unpaid: '결제된 금액이 없습니다',
    unpaidLine: '결제를 마치지 않고 돌아왔습니다.',
    returned: '결제 페이지에서 돌아왔습니다',
    returnedLine:
      '여기서는 결제를 확인할 수 없습니다. 완료되었다면 Stripe가 영수증을 메일로 보냅니다.',
    home: '지금으로 돌아가기',
    see: '보기',
  },
  'pt-br': {
    phrase: 'Um café ajuda a manter a cidade.',
    unavailable: 'Não dá para contribuir agora.',
    coffee: 'Um café',
    invite: 'Pagar um café',
    give: 'Pagar',
    once: '{p} · uma vez',
    coffeeLine: 'Paga horas e servidores.',
    sponsor: 'Patrocínio',
    sponsorLine: 'Para sustentar Numinia em grande estilo.',
    accounts: 'As contas',
    accountsFact: 'À vista de todos',
    accountsLine: 'Cada euro é uma linha de uma conta pública.',
    promise: 'Nada do que está aberto se fecha para quem não paga.',
    thanks: 'Obrigado. Você agora é mecenas de Numinia',
    badge: 'A insígnia está a caminho da sua ficha. A Stripe envia o recibo por e-mail.',
    noAccount:
      'A Stripe envia o recibo por e-mail. Para ter a insígnia, entre com esse mesmo e-mail.',
    profile: 'Ir para sua ficha',
    signIn: 'Entrar',
    unpaid: 'Nada foi cobrado',
    unpaidLine: 'Você voltou sem concluir o pagamento.',
    returned: 'Você voltou da página de pagamento',
    returnedLine:
      'Aqui não podemos confirmar o pagamento. Se foi concluído, a Stripe envia o recibo por e-mail.',
    home: 'Voltar a Agora',
    see: 'Ver',
  },
};
