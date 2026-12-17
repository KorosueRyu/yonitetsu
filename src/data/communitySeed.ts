import type { BbsTopic, BuildPost, NewsItem, PostComment, VsVoteEntry } from '../types/domain'

export const INITIAL_POSTS: BuildPost[] = [
  {
    id: 'post-101',
    userId: 'user-editor',
    authorName: 'よに徹編集部（暫定）',
    postType: 'deck',
    format: 'kanzen',
    seasonCode: 're-s1-2',
    title: '【暫定サンプル】ユリナ×サイネ：間合3〜4制圧＆月影落リーサル型',
    body: 'ユリナの《体捌き》《月影落》とサイネの《八方振り》《見切り》を組み合わせた中近距離スタンダード構築例です（※数値・運用例は暫定サンプル）。\n\n相手がステップ対応で《月影落》を避けようとする場面では、《体捌き》による距離拡大（遠+1）を重ねることで間合4からの離脱を許しません。',
    selfVariants: ['yurina', 'saine'],
    opponentVariants: [],
    deck: {
      normals: ['zan', 'issen', 'iai', 'taisabaki', 'happofuri', 'ishizuki', 'mikiri'],
      trumps: ['tsukikage-otoshi', 'uranami-arashi', 'ritsudou-kogeki'],
    },
    variations: [
      {
        id: 'v1',
        label: '対 遠距離（ヒミカ等）',
        deck: {
          normals: ['zan', 'tsukauchi', 'kihaku', 'taisabaki', 'happofuri', 'keniki', 'mikiri'],
          trumps: ['tsukikage-otoshi', 'ukifuneyado', 'otonashi-saihyou'],
        },
      },
    ],
    styleTags: ['range_lock_near', 'beatdown'],
    createdAt: '2026-12-10',
    ratingCount: 18,
  },
  {
    id: 'post-102',
    userId: 'user-sample1',
    authorName: '決闘者A（暫定）',
    postType: 'deck',
    format: 'kanzen',
    seasonCode: 're-s1-2',
    title: '【対策】トコヨ《久遠ノ花》をフレア奪取で封じる立ち回り',
    body: 'トコヨ相手では常に5フレアの《久遠ノ花》が壁になります。ウツロの《円舞錬》《刈取り》やクルルの《超反動》を採用し、リーサル直前に相手のフレアを4以下に落とすことで完全無効を封じられます。',
    selfVariants: ['utsuro', 'yurina'],
    opponentVariants: ['tokoyo'],
    deck: {
      normals: ['zan', 'issen', 'taisabaki', 'enburen', 'karitori', 'kuroki-tsubasa', 'shigemi-kage'],
      trumps: ['tsukikage-otoshi', 'hai-ni-kaere', 'kuroki-hoshi'],
    },
    variations: [],
    styleTags: ['control'],
    createdAt: '2026-12-12',
    ratingCount: 14,
  },
  {
    id: 'post-103',
    userId: 'user-sample2',
    authorName: 'ミコトB（暫定）',
    postType: 'deck',
    format: 'kanzen',
    seasonCode: 're-s1-2',
    title: 'ユリナ×オボロ ペア解説：《誘導》で八相を崩して《月影落》を通す',
    body: 'サイネの《見切り》などのオーラ条件（八相）に対して、オボロの《誘導》で相手のオーラを増やす動きが噛み合う組み合わせです。《鳶影》により防御の柔軟性も確保できます。',
    selfVariants: ['yurina', 'oboro'],
    opponentVariants: ['saine'],
    deck: {
      normals: ['zan', 'issen', 'taisabaki', 'haganeito', 'kagebishi', 'shinobiashi', 'yudou'],
      trumps: ['tsukikage-otoshi', 'tobikage', 'mizukazura'],
    },
    variations: [],
    styleTags: ['one_shot'],
    createdAt: '2026-12-13',
    ratingCount: 11,
  },
  {
    id: 'post-104',
    userId: 'user-sample1',
    authorName: '決闘者A（暫定）',
    postType: 'deck',
    format: 'kigen',
    seasonCode: 're-s1-2',
    title: '【起源戦レシピ】ヒミカ×トコヨ 遠距離コントロール',
    body: '起源戦環境向けのシンプルな構築メモ。ヒミカの後退とトコヨの《久遠ノ花》《跳ね兎》で間合5以上をキープします。',
    selfVariants: ['himika', 'tokoyo'],
    opponentVariants: [],
    deck: {
      normals: ['shoot', 'rapid-fire', 'magnum-cannon', 'backstep', 'kushinagashi', 'haneusagi', 'harebutai'],
      trumps: ['red-bullet', 'kuon-no-hana', 'chitose-no-tori'],
    },
    variations: [],
    styleTags: ['range_lock_far', 'control'],
    createdAt: '2026-12-14',
    ratingCount: 7,
  },
]

export const INITIAL_COMMENTS: PostComment[] = [
  {
    id: 'c-1',
    postId: 'post-101',
    userId: 'user-sample2',
    authorName: 'ミコトB（暫定）',
    body: '対遠距離バリエーションの《浮舟宿》採用が参考になりました！',
    createdAt: '2026-12-11',
  },
]

export const INITIAL_VS_VOTES: VsVoteEntry[] = [
  { variantA: 'yurina', variantB: 'saine', aWins: 12, even: 9, bWins: 14 },
  { variantA: 'yurina', variantB: 'himika', aWins: 10, even: 6, bWins: 15 },
  { variantA: 'yurina', variantB: 'tokoyo', aWins: 8, even: 7, bWins: 11 },
  { variantA: 'saine', variantB: 'tokoyo', aWins: 11, even: 10, bWins: 9 },
  { variantA: 'oboro', variantB: 'saine', aWins: 13, even: 5, bWins: 6 },
]

export const INITIAL_BBS: BbsTopic[] = [
  {
    id: 'bbs-1',
    category: 'qa',
    title: '《月影落》にステップ対応を合わせるときの間合の考え方が分かりません',
    authorName: '初心者ミコト',
    body: '適正間合が3-4の攻撃に対して、間合3で撃たれたときに1歩下がる対応札を使うとどうなりますか？',
    createdAt: '2026-12-12',
    replies: [
      {
        id: 'r-1',
        authorName: '解説係（暫定）',
        body: '間合3から1つ離れると間合4になり、依然として3-4の範囲内のため不発になりません。間合4で撃たれた場合のみ間合5へ逃げて回避できます。各カードページの「間合マップ」も確認してみてください！',
        createdAt: '2026-12-12',
      },
    ],
  },
  {
    id: 'bbs-2',
    category: 'match',
    title: '【対戦募集サンプル】週末夜に完全戦でフリー対戦できる方',
    authorName: 'ミコトB（暫定）',
    body: '21:00〜23:00頃に初心者帯〜中級帯で調整対戦できる方を募集しています（暫定サンプル投稿）。',
    createdAt: '2026-12-13',
    replies: [],
  },
]

export const NEWS_ITEMS: NewsItem[] = [
  {
    id: 'n-1',
    date: '2026-12-14',
    category: 'site',
    title: 'ふるよに徹底攻略（よに徹）プロトタイプを公開しました',
    summary: '図鑑・タグ自動生成対策表・対戦早見表・眼前構築シミュレータ・CSV取込基盤を整備（現在は暫定データで稼働中）。',
    link: '/about/',
  },
  {
    id: 'n-2',
    date: '2026-12-14',
    category: 'update',
    title: '再演シーズン2（暫定現行）および古典戦プール表示に対応',
    summary: 'ヘッダーのフォーマットタブ（起源戦／完全戦／古典戦）で全ページの表示プールと使用可否が切り替わります。',
    link: '/season/re-s1-2',
  },
  {
    id: 'n-3',
    date: '2026-12-14',
    category: 'ban',
    title: '暫定禁止カードテストデータを登録しました',
    summary: '起源戦・古典戦の禁止バッジ表示を確認するための暫定データを配置しています。',
    link: '/season/re-s1-2',
  },
]

export const GLOSSARY_ITEMS = [
  {
    term: '眼前構築（がんぜんこうちく）',
    desc: 'お互いが選んだ2柱（計22枚）を公開し合った状態で、通常札14枚から7枚、切札8枚から3枚を裏向きに選んでデッキを作るフェイズ。',
  },
  {
    term: '《対応》（たいおう）',
    desc: '相手の《攻撃》に対して割り込んで使用できるサブタイプ。攻撃を打ち消す、間合をずらして不発にする、ダメージを軽減する等の効果がある。',
  },
  {
    term: '適正間合と不発',
    desc: '攻撃カードの適正間合から《対応》等で外へ移動すると、その攻撃は解決時に不発となる。逆に対応後も適正間合内なら命中する。',
  },
  {
    term: '《八相》（はっそう）',
    desc: '自分のオーラが1以下のときに満たされる状態（サイネ等）。相手のオーラを増やす効果を受けると解除される。',
  },
  {
    term: '《境地》（きょうち）',
    desc: '集中力が2以上のときに満たされる状態（トコヨ等）。集中力を減らされると解除される。',
  },
  {
    term: 'フォーマット（起源戦・完全戦・古典戦）',
    desc: '起源戦＝再演オリジンのみ、完全戦＝再演全メガミ＋アナザー、古典戦＝新幕プールを含む全メガミ。サイト上部タブで常時切替可能。',
  },
]
