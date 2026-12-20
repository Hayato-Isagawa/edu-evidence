export interface FaqItem {
  q: string;
  /** HTML 断片。faq.astro が annotateGlossaryTerms を通して set:html で描く */
  a: string;
}

export interface FaqSection {
  heading: string;
  description: string;
  items: FaqItem[];
}

/**
 * FAQ の本文。`.astro` ではなくここに置くのは、VRT のベースラインへ運ばれる
 * `src/data` に載せて、本文の編集を中立化するため(ADR 0034)。
 *
 * `label` は戦略 slug → 「+◯ヶ月」/「測定なし」のラベル。解決(getCollection →
 * effectLabel)は faq.astro 側で行い、ここは回答文への補間だけ。回答文は HTML 断片なので、
 * 補間する値はエスケープしてから入れる。import を足さずにここで閉じているのは、VRT が
 * main のコードに PR の `src/data` を載せてビルドするため(ADR 0034)。
 */
export function buildFaqSections(
  label: (slug: string) => string
): FaqSection[] {
  const months = (slug: string) =>
    label(slug)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  return [
    {
      heading: "数値の読み方",
      description: "サイトの指標をどう読み取るか",
      items: [
        {
          q: "「+◯ヶ月」とは何を意味しますか?",
          a: `その指導法を1年間取り入れた学級の子どもが、取り入れなかった場合より約◯ヶ月先の学力水準に到達した、という意味です。例えば「+5ヶ月」なら、1年間で約1年半分の成長が得られたことになります。ただし集団の平均値であり、すべての子どもに同じ効果が出ることを保証するものではありません。計算の詳細は <a href="/guide/indicators/" class="link-underline text-accent">指標の読み方</a> を参照してください。`,
        },
        {
          q: "コスト(¥)には何が含まれていますか?",
          a: `導入に追加でかかる費用(児童1人あたり年間)の目安です。EEF Toolkit に項目がある指導法は EEF のコスト評価を使っています。項目が無い指導法は、試験報告や国・自治体の予算などにある金額を同じ帯に当て、国・自治体・学校のどこが払うかに関係なく、受ける子ども1人あたりの費用で数えています。金額の資料が無くても、追加で買うもの・追加の人員が要らない取り組み(教え方を変える取り組みでは、費用は主に教員の研修)は ¥1 とし、理由を書いています。金額も理由も書かれていない指導法の ¥ は、以前の基準(導入の手間や人手も含めた負担)でサイトが付けた値で、まだ見直していません。家庭が払う費用と、学校にすでにある1人1台の端末は含みません。EEF の £ 基準を日本円に換算しています(2026年4月時点、1£ ≒ 215円)。すでにいる教員の給与や通常の勤務時間は含みません(追加の教員が必要な場合や、研修の間の代わりの教員の費用は含みうる)。¥1つは「17,000円未満/年/人」、¥5つは「258,000円超」です。具体例は <a href="/guide/indicators/" class="link-underline text-accent">指標の読み方</a> を参照してください。`,
        },
        {
          q: "エビデンスの強さ(★)はどう決まっていますか?",
          a: `EEF が用いている基準(研究の数、研究デザインの質、対象者の規模、結果の一貫性など)を参考に、<strong>本サイトが各指導法を総合的に評価したもの</strong>です。★が多いほど「多くの質の高い研究で繰り返し確かめられている」ことを意味します。日本の研究や Hattie を主な出典とする指導法にも同じ尺度で付けています。判定は本サイトのルーブリックによるため、<strong>EEF を出典とする指導法でも、EEF 自身の確実性評価とは一致しないことがあります</strong>。EEF を出典に含むページでは、EEF 自身の評価を「出典別のエビデンス」に EEF の値として別に表示しています。詳しくは <a href="/guide/indicators/" class="link-underline text-accent">指標の読み方</a> の「エビデンスの強さ」セクションをご覧ください。`,
        },
        {
          q: "出典バッジ(EEF・日本・Hattie)は何を意味していますか?",
          a: `各指導法の効果量がどの研究ソースに基づいているかを示します。該当するものが複数あれば複数のバッジが表示されます。<strong>EEF</strong> は英国 Education Endowment Foundation の Teaching and Learning Toolkit、<strong>日本</strong> は中室牧子・松岡亮二・赤林英夫氏ら国内研究者の知見、<strong>Hattie</strong> は Visible Learning(参考値、上限寄りの傾向あり)を示します。詳細は <a href="/guide/indicators/" class="link-underline text-accent">指標の読み方</a> の第4指標を参照してください。`,
        },
      ],
    },
    {
      heading: "数値を鵜呑みにしないために",
      description: "本サイトが読み手に伝えたい大切な視点",
      items: [
        {
          q: "この数値は「学力」以外の効果も含んでいますか?",
          a: `いいえ。主にテストで測定可能な学力(読解・算数等)への効果を示します。非認知能力・社会性・ウェルビーイングなど、教育にとって大切な他の側面はこの月数には反映されていません。月数の大小や、確かな数値があるかどうかとは別に、非認知面で大きな価値を持つ指導法があります(例: SEL、屋外学習、芸術活動)。EEF の Toolkit guide も、月数を学力(attainment)への平均的な効果として示しています。`,
        },
        {
          q: "海外の研究結果は、日本の教室にも当てはまりますか?",
          a: `注意が必要です。EEF の数値は主に英語圏のランダム化比較試験やメタ分析に基づいています。教育制度・文化・学級規模が異なる日本で、効果の大きさがそのまま再現されるとは限りません。ただし、フィードバックやメタ認知のように「学習のメカニズム」に働きかける指導法は、文化を超えて効果が確認される傾向があります。各戦略ページに「日本の文脈で考慮したいこと」を記載しています。詳しくは <a href="/guide/cultural-context/" class="link-underline text-accent">エビデンスと文化的文脈</a> を参照してください。`,
        },
        {
          q: "+◯ヶ月が大きい指導法をやれば、それでいいのですか?",
          a: "いいえ。数値はあくまで平均的な効果の大きさです。実際の教室では、子どもの状態・教科の特性・教師の強みによって、何が最も効くかは変わります。また、効果量の大きい指導法を機械的に重ねても、そのまま加算されるわけではありません。本サイトの情報は「選択肢を広げる」ためのものであり、「これだけやればよい」というリストではありません。",
        },
      ],
    },
    {
      heading: "使い方・応用",
      description: "実際にサイトを活用するために",
      items: [
        {
          q: "どこから読み始めるのがおすすめですか?",
          a: `まず <a href="/guide/indicators/" class="link-underline text-accent">指標の読み方</a> で数値の意味を把握し、<a href="/guide/evidence/" class="link-underline text-accent">エビデンス入門</a> でエビデンスの考え方を押さえるとスムーズです。その後、気になる指導法を効果量順または費用対効果で探してみてください。高効果・低コストの代表例は <a href="/strategies/feedback/" class="link-underline text-accent">フィードバック(${months("feedback")})</a> と <a href="/strategies/metacognition/" class="link-underline text-accent">メタ認知の指導(${months("metacognition")})</a> です。`,
        },
        {
          q: "効果がマイナスの指導法はあるのですか?",
          a: `あります。本サイトにも掲載しており、例えば <a href="/strategies/repeating-a-year/" class="link-underline text-accent">留年(${months("repeating-a-year")})</a>、<a href="/strategies/corporal-punishment/" class="link-underline text-accent">体罰(${months("corporal-punishment")})</a>、<a href="/strategies/suspension/" class="link-underline text-accent">停学・出席停止(${months("suspension")})</a>、<a href="/strategies/learning-styles/" class="link-underline text-accent">学習スタイルに合わせた指導(${months("learning-styles")})</a> などは、研究で負の効果または効果が確認されていないことが報告されています。エビデンスは「やるべきこと」だけでなく「避けるべきこと」も教えてくれます。`,
        },
        {
          q: "特別支援教育にも当てはまりますか?",
          a: `通常学級での指導を主に想定していますが、特別支援教育でも多くが参照できます。英国 EEF の特別支援のガイダンス(Special Educational Needs in Mainstream Schools)は、特別なニーズのある子どもにとっても質の高い通常授業が出発点だとしています。重視したい指導法には <a href="/strategies/scaffolding/" class="link-underline text-accent">足場かけ(${months("scaffolding")})</a> や <a href="/strategies/metacognition/" class="link-underline text-accent">メタ認知の方略(${months("metacognition")})</a> を挙げています。そのうえで、必要な子どもには、慎重に選んだ <a href="/strategies/one-to-one-tuition/" class="link-underline text-accent">個別指導(${months("one-to-one-tuition")})</a> などの少人数・一対一の介入で補うよう勧めています。日本では、小・中学校の通常学級で学習面や行動面で著しい困難を示すとされる子どもが 8.8% と推計されています(文部科学省 2022、<a href="/columns/special-needs-8-8-percent/" class="link-underline text-accent">解説コラム</a>)。`,
        },
        {
          q: "カテゴリ(指導法 / 認知科学 / 制度・環境 等)はどう違うのですか?",
          a: `サイト内の項目を 5 つに分類しています。<strong>指導法</strong>(教師が明日から授業で使えるもの)、<strong>認知科学</strong>(記憶・学習の原理に基づく学習法)、<strong>制度・環境</strong>(学校や自治体レベルの政策・構造)、<strong>知っておくべき知見</strong>(現象・リスク・神話など教員が知るべき事実)、<strong>家庭・外部</strong>(保護者や学校外の要因)。トップページの絞り込みボタンで切り替えられます。`,
        },
      ],
    },
    {
      heading: "サイト運用・ライセンス",
      description: "運営方針と二次利用について",
      items: [
        {
          q: "記事の内容はどのくらいの頻度で更新されますか?",
          a: `EEF が原典を更新した場合や、国内で重要な研究が公表された場合に、随時見直します。明らかな誤りが見つかった場合は速やかに修正します。更新の履歴は <a href="/changelog/" class="link-underline text-accent">更新履歴</a> で公開しています。指導法ページと、公開日と異なる出典の確認日を記録したコラムには、ページが根拠とする出典に当たり、照合した箇所が出典と一致していた(または食い違いをその場で直した)最後の日を「出典の最終確認」(コラムは「主な出典の最終確認」)として記載しています。出典のいずれかの一部を確認した日で、すべての出典を同じ日に確認したとは限りません。なお、2026 年 9 月 25 日までに付けた日付は、いまより緩い規則で付けたもので、本文を更新した日や、出典と一致しているかを確かめきれないまま進めた日が含まれる場合があります。`,
        },
        {
          q: "このサイトの内容を授業研究や校内研修で使ってもいいですか?",
          a: 'はい。本サイトの文章は CC BY-SA 4.0 ライセンスで公開しています。出典(サイト名とページの URL)と、ライセンス名(CC BY-SA 4.0)およびライセンスへのリンク(<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ja" target="_blank" rel="noopener noreferrer" class="link-underline text-accent break-all">https://creativecommons.org/licenses/by-sa/4.0/deed.ja</a>)を示し、改変した場合はその旨を書いていただければ、コピー・印刷・配布・改変ができます。改変したものを配布・公開するときは、同じライセンス(CC BY-SA 4.0 またはその後の版)で公開してください。引用している研究・資料は、このライセンスの対象外です。校内研修の資料、授業研究のレジュメ、保護者向けのお便りなどにお使いいただけます。',
        },
        {
          q: "自分の学校で実践した事例を共有したいのですが?",
          a: `ぜひお寄せください。<a href="/voices/" class="link-underline text-accent">現場の声</a> ページで実践事例を共有しています。匿名での掲載も可能です。<a href="mailto:info@edu-evidence.org" class="link-underline text-accent">info@edu-evidence.org</a> までご連絡ください。`,
        },
      ],
    },
  ];
}
