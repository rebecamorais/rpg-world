import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

// Editing the identity on a phone: the level and proficiency bonus row used to push the bonus past
// the card's right edge, where the card cut it off
test('em 360px, editando a identidade, o bônus de proficiência fica dentro do card', async ({
  page,
  user: _,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const id = await createCharacter(page, 'Narrow Fighter');
  await page.goto(characterUrl(id));

  // A sheet without a class opens with the identity fields already open
  const level = await hydrated(page.locator('#char-level'));
  await expect(level).toBeVisible();
  // The identity card: the nearest rounded card around the level stepper
  const card = level.locator(
    'xpath=ancestor::div[contains(concat(" ", @class, " "), " rounded-xl ")][1]',
  );
  const bonus = card.getByText('+2', { exact: true });
  await expect(bonus).toBeVisible();

  const box = await card.boundingBox();
  const value = await bonus.boundingBox();
  expect(box && value).toBeTruthy();
  expect(value!.x + value!.width).toBeLessThanOrEqual(box!.x + box!.width);
});
