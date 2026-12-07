import { test, expect } from "@playwright/test";
import { concernCategories, getConcernIndex } from "../src/data/concerns";

test.describe("トップページ", () => {
  test("タイトルが正しい", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/EduEvidence JP/);
  });

  test("FV の見出しが表示される", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("エビデンス");
  });

  test("戦略一覧が 70 件以上ある", async ({ page }) => {
    await page.goto("/");
    const rows = page.locator("#strategy-list > a");
    const count = await rows.count();
    expect(count).toBeGreaterThanOrEqual(70);
  });

  test("カテゴリのボタンは押したものだけが aria-pressed=true になり、一覧が絞られる", async ({
    page,
  }) => {
    await page.goto("/");
    const buttons = page.locator(".cat-btn");
    await expect(buttons).toHaveCount(6);
    await expect(buttons.filter({ hasText: "すべて" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    const total = await page.locator("#strategy-list > a").count();

    await buttons.filter({ hasText: "認知科学" }).click();
    for (const button of await buttons.all()) {
      const label = (await button.textContent())?.trim();
      await expect(button).toHaveAttribute(
        "aria-pressed",
        label === "認知科学" ? "true" : "false"
      );
    }
    const shown = Number.parseInt(
      (await page.locator("#count-display").textContent()) ?? "",
      10
    );
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(total);
  });

  test("並び替えのボタンは押したものだけが aria-pressed=true になる", async ({
    page,
  }) => {
    await page.goto("/");
    const effect = page.locator("#sort-effect");
    const evidence = page.locator("#sort-evidence");
    await expect(effect).toHaveAttribute("aria-pressed", "true");
    await expect(evidence).toHaveAttribute("aria-pressed", "false");

    await evidence.click();
    await expect(effect).toHaveAttribute("aria-pressed", "false");
    await expect(evidence).toHaveAttribute("aria-pressed", "true");
  });

  test("フッターの CC BY-SA 4.0 がライセンスの説明ページへ別タブでリンクしている", async ({
    page,
  }) => {
    await page.goto("/");
    const link = page
      .locator("footer")
      .getByRole("link", { name: "CC BY-SA 4.0" });
    await expect(link).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by-sa/4.0/deed.ja"
    );
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  test("EEF 説明セクションが存在する", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByText("Education Endowment Foundation")
    ).toBeVisible();
  });

  test("source バッジが複数表示される戦略がある", async ({ page }) => {
    await page.goto("/");
    // 少なくとも 1 つの戦略行に 2 つ以上のバッジがあること
    const rows = page.locator("#strategy-list > a");
    const count = await rows.count();
    let found = false;
    for (let i = 0; i < Math.min(count, 30); i++) {
      const badges = rows.nth(i).locator(".rounded-full");
      if ((await badges.count()) >= 2) {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  test("各戦略行に効果量バーが描画される", async ({ page }) => {
    await page.goto("/");
    const rows = page.locator("#strategy-list > a");
    const rowCount = await rows.count();
    const bars = page.locator("[data-effect-bar]");
    expect(await bars.count()).toBe(rowCount);
    const firstSign = await bars.first().getAttribute("data-effect-sign");
    expect(["positive", "negative", "neutral"]).toContain(firstSign);
  });

  test("負の効果量を持つ戦略のバーは negative として描画される", async ({
    page,
  }) => {
    await page.goto("/");
    const rows = page.locator("#strategy-list > a[data-months]");
    const count = await rows.count();
    let foundNegative = false;
    for (let i = 0; i < count; i++) {
      const months = Number(await rows.nth(i).getAttribute("data-months"));
      if (months < 0) {
        const sign = await rows
          .nth(i)
          .locator("[data-effect-bar]")
          .getAttribute("data-effect-sign");
        expect(sign).toBe("negative");
        foundNegative = true;
        break;
      }
    }
    expect(foundNegative).toBe(true);
  });

  // 悩みカードは見出しだけをリンクにし、疑似要素でカード全体に当たり判定を広げている(ADR 0044)。
  // axe はこの構造を label-content-name-mismatch の対象外として扱い、名前の一致を測らないので、
  // リンク名とクリック領域をここで直接見る。locator.click() は重なったリンクに遮られるので座標で見る
  test("悩みカード: リンク名は見出しの文字列だけで、カード全体がクリック領域になっている", async ({
    page,
  }) => {
    await page.goto("/");
    const cards = page.locator("[data-concern-card]");
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);
    const concernIndex = getConcernIndex(concernCategories);
    for (let i = 0; i < count; i++) {
      const card = cards.nth(i);
      await expect(card.getByRole("link")).toHaveCount(1);
      const slug = new URL(
        (await card.getByRole("link").getAttribute("href"))!,
        page.url()
      ).hash.slice(1);
      const title = concernIndex.get(slug)?.concern.title;
      expect(title, `カード ${i + 1} の slug「${slug}」`).toBeDefined();
      expect(
        (await card.locator("h3").innerText()).trim(),
        `カード ${i + 1} の見出し`
      ).toBe(title);
      await expect(
        card.getByRole("link", { name: title, exact: true })
      ).toHaveCount(1);
      // viewport の中ほどへスクロールする。scrollIntoViewIfNeeded だと、カードの下辺が viewport の下端に
      // 掛かることがある(375×667 で下辺 667.47 / innerHeight 667)。下辺から 0.5px 内側の判定点(666.97)は
      // viewport の内側だが、elementFromPoint は座標を四捨五入して下端の外とみなし、null を返す(#811)。
      // global.css の scroll-behavior: smooth で途中の位置を測らないよう、instant にする
      await card.evaluate((el) =>
        el.scrollIntoView({ block: "center", behavior: "instant" })
      );
      // カテゴリ・説明文・件数の中心と、外周の枠線の上(左辺・下辺の中央。角は角丸の外になる)で、
      // 最前面がこのカードのリンクか
      const hits = await card.evaluate((el) => {
        const link = el.querySelector("a");
        const r = el.getBoundingClientRect();
        const center = (e: Element) => {
          const b = e.getBoundingClientRect();
          return [b.left + b.width / 2, b.top + b.height / 2];
        };
        const points = [
          center(el.firstElementChild!),
          center(el.querySelector("p")!),
          center(el.lastElementChild!),
          [r.left + 0.5, r.top + r.height / 2],
          [r.left + r.width / 2, r.bottom - 0.5],
        ];
        return points.map(
          ([x, y]) => document.elementFromPoint(x, y)?.closest("a") === link
        );
      });
      expect(hits, `カード ${i + 1}「${title}」`).toEqual([
        true,
        true,
        true,
        true,
        true,
      ]);
    }
    const first = cards.first();
    const href = await first.getByRole("link").getAttribute("href");
    const expected = new URL(href!, page.url());
    await first.scrollIntoViewIfNeeded();
    const box = await first.locator("p").boundingBox();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.waitForURL(
      (url) => url.pathname === expected.pathname && url.hash === expected.hash
    );
  });
});
