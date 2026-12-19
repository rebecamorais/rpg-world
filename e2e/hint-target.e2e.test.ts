import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

// WCAG 2.5.8: a target is at least 24x24 CSS px, with a mouse too. The hint buttons are drawn 14 to 16 px
// tall, so what counts is the area that answers to the pointer around them.
test('os botões de ajuda respondem ao ponteiro num quadrado de 24 px', async ({
  page,
  user: _,
}) => {
  const id = await createCharacter(page, 'Hints');
  await page.goto(characterUrl(id));
  await hydrated(page.locator('#char-xp'));
  const missed = await page.evaluate(() => {
    const hints = [...document.querySelectorAll('[role=button][aria-label^="What is"]')];
    const misses: string[] = [];
    for (const hint of hints) {
      hint.scrollIntoView({ block: 'center', behavior: 'instant' });
      const box = hint.getBoundingClientRect();
      if (box.width === 0) continue;
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      for (const [dx, dy] of [
        [-11, 0],
        [11, 0],
        [0, -11],
        [0, 11],
      ]) {
        const hit = document.elementFromPoint(cx + dx, cy + dy);
        if (!hit || !hint.contains(hit))
          misses.push(`${hint.getAttribute('aria-label')} ${dx},${dy}`);
      }
    }
    return { count: hints.length, misses };
  });
  expect(missed.count).toBeGreaterThan(10);
  expect(missed.misses).toEqual([]);
});
