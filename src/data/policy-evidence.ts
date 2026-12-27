export interface PolicyLink {
  name: string;
  href: string;
}

export interface PolicyComparison {
  policy: string;
  assumption: string;
  evidence: string;
  strategies: PolicyLink[];
  column?: PolicyLink;
  alignment: "mostly" | "partial" | "limited";
}

/**
 * 政策とエビデンスの対照表の本文。`.astro` ではなくここに置くのは、VRT の
 * ベースラインへ運ばれる `src/data` に載せて、本文の編集を中立化するため
 * (ADR 0034)。整合ラベルの表示(文言・色)は policy-evidence.astro 側。
 */
export const comparisons: PolicyComparison[] = [
  {
    policy: "家庭学習の充実(宿題の量の増加)",
    assumption: "宿題の量を増やせば学力が向上する",
    evidence:
      "小学校段階では量と学力の関係は弱い。量よりも質(授業との連動・フィードバック付き)が重要とみられている。",
    strategies: [{ name: "宿題(小学校)", href: "/strategies/homework" }],
    column: {
      name: "宿題は本当に学力を上げるのか？",
      href: "/columns/homework-quantity-myth",
    },
    alignment: "partial",
  },
  {
    policy: "35人学級(学級規模の縮小)",
    assumption: "学級の人数を減らせば学力が向上する",
    evidence:
      "学力への効果は+1ヶ月と小さく、コストが最も高い。同じ予算でフィードバック改善やメタ認知指導に投資した方が費用対効果は高い。",
    strategies: [
      { name: "学級規模の縮小", href: "/strategies/reducing-class-size" },
      { name: "少人数指導", href: "/strategies/small-group-tuition" },
    ],
    column: {
      name: "少人数学級にどれだけの効果があるか？",
      href: "/columns/class-size-cost-effectiveness",
    },
    alignment: "partial",
  },
  {
    policy: "GIGAスクール構想(1人1台端末)",
    assumption: "ICT機器を導入すれば学力が向上する",
    evidence:
      "機器の導入だけでは効果がない。教師の指導設計の中に組み込まれ、「補完」として使われたときに+3ヶ月の効果。",
    strategies: [
      { name: "ICT活用", href: "/strategies/digital-technology" },
      { name: "反転授業", href: "/strategies/flipped-classroom" },
    ],
    column: {
      name: "GIGAスクール端末で何が変わったか？",
      href: "/columns/giga-school-evidence",
    },
    alignment: "partial",
  },
  {
    policy: "小学校高学年への教科担任制の導入",
    assumption: "専門の教員が教えれば学力が向上する",
    evidence:
      "日本初のクラスターRCT(伊芸・中室ら、RIETI DP 25-J-029、2025)で、ベテラン非常勤の理科専科を加配した群は理科 +0.17 SD・算数 +0.12 SD の有意な学力向上(担任の在校時間は不変)。算数専科の加配では有意な効果なし。「どの教科を専科化するか」で結果が分かれる。",
    strategies: [
      { name: "教科担任制", href: "/strategies/subject-specialist-teaching" },
    ],
    column: {
      name: "教科担任制は本当に学力を上げるのか？ — 日本初の RCT が出した答え",
      href: "/columns/subject-specialist-rct",
    },
    alignment: "mostly",
  },
  {
    policy: "プログラミング教育の必修化",
    assumption: "プログラミングを学べば論理的思考力が育つ",
    evidence:
      "計算論的思考への正の効果は報告されているが、学力への直接的な因果効果を示すメタ分析はまだ限られている。エビデンスは蓄積中。",
    strategies: [
      { name: "プログラミング教育", href: "/strategies/programming-education" },
    ],
    alignment: "limited",
  },
  {
    policy: "「主体的・対話的で深い学び」の推進",
    assumption: "授業改善を通じて資質・能力を育成する",
    evidence:
      "メタ認知(+8ヶ月)、協同学習(+5ヶ月)、探究学習(+3ヶ月)など、構成要素にはそれぞれ効果を示すエビデンスがある(確からしさは要素ごとに差がある)。ただし「主体的・対話的で深い学び」全体としてのメタ分析は存在しない。",
    strategies: [
      { name: "メタ認知の指導", href: "/strategies/metacognition" },
      { name: "協同学習", href: "/strategies/cooperative-learning" },
      { name: "探究学習", href: "/strategies/inquiry-based-learning" },
    ],
    column: {
      name: "「主体的・対話的で深い学び」は本当に効果があるのか？",
      href: "/columns/active-deep-learning-evidence",
    },
    alignment: "mostly",
  },
  {
    policy: "「特別の教科 道徳」の実施",
    assumption: "道徳教育が子どもの道徳性を育てる",
    evidence:
      "「考え、議論する道徳」の方向性はSEL研究と整合する。ただし道徳教育そのものの効果を定量的に示すRCTやメタ分析は限られている。",
    strategies: [
      { name: "道徳教育", href: "/strategies/moral-education" },
      {
        name: "社会性と情動の学習(SEL)",
        href: "/strategies/social-emotional-learning",
      },
    ],
    alignment: "limited",
  },
  {
    policy: "学力向上のための補助スタッフの配置",
    assumption: "人手を増やせば学力が向上する",
    evidence:
      "ただ配置するだけでは+1ヶ月。役割設計と訓練を伴う構造化された活用では+4ヶ月。「いるだけ」では効果がなく、むしろ逆効果の報告もある。",
    strategies: [
      { name: "補助スタッフの活用", href: "/strategies/teaching-assistants" },
    ],
    alignment: "partial",
  },
  {
    policy: "「個別最適な学び」の推進",
    assumption: "一人ひとりに合わせた学習で学力が向上する",
    evidence:
      "個別化学習の効果は+4ヶ月(小学校段階は+3ヶ月)。ただし平均の背後のばらつきが大きい。EEF は一斉指導の置き換えではなく補完として使うことを勧めている。協同学習(+5ヶ月)との組み合わせが研究の示す方向。",
    strategies: [
      { name: "個別化学習", href: "/strategies/individualised-instruction" },
      { name: "ICT活用", href: "/strategies/digital-technology" },
      { name: "協同学習", href: "/strategies/cooperative-learning" },
    ],
    column: {
      name: "「学習スタイル」は本当に効果があるのか? — VARK と meshing 仮説の現在地",
      href: "/columns/learning-styles-reconsidered",
    },
    alignment: "partial",
  },
  {
    policy: "習熟度別指導(算数等)",
    assumption: "レベルに合わせた指導で効率よく学力が向上する",
    evidence:
      "EEF が報告する学力への効果は 0ヶ月。上位はわずかに伸びるが下位はわずかに下がり、全体としては相殺される構造。固定化を避け流動的に運用することが重要。",
    strategies: [
      { name: "習熟度別グループ編成", href: "/strategies/setting-streaming" },
    ],
    column: {
      name: "教育格差はエビデンスでどこまで見えるのか",
      href: "/columns/education-inequality-evidence",
    },
    alignment: "partial",
  },
  {
    policy: "「特別の教科 道徳」の記述評価化",
    assumption:
      "数値ではなく記述で、他の子と比べずにその子の成長を認めて励ますことで、子どもが成長を実感し、さらに意欲的に取り組むきっかけとなる評価を目指す",
    evidence:
      "道徳の記述評価の効果を検証したRCTやメタ分析は確認できていない。EEF がまとめたフィードバックの効果は+6ヶ月(小学校段階は+7ヶ月)だが、国語(英語圏では英語)・算数を中心とする教科の学習を調べた値で、道徳の記述評価の効果を示すものではない。評価の信頼性・妥当性の確保は今後の課題。",
    strategies: [
      { name: "道徳教育", href: "/strategies/moral-education" },
      { name: "形成的評価とフィードバック", href: "/strategies/feedback" },
    ],
    alignment: "limited",
  },
  {
    policy: "不登校児童生徒への教育機会確保(教育機会確保法)",
    assumption:
      "学校以外の場でも学習機会を保障することで、不登校児の学びと成長を支える",
    evidence:
      "フリースクール・オルタナティブ教育の学力効果を検証したRCTは国際的にも限定的。一方、メンタリング(+2ヶ月)・SEL(+3ヶ月)・保護者との連携(+4ヶ月)といった構成要素には一定のエビデンスがある。これらは学力への効果で、不登校の子どもへの効果を示すものではない。",
    strategies: [
      { name: "メンタリング", href: "/strategies/mentoring" },
      {
        name: "SEL(社会性と情動の学習)",
        href: "/strategies/social-emotional-learning",
      },
      { name: "保護者との連携", href: "/strategies/parental-engagement" },
    ],
    column: {
      name: "不登校35万人時代 — エビデンスで考える「学びの保障」",
      href: "/columns/school-refusal-crisis",
    },
    alignment: "limited",
  },
  {
    policy: "AIドリル・アダプティブ学習による個別最適化",
    assumption:
      "AIが一人ひとりの理解度に合わせた問題を出題すれば学力が向上する",
    evidence:
      "個別化学習の効果は+4ヶ月(小学校段階は+3ヶ月)。EEF は一斉指導の置き換えではなく補完として使うことを勧めており、デジタル技術を使った個別化は使わない個別化と同程度の効果と報告している。デジタル技術を用いた介入の効果は+3ヶ月だが、教師の指導設計に組み込まれた場合に限られる。協同学習(+5ヶ月)との組み合わせが研究の示す方向。",
    strategies: [
      { name: "個別化学習", href: "/strategies/individualised-instruction" },
      { name: "ICT活用", href: "/strategies/digital-technology" },
      { name: "AIを活用した教育", href: "/strategies/ai-in-education" },
    ],
    column: {
      name: "生成AIは教育をどう変えるか？ — エビデンスはまだ追いついていない",
      href: "/columns/generative-ai-education",
    },
    alignment: "partial",
  },
  {
    policy: "コミュニティ・スクール(学校運営協議会)制度",
    assumption:
      "地域住民・保護者が学校運営に参画することで、子どもの学びと成長が豊かになる",
    evidence:
      "保護者の関与は+4ヶ月、地域連携を含む包括的支援は学力と社会性の双方に正の効果が報告されている。形式的な参画ではなく、具体的な役割設計と情報共有が効果の鍵。",
    strategies: [
      { name: "保護者との連携", href: "/strategies/parental-engagement" },
      { name: "メンタリング", href: "/strategies/mentoring" },
    ],
    alignment: "mostly",
  },
  {
    policy: "教員の働き方改革(時間外勤務削減・業務効率化)",
    assumption: "教員の負担を減らせば授業の質が上がり、子どもの学びも向上する",
    evidence:
      "教員の燃え尽き・離職率の改善には明確な効果。一方、子どもの学力への直接的な因果関係を示すエビデンスは限定的。「時間を減らす」だけでなく「何に時間を使うか」(授業準備・フィードバックの質)が学力に直結する。",
    strategies: [
      { name: "補助スタッフの活用", href: "/strategies/teaching-assistants" },
      { name: "形成的評価とフィードバック", href: "/strategies/feedback" },
    ],
    column: {
      name: "教員不足の現在地 — 年度初の欠員、学期途中の穴、悪循環のエビデンス",
      href: "/columns/teacher-shortage-evidence",
    },
    alignment: "partial",
  },
];
